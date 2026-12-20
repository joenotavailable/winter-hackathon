"""
SQS consumer. Triggered once per S3 ObjectCreated event under originals/.
Starts one Step Functions execution per uploaded asset.

S3 key shape: originals/{partyId}/{photoId}/{filename}
"""
import json
import os
import urllib.parse
import boto3

sfn = boto3.client("stepfunctions")
STATE_MACHINE_ARN = os.environ["STATE_MACHINE_ARN"]


def lambda_handler(event, context):
    for record in event["Records"]:
        body = json.loads(record["body"])
        # Direct S3->SQS event notification body
        for s3_record in body.get("Records", []):
            key = urllib.parse.unquote_plus(s3_record["s3"]["object"]["key"])
            parts = key.split("/")
            if len(parts) < 3 or parts[0] != "originals":
                continue
            party_id, photo_id = parts[1], parts[2]
            sfn.start_execution(
                stateMachineArn=STATE_MACHINE_ARN,
                name=f"{photo_id}-{s3_record['eventTime'].replace(':', '-')}"[:80],
                input=json.dumps({"partyId": party_id, "photoId": photo_id}),
            )
    return {"status": "ok"}
