"""Cause lists, fetched from inside India (Lambda courtcard-causelists, ap-south-1) and published straight to the site bucket.

GitHub-hosted runners cannot open connections to some of the court sites. This runs the same polite fetcher
(pipeline/causelists), with the same user agent, robots.txt checks and pauses, from the Mumbai region.
Lists already published stay when a court is unreachable; ones older than the rolling window are dropped.
"""
import os
import shutil

import boto3

from pipeline.causelists import run

BUCKET = os.environ["BUCKET"]
PREFIX = "courtcard/data/causelists/"
OUT = "/tmp/causelists"


def handler(event, _context):
    s3 = boto3.client("s3")
    shutil.rmtree(OUT, ignore_errors=True)
    had = {}
    for page in s3.get_paginator("list_objects_v2").paginate(Bucket=BUCKET, Prefix=PREFIX):
        for o in page.get("Contents", []):
            rel = o["Key"][len(PREFIX):]
            path = os.path.join(OUT, rel)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            s3.download_file(BUCKET, o["Key"], path)
            had[rel] = open(path, "rb").read()
    # today to three days ahead, so Friday's run finds Monday's list
    run.main(["--out", OUT, "--days=" + (event or {}).get("days", "0,1,2,3"), "--hcdb", os.environ["HCDB_URL"]])
    now = {}
    for d, _, files in os.walk(OUT):
        for f in files:
            p = os.path.join(d, f)
            now[os.path.relpath(p, OUT)] = open(p, "rb").read()
    # lists first, the index that points at them last
    for rel in sorted(now, key=lambda r: r == "index.json"):
        if had.get(rel) != now[rel]:
            s3.put_object(Bucket=BUCKET, Key=PREFIX + rel, Body=now[rel], ContentType="application/json",
                          CacheControl="public, max-age=300")
    for rel in had.keys() - now.keys():
        s3.delete_object(Bucket=BUCKET, Key=PREFIX + rel)
    return {"lists": sorted(r for r in now if r != "index.json")}
