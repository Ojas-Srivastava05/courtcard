"""Offline checks of the handler's guards with a fake model and an in-memory counters table.
   python3 infra/guide/test_local.py      (needs boto3; makes live read-only calls to Courtcard's data)"""
import json
import os
import sys

os.environ.update(AWS_DEFAULT_REGION="ap-south-1", AWS_LAMBDA_FUNCTION_NAME="courtcard-guide", IP_MSGS="3",
                  ALLOWED_ORIGINS="https://courtcard-ten.vercel.app", DAY_USD="0.30", KILL_HITS_CONTAINER="50")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "lambda"))
import handler  # noqa: E402
from botocore.exceptions import ClientError  # noqa: E402


class FakeTable:
    def __init__(self):
        self.items = {}

    def update_item(self, Key, UpdateExpression, ExpressionAttributeValues, ConditionExpression=None, **_):
        it = self.items.setdefault(Key["k"]["S"], {})
        v = {k: int(x["N"]) for k, x in ExpressionAttributeValues.items()}
        if ConditionExpression:
            ok = all(it.get(a, 0) < v[":mcap"] for a in ["msgs"] if ":mcap" in v) and \
                 all(it.get(a, 0) < v[":cap"] for a in ["n"] if ":cap" in v) and \
                 all(it.get(a, 0) <= v[":clim"] for a in ["c"] if ":clim" in v)
            if not ok:
                raise ClientError({"Error": {"Code": "ConditionalCheckFailedException"}}, "UpdateItem")
        for part in UpdateExpression.split(" SET ")[0].replace("ADD ", "").split(","):
            name, val = part.split()
            it[name] = it.get(name, 0) + v[val]
        return {"Attributes": {k: {"N": str(x)} for k, x in it.items()}}


class FakeModel:
    """First call asks for the Bihar High Court list, second call answers."""
    def __init__(self):
        self.calls = []

    def converse(self, **kw):
        self.calls.append(kw)
        last = kw["messages"][-1]["content"][0]
        if "toolResult" in last:
            assert "Manoj" not in json.dumps(last), "model must not see advocate names"
            return {"stopReason": "end_turn", "usage": {"inputTokens": 3000, "outputTokens": 200},
                    "output": {"message": {"role": "assistant", "content": [{"text": "This is usually a bail matter..."}]}}}
        return {"stopReason": "tool_use", "usage": {"inputTokens": 2500, "outputTokens": 60},
                "output": {"message": {"role": "assistant", "content": [
                    {"toolUse": {"toolUseId": "t1", "name": "find_advocates", "input": {"court": "patna"}}}]}}}


def ev(body, origin="https://courtcard-ten.vercel.app", ip="1.2.3.4"):
    return {"requestContext": {"http": {"method": "POST", "sourceIp": ip}}, "headers": {"Origin": origin}, "body": json.dumps(body)}


def call(*a, **k):
    r = handler.handler(ev(*a, **k), None)
    return r["statusCode"], json.loads(r["body"])


handler.ddb = FakeTable()
handler.bedrock = FakeModel()
handler.lam = type("L", (), {"put_function_concurrency": lambda self, **k: print("  kill switch called", k)})()
q = {"messages": [{"role": "user", "text": "My brother was arrested in Patna, bail was rejected by the sessions court."}]}

code, b = call(q)
assert code == 200 and b["status"] == "ok" and b["advocates"] and all(a["href"].startswith("/high-courts/counsel/") for a in b["advocates"]), b
print("ok: answer with", len(b["advocates"]), "advocate cards; usage", b["usage"], "; note present:", bool(b["note"]))
assert call(q, origin="https://evil.example")[0] == 403; print("ok: foreign origin refused")
call(q); call(q)
code, b = call(q); assert code == 429 and b["status"] == "limited"; print("ok: per-visitor limit ->", b["status"])
code, b = call({"messages": [{"role": "user", "text": "hi"}, {"role": "assistant", "text": "x"}] * 7 + [{"role": "user", "text": "more"}]}, ip="9.9.9.9")
assert b["status"] == "too_long"; print("ok: conversation length cap")
assert call({"messages": "nope"}, ip="8.8.8.8")[0] == 400; print("ok: bad body")
handler.ddb.items[f"g#{handler.datetime.now(handler.IST):%Y-%m-%d}"]["c"] = 10**9
code, b = call(q, ip="5.5.5.5"); assert b["status"] == "resting"; print("ok: daily spend ceiling ->", b["status"])
handler._local["hits"] = 10**6
code, b = call(q, ip="6.6.6.6"); assert code == 429; print("ok: flood guard ->", b["status"])
print("all offline checks passed")
