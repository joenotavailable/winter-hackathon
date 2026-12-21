import base64
import json
import os
from pathlib import Path
import sys
from unittest import TestCase, mock
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "layers/common/python"))
with mock.patch.dict(os.environ, {
    "AWS_DEFAULT_REGION": "ap-south-2", "AWS_REGION": "ap-south-2",
    "AWS_ACCESS_KEY_ID": "EXAMPLE", "AWS_SECRET_ACCESS_KEY": "TEST_ONLY",
    "TABLE_NAME": "Offline", "BUCKET_NAME": "example-hyderabad-photos",
}, clear=True):
    import media_delivery as cdn


class PrivateDelivery(TestCase):
    def setUp(self):
        self.enterContext(mock.patch.dict(os.environ, {
            "MEDIA_CDN_DOMAIN": "demo.cloudfront.net", "MEDIA_KMS_KEY": "test-key",
            "MEDIA_PUBLIC_KEY": "test-id",
        }))
        self.enterContext(mock.patch.object(cdn.common, "now_epoch", return_value=1000))
        self.kms = self.enterContext(mock.patch.object(cdn, "_kms")).return_value
        self.kms.sign.return_value = {"Signature": b"test signature"}
        cdn._ticket.cache_clear()
        self.addCleanup(cdn._ticket.cache_clear)
        self.party = {"partyId":"abc", "photoExpiresAt":1020}

    def ticket(self, path):
        url = urlsplit(cdn.media_url(self.party, path))
        self.assertEqual(url.hostname, "demo.cloudfront.net")
        args = parse_qs(url.query)
        self.assertEqual(args["Hash-Algorithm"], ["SHA256"])
        encoded = args["Policy"][0].translate(str.maketrans("-~_", "+/="))
        policy = base64.b64decode(encoded)
        self.assertEqual(self.kms.sign.call_args.kwargs["Message"],policy)
        return json.loads(policy)["Statement"][0]

    def test_preview_ticket_reused_and_capped(self):
        for key in ("foo", "bar"):
            statement = self.ticket(f"derivatives/abc/{key}/preview.jpg")
            self.assertEqual(statement["Resource"], "https://demo.cloudfront.net/derivatives/abc/*/preview.jpg")
            self.assertEqual(statement["Condition"]["DateLessThan"]["AWS:EpochTime"],1020)
        self.kms.sign.assert_called_once()

    def test_exact_resize_only(self):
        key="derivatives/abc/one/jpeg_high.jpg"
        self.assertEqual(self.ticket(key)["Resource"],"https://demo.cloudfront.net/"+key)
        for invalid in ["originals/abc/one/pic.jpg","derivatives/abc/one/live_pair.zip",
                        "derivatives/other/one/preview.jpg","derivatives/abc/../preview.jpg"]:
            with self.assertRaises(ValueError):
                cdn.media_url(self.party,invalid)
        self.party["photoExpiresAt"]=1000
        with self.assertRaises(ValueError):
            cdn.media_url(self.party,key)
