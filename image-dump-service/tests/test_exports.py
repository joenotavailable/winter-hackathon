"""Offline API -> SQS -> ZIP -> signed S3 download integration tests."""
import io
import json
import os
from pathlib import Path
import sys
from unittest import TestCase, mock
from urllib.parse import parse_qs, urlsplit
import zipfile

import boto3
from moto import mock_aws
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "layers/common/python")]
with mock.patch.dict(os.environ, {
    "AWS_REGION": "ap-south-2", "AWS_DEFAULT_REGION": "ap-south-2",
    "AWS_ACCESS_KEY_ID": "EXAMPLE", "AWS_SECRET_ACCESS_KEY": "TEST_ONLY",
    "TABLE_NAME": "Offline", "BUCKET_NAME": "example-hyderabad-photos",
}, clear=True):
    import common
    import photo_exports as exports
    from functions.create_export import app as create
    from functions.get_export.app import lambda_handler as get
    from functions.export_worker import app as worker
    from functions.expire_photos.app import purge
    from functions.download_transform.app import lambda_handler as download

NOW = 1797772857


class ExportTest(TestCase):
    def setUp(self):
        self.enterContext(mock.patch.dict(os.environ, {
            "AWS_DEFAULT_REGION": "ap-south-2", "AWS_REGION": "ap-south-2",
            "AWS_ACCESS_KEY_ID": "EXAMPLE", "AWS_SECRET_ACCESS_KEY": "TEST_ONLY",
        }))
        self.enterContext(mock_aws())
        self.enterContext(mock.patch.object(common, "now_epoch", return_value=NOW))
        dynamo = boto3.resource("dynamodb", region_name="ap-south-2")
        self.table = dynamo.create_table(
            TableName="ExportTests", BillingMode="PAY_PER_REQUEST",
            KeySchema=[{"AttributeName": "partyId", "KeyType": "HASH"}, {"AttributeName": "SK", "KeyType": "RANGE"}],
            AttributeDefinitions=[{"AttributeName": "partyId", "AttributeType": "S"}, {"AttributeName": "SK", "AttributeType": "S"}],
        )
        self.enterContext(mock.patch.object(common, "table", return_value=self.table))
        self.s3 = boto3.client("s3", region_name="ap-south-2")
        self.s3.create_bucket(Bucket=common.BUCKET_NAME, CreateBucketConfiguration={"LocationConstraint": "ap-south-2"})
        self.enterContext(mock.patch.object(common, "s3_client", return_value=self.s3))
        self.sqs = boto3.client("sqs", region_name="ap-south-2")
        queue = self.sqs.create_queue(QueueName="exports")["QueueUrl"]
        self.enterContext(mock.patch.dict(os.environ, {"EXPORT_QUEUE_URL": queue}))
        self.enterContext(mock.patch.object(create, "_sqs", self.sqs))
        self.party = {"partyId": "sample", "SK": "META", "photoExpiresAt": NOW + 86400, "photoCleanup": "pending"}
        self.table.put_item(Item=self.party)
        self.put_photo("one", "photo.jpg", b"first original")
        self.put_photo("two", "photo.jpg", b"second original", status="KEPT")

    def put_photo(self, photo_id, filename, data, **extra):
        key = common.original_key("sample", photo_id, filename)
        self.s3.put_object(Bucket=common.BUCKET_NAME, Key=key, Body=data)
        self.table.put_item(Item={"partyId": "sample", "SK": common.photo_sk(photo_id), "photoId": photo_id,
                                  "filename": filename, "originalKey": key, "status": "READY", **extra})

    def start(self, ids=None, **options):
        event = {"pathParameters": {"partyId": "sample"},
                 "body": json.dumps({"photoIds": ids if ids is not None else ["one", "two"], **options})}
        result = create.lambda_handler(event, None)
        return result["statusCode"], json.loads(result["body"])

    def deliver(self, export_id, receive_count=1):
        job = exports.get_job("sample", export_id)
        event = {"Records": [{"messageId": "message", "body": json.dumps({
            "partyId": "sample", "exportId": export_id, "generation": job["generation"],
        }), "attributes": {"ApproximateReceiveCount": str(receive_count)}}]}
        return worker.lambda_handler(event, None)

    def status(self, export_id, party_id="sample"):
        result = get({"pathParameters": {"partyId": party_id, "exportId": export_id}}, None)
        return result, json.loads(result["body"])

    def archive(self, export_id):
        job = exports.get_job("sample", export_id)
        blob = self.s3.get_object(Bucket=common.BUCKET_NAME, Key=job["archiveKey"])["Body"].read()
        return zipfile.ZipFile(io.BytesIO(blob))

    def test_full_export_preserves_order_original_bytes_and_reuses_job(self):
        code, result = self.start(["two", "one"])
        self.assertEqual(code, 202)
        self.assertNotIn("downloadUrl", result)
        export_id = result["exportId"]
        self.assertEqual(self.deliver(export_id), {"batchItemFailures": []})
        with self.archive(export_id) as archive:
            self.assertEqual(archive.namelist(), ["001-photo.jpg", "002-photo.jpg"])
            self.assertEqual(archive.read("001-photo.jpg"), b"second original")
            self.assertEqual(archive.read("002-photo.jpg"), b"first original")
            self.assertTrue(all(item.compress_type == zipfile.ZIP_STORED for item in archive.infolist()))
        response, ready = self.status(export_id)
        self.assertEqual(response["headers"]["Cache-Control"], "no-store")
        self.assertEqual(ready["status"], "ready")
        self.assertEqual((ready["completed"], ready["total"]), (2, 2))
        self.assertEqual(parse_qs(urlsplit(ready["downloadUrl"]).query)["X-Amz-Expires"], ["300"])
        self.assertEqual(self.start(["two", "one"])[0], 200)
        queue = os.environ["EXPORT_QUEUE_URL"]
        messages = self.sqs.receive_message(QueueUrl=queue, MaxNumberOfMessages=10)["Messages"]
        self.assertEqual(len(messages), 1)
        with mock.patch.object(worker, "build") as build:
            self.assertEqual(self.deliver(export_id), {"batchItemFailures": []})
            build.assert_not_called()
        self.assertNotEqual(self.start(["one", "two"])[1]["exportId"], export_id)

    def test_queued_job_is_reused_and_processing_lease_prevents_duplicates(self):
        _, result = self.start()
        export_id = result["exportId"]
        generation = exports.get_job("sample", export_id)["generation"]
        self.assertEqual(self.start()[0], 202)
        self.assertEqual(exports.get_job("sample", export_id)["generation"], generation)
        self.table.update_item(Key=exports.job_key("sample", export_id),
                               UpdateExpression="SET #s = :s, leaseUntil = :lease",
                               ExpressionAttributeNames={"#s": "status"},
                               ExpressionAttributeValues={":s": "processing", ":lease": NOW + 100})
        with mock.patch.object(worker, "build") as build:
            self.assertEqual(self.deliver(export_id), {"batchItemFailures": [{"itemIdentifier": "message"}]})
            build.assert_not_called()
        with mock.patch.object(common, "now_epoch", return_value=NOW + 101):
            self.assertEqual(self.deliver(export_id), {"batchItemFailures": []})
        self.assertEqual(exports.get_job("sample", export_id)["status"], "ready")

    def test_live_photo_pair_and_video_only(self):
        self.put_photo("live", "holiday.HEIC", b"original heic", isLivePhoto=True, pairedPhotoId="movie", livePhotoRole="image")
        self.put_photo("movie", "holiday.MOV", b"original mov", isLivePhoto=True, pairedPhotoId="live", livePhotoRole="video")
        for mode, expected in [("pair", ["001-holiday.HEIC", "001-holiday.MOV"]), ("video", ["001-holiday.MOV"]),
                               ("still", ["001-holiday.HEIC"])]:
            _, result = self.start(["live"], mode=mode)
            self.deliver(result["exportId"])
            with self.archive(result["exportId"]) as archive:
                self.assertEqual(archive.namelist(), expected)
                if mode != "still":
                    self.assertEqual(archive.read("001-holiday.MOV"), b"original mov")

    def test_expired_jobs_and_incomplete_live_pairs_fail_without_an_archive(self):
        self.put_photo("broken", "live.HEIC", b"still", isLivePhoto=True, pairedPhotoId="missing", livePhotoRole="image")
        _, result = self.start(["broken"], mode="pair")
        self.deliver(result["exportId"])
        self.assertEqual(self.status(result["exportId"])[1]["status"], "failed")
        _, result = self.start()
        with mock.patch.object(common, "now_epoch", return_value=NOW + exports.JOB_SECONDS + 1):
            self.assertEqual(self.status(result["exportId"])[1]["status"], "failed")
            self.deliver(result["exportId"])
        self.assertNotIn("archiveKey", exports.get_job("sample", result["exportId"]))
        # The next request replaces the stale generation and can finish normally.
        self.assertEqual(self.start()[0], 202)
        self.deliver(result["exportId"])
        self.assertEqual(self.status(result["exportId"])[1]["status"], "ready")

    def test_transform_is_cached_and_reused_by_individual_downloads(self):
        data = io.BytesIO()
        Image.new("RGB", (2400, 1200), "red").save(data, "PNG")
        self.put_photo("large", "large.png", data.getvalue())
        _, result = self.start(["large"], quality="web")
        self.deliver(result["exportId"])
        with self.archive(result["exportId"]) as archive:
            with Image.open(io.BytesIO(archive.read("001-large.jpg"))) as image:
                self.assertEqual(image.size, (1080, 540))
        event = {"pathParameters": {"partyId": "sample", "photoId": "large"},
                 "queryStringParameters": {"format": "jpeg", "quality": "web"}}
        with mock.patch.dict(os.environ, {"MEDIA_CDN_DOMAIN": ""}):
            response = json.loads(download(event, None)["body"])
        self.assertTrue(response["cached"])

    def test_validation_missing_media_limits_and_filename_safety(self):
        for ids, options in [([], {}), (["one", "one"], {}), (["../other"], {}), (["one"] * 501, {}),
                             (["one"], {"mode": "motion"}), (["one"], {"quality": "web", "mode": "pair"})]:
            self.assertEqual(self.start(ids, **options)[0], 400)
        for ids in [["missing"], ["one"]]:
            _, result = self.start(ids)
            with mock.patch.object(exports, "MAX_BYTES", 1):
                self.deliver(result["exportId"])
            job = exports.get_job("sample", result["exportId"])
            self.assertEqual(job["status"], "failed")
            self.assertNotIn("archiveKey", job)
        self.put_photo("unsafe", "../../escape.jpg", b"safe")
        _, result = self.start(["unsafe"])
        self.deliver(result["exportId"])
        with self.archive(result["exportId"]) as archive:
            self.assertFalse(any("/" in name or "\\" in name for name in archive.namelist()))

    def test_expiry_blocks_creation_worker_and_links_and_removes_racing_upload(self):
        _, result = self.start()
        export_id = result["exportId"]
        self.deliver(export_id)
        self.party["photoExpiresAt"] = NOW + 20
        self.table.put_item(Item=self.party)
        self.assertEqual(parse_qs(urlsplit(self.status(export_id)[1]["downloadUrl"]).query)["X-Amz-Expires"], ["20"])
        with mock.patch.object(common, "now_epoch", return_value=NOW + 21):
            self.assertEqual(self.start()[0], 410)
            self.assertEqual(self.status(export_id)[0]["statusCode"], 410)
        _, second = self.start(["one"])
        upload = self.s3.upload_fileobj
        def expire_during_upload(*args, **kwargs):
            upload(*args, **kwargs)
            self.party["photoExpiresAt"] = NOW
            self.table.put_item(Item=self.party)
        with mock.patch.object(self.s3, "upload_fileobj", side_effect=expire_during_upload):
            self.deliver(second["exportId"])
        job = exports.get_job("sample", second["exportId"])
        self.assertEqual(job["status"], "failed")
        prefix = f"derivatives/sample/exports/{second['exportId']}/"
        self.assertEqual(self.s3.list_objects_v2(Bucket=common.BUCKET_NAME, Prefix=prefix)["KeyCount"], 0)

    def test_transient_failures_retry_then_expose_failure_and_allow_new_generation(self):
        _, result = self.start()
        export_id = result["exportId"]
        original = exports.get_job("sample", export_id)
        with mock.patch.object(worker, "build", side_effect=RuntimeError("temporary S3 error")), mock.patch.object(worker.log, "exception"):
            for attempt in (1, 2, 3):
                self.assertEqual(self.deliver(export_id, attempt), {"batchItemFailures": [{"itemIdentifier": "message"}]})
                self.assertEqual(exports.get_job("sample", export_id)["status"], "failed" if attempt == 3 else "queued")
        self.assertEqual(self.start()[0], 202)
        self.assertNotEqual(exports.get_job("sample", export_id)["generation"], original["generation"])
        with mock.patch.object(worker, "build") as build:
            worker.process(original, None, 1)
            build.assert_not_called()

    def test_queue_failure_and_party_scope(self):
        with mock.patch.object(create._sqs, "send_message", side_effect=RuntimeError("queue unavailable")):
            self.assertEqual(self.start()[0], 503)
        _, result = self.start()
        self.table.put_item(Item={"partyId": "other", "SK": "META"})
        self.assertEqual(self.status(result["exportId"], "other")[0]["statusCode"], 404)
        # Even corrupt metadata cannot cause the worker to read another party.
        self.table.update_item(Key={"partyId": "sample", "SK": "PHOTO#one"},
                               UpdateExpression="SET originalKey = :key",
                               ExpressionAttributeValues={":key": "originals/other/one/private.jpg"})
        self.deliver(result["exportId"])
        self.assertEqual(exports.get_job("sample", result["exportId"])["status"], "failed")

    def test_album_cleanup_deletes_export_archives_and_jobs(self):
        _, result = self.start()
        self.deliver(result["exportId"])
        self.party["photoExpiresAt"] = NOW - 1000
        self.table.put_item(Item=self.party)
        self.assertTrue(purge("sample", NOW - 900))
        self.assertIsNone(exports.get_job("sample", result["exportId"]))
        self.assertEqual(self.s3.list_objects_v2(Bucket=common.BUCKET_NAME, Prefix="derivatives/sample/exports/")["KeyCount"], 0)
        self.assertIsNotNone(common.get_party_item("sample"))
