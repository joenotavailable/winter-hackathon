"""No AWS network calls. Exercise the actual presigner with dummy test credentials."""
import json
import os
from pathlib import Path
import sys
from unittest import TestCase, mock
from urllib.parse import urlsplit, parse_qs

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "layers/common/python")]
with mock.patch.dict(os.environ, {
    "AWS_REGION": "ap-south-2", "AWS_DEFAULT_REGION": "ap-south-2",
    "AWS_ACCESS_KEY_ID": "EXAMPLE", "AWS_SECRET_ACCESS_KEY": "TEST_ONLY",
    "TABLE_NAME": "Offline", "BUCKET_NAME": "example-hyderabad-photos"
}, clear=True):
    import common
from functions.create_party.app import lambda_handler as create
from functions.update_party.app import lambda_handler as update
from functions.presign_upload.app import lambda_handler as sign
from functions.list_photos.app import lambda_handler as gallery
from functions.download_transform.app import lambda_handler as download
from functions.rsvp_guest.app import lambda_handler as rsvp
from functions.expire_photos.app import lambda_handler as clean

NOW = 1797772857
EVENT = {"pathParameters": {"partyId": "sample", "photoId": "one"},
         "headers": {"x-guest-id": "guest", "x-host-secret": "example"}}


class PhotoTest(TestCase):
    def setUp(self):
        self.table = mock.MagicMock()
        self.enterContext(mock.patch.object(common, "table", return_value=self.table))
        self.enterContext(mock.patch.object(common, "now_epoch", return_value=NOW))
        self.party = {"SK": "META", "partyId": "sample", "hostSecretHash": common.hash_secret("example")}
        self.photo = {"photoId": "one", "previewKey": "preview", "originalKey": "original", "status": "READY"}
        self.table.get_item.side_effect = lambda Key, **kwargs: {"Item": self.party if Key["SK"] == "META" else self.photo}
        self.table.query.return_value = {"Items": [self.photo]}

    def test_new_party_expiry_and_host_rsvp(self):
        event = {**EVENT, "body": json.dumps({"date": "2026-12-25T19:00:00+05:30"})}
        self.assertEqual(create(event, None)["statusCode"], 200)
        self.party = self.table.put_item.call_args.kwargs["Item"]
        self.assertEqual(self.party["photoCleanup"], "pending")
        self.assertEqual(self.party["photoExpiresAt"], common.event_expiry("2026-12-25T13:30Z"))
        self.assertEqual(self.party["photoExpiresAt"] - 864000, 1798205400)
        yes = {**EVENT, "body": '{"status":"yes"}'}
        self.assertEqual(rsvp(yes, None)["statusCode"], 403)
        yes["headers"] = {"x-guest-id": "second-browser"}
        self.assertEqual(rsvp(yes, None)["statusCode"], 200)

    def test_hyderabad_get_put_and_preview_use_region_and_cap_expiration(self):
        self.party["photoExpiresAt"] = NOW + 36
        put = json.loads(sign(EVENT, None)["body"])["uploadUrl"]
        preview = json.loads(gallery(EVENT, None)["body"])["clusters"][0]["photos"][0]["previewUrl"]
        get = json.loads(download(EVENT, None)["body"])["downloadUrl"]
        for url in [put, preview, get]:
            parsed = urlsplit(url)
            self.assertEqual(parsed.hostname, "example-hyderabad-photos.s3.ap-south-2.amazonaws.com")
            self.assertEqual(parse_qs(parsed.query)["X-Amz-Expires"], ["36"])

    def test_closed_album(self):
        self.party["photoExpiresAt"] = NOW
        self.assertEqual(sign(EVENT, None)["statusCode"], 410)
        self.assertEqual(download(EVENT, None)["statusCode"], 410)
        self.assertEqual(json.loads(gallery(EVENT, None)["body"])["clusters"], [])
        self.table.put_item.assert_not_called()

    def test_rescheduling_and_legacy_exemption(self):
        event = {**EVENT, "body": '{"date":"2027-01-14T12:00Z"}'}
        for cutoff in (None, NOW+100):
            if cutoff:
                self.party["photoExpiresAt"]=cutoff
            result=json.loads(update(event, None)["body"])
            self.assertEqual("photoExpiresAt" in result["updated"], cutoff is not None)
        self.party["photoExpiresAt"]=NOW
        self.assertEqual(update(event,None)["statusCode"],409)

    def test_cleanup_rechecks_deadlines_and_spares_non_photo_data(self):
        def query(**kwargs):
            if kwargs.get("IndexName"):
                return {"Items": [{"SK":"META","partyId":"sample"}]}
            return {"Items":[{"SK":sk} for sk in ("PHOTO#a","HASH#a","ASSET#a","COLLAGE#a","RSVP#a","META")]}
        self.table.query.side_effect=query
        s3=self.enterContext(mock.patch.object(common,"s3_client")).return_value
        s3.get_paginator.return_value.paginate.side_effect=lambda Bucket,Prefix: [
            {"Contents":[{"Key":Prefix+"one/asset"},{"Key":"derivatives/sample/collage/a.png"}]}]
        s3.delete_objects.return_value={}
        self.assertEqual(clean({},None)["cleaned"],0)
        self.party.update(photoCleanup="pending",photoExpiresAt=NOW+500)
        self.assertEqual(clean({},None)["cleaned"],0)
        s3.delete_objects.assert_not_called()
        self.party["photoExpiresAt"]=NOW-1000
        s3.delete_objects.return_value={"Errors":[{"Code":"InternalError"}]}
        with self.assertRaises(RuntimeError):
            clean({},None)
        self.table.update_item.assert_not_called()
        s3.delete_objects.reset_mock()
        s3.delete_objects.return_value={}
        self.assertEqual(clean({},None)["cleaned"],1)
        self.assertEqual([x.kwargs["Delete"]["Objects"] for x in s3.delete_objects.call_args_list],
                         [[{"Key":"originals/sample/one/asset"}],[{"Key":"derivatives/sample/one/asset"}]])
        batch=self.table.batch_writer.return_value.__enter__.return_value
        self.assertEqual([x.kwargs["Key"]["SK"] for x in batch.delete_item.call_args_list],["PHOTO#a","HASH#a","ASSET#a"])
