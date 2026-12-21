"""GET /parties/{partyId}/exports/{exportId} — status and a fresh direct URL."""
import re

import common
import photo_exports as exports


def lambda_handler(event, context):
    params = event["pathParameters"]
    party = common.get_party_item(params["partyId"])
    if not party:
        return common.response(404, {"error": "party not found"})
    if common.photo_lifetime(party, 300) == 0:
        return common.response(410, {"error": "This photo dump has expired."})
    if not re.fullmatch(r"[a-f0-9]{64}", params["exportId"]):
        return common.response(404, {"error": "export not found"})
    job = exports.get_job(params["partyId"], params["exportId"])
    if not job:
        return common.response(404, {"error": "export not found"})
    result = common.response(200, exports.job_response(party, job))
    result["headers"]["Cache-Control"] = "no-store"
    return result
