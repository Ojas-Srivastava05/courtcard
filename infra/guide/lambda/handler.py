"""Courtcard guide: one chat turn per request, behind a Lambda Function URL.

The browser keeps the conversation (plain text only) and sends it each turn; nothing is stored here except
counters: a per-day hit/message/spend counter, a per-month spend counter, and a per-day message count for each
visitor keyed by a salted hash of the IP that changes every day. Counters expire on their own (DynamoDB TTL).

Cost guards, cheapest first:
  1. container-local hit counter -> trips the kill switch (reserved concurrency 0) on a flood
  2. global daily hit counter    -> trips the kill switch
  3. per-visitor daily messages  -> "you have reached today's limit"
  4. global daily messages and a daily + monthly spend ceiling, reserved before each model call at the
     worst case for that call and settled to the real cost afterwards -> "the guide is resting"
  5. per call: max output tokens, max 3 model calls per turn, capped message length and conversation length
"""
import base64
import hashlib
import json
import os
import time
from datetime import datetime, timedelta, timezone

import boto3
from botocore.exceptions import ClientError

import data
import llm
from prompt import SYSTEM, TOOLS

ENV = os.environ.get
TABLE = ENV("TABLE", "courtcard-guide-limits")
PRICE_IN = float(ENV("PRICE_IN_PER_M", "1.65"))     # USD per million input tokens of the chosen model (a little above list)
PRICE_OUT = float(ENV("PRICE_OUT_PER_M", "8.25"))   # USD per million output tokens (incl. reasoning tokens)
DAY_USD = float(ENV("DAY_USD", "0.30"))
MONTH_USD = float(ENV("MONTH_USD", "8.00"))
DAY_MSGS = int(ENV("DAY_MSGS", "1000"))
IP_MSGS = int(ENV("IP_MSGS", "25"))
KILL_HITS_DAY = int(ENV("KILL_HITS_DAY", "8000"))
KILL_HITS_CONTAINER = int(ENV("KILL_HITS_CONTAINER", "3000"))
MAX_TOKENS = int(ENV("MAX_TOKENS", "1200"))
MAX_CALLS = 3
MAX_USER_TURNS = 6
MAX_USER_CHARS = 700
MAX_ASSISTANT_CHARS = 1500
MAX_INPUT_TOKENS_GUESS = 9000  # worst-case prompt for one call (system + tools + capped history + tool results)
SALT = ENV("IP_SALT", "")
ORIGINS = {o.strip() for o in ENV("ALLOWED_ORIGINS", "").split(",") if o.strip()}
IST = timezone(timedelta(hours=5, minutes=30))

ddb = boto3.client("dynamodb")
lam = boto3.client("lambda")

_local = {"day": "", "hits": 0}

LEGAL_AID = {
    "note": "Not a recommendation. Courtcard lists advocates by how many recorded cases they have, not by quality or results. Check an advocate yourself (Bar Council enrolment, experience with your kind of case, fees in writing) before engaging anyone.",
    "aid": [
        {"label": "NALSA free legal aid helpline", "value": "15100"},
        {"label": "District Legal Services Authority", "value": "office in your district court complex"},
        {"label": "State Legal Services Authority", "value": "nalsa.gov.in/lsams"},
    ],
}

MSG = {
    "resting": "The guide is resting for today because it has reached its daily limit. Please try again tomorrow. For free legal help now, call the NALSA helpline 15100.\n\nगाइड आज की सीमा तक पहुँच गया है। कृपया कल फिर कोशिश करें। मुफ़्त कानूनी सहायता के लिए NALSA हेल्पलाइन 15100 पर कॉल करें।",
    "limited": "You have reached today's limit for the guide. Please come back tomorrow. For free legal help now, call the NALSA helpline 15100.\n\nआज के लिए आपकी सीमा पूरी हो गई है। कृपया कल आएँ। मुफ़्त कानूनी सहायता: NALSA हेल्पलाइन 15100।",
    "too_long": "This conversation has become long. Please start a new chat and describe your situation in a few lines.\n\nयह बातचीत लंबी हो गई है। कृपया नई बातचीत शुरू करें।",
    "unavailable": "The guide is not available right now. Please try again later. For free legal help, call the NALSA helpline 15100.\n\nगाइड अभी उपलब्ध नहीं है। मुफ़्त कानूनी सहायता: NALSA हेल्पलाइन 15100।",
    "busy": "The guide is busy. Please try again in a minute. For free legal help, call the NALSA helpline 15100.\n\nगाइड अभी व्यस्त है। कृपया एक मिनट बाद कोशिश करें।",
}


def resp(code, body):
    return {"statusCode": code, "headers": {"Content-Type": "application/json", "Cache-Control": "no-store"},
            "body": json.dumps(body, ensure_ascii=False)}


def canned(status, code=200):
    return resp(code, {"status": status, "reply": MSG[status], "advocates": [], **LEGAL_AID})


def kill_switch(reason):
    """Stop all invocations (throttled requests are not billed). The daily scheduler restores it."""
    print(json.dumps({"event": "kill_switch", "reason": reason}))
    try:
        lam.put_function_concurrency(FunctionName=os.environ["AWS_LAMBDA_FUNCTION_NAME"], ReservedConcurrentExecutions=0)
    except Exception as e:  # never let the guard itself fail open into a model call
        print(json.dumps({"event": "kill_switch_failed", "error": type(e).__name__}))


def add(key, exp, expr, values, cond=None, ret="NONE"):
    kw = {"TableName": TABLE, "Key": {"k": {"S": key}}, "UpdateExpression": expr + " SET exp = if_not_exists(exp, :exp)",
          "ExpressionAttributeValues": {**values, ":exp": {"N": str(exp)}}, "ReturnValues": ret}
    if cond:
        kw["ConditionExpression"] = cond
    return ddb.update_item(**kw)


def n(v):
    return {"N": str(v)}


def micro(usd):
    return int(round(usd * 1_000_000))


def clean_history(msgs):
    """Plain-text history from the browser -> Converse messages. Returns None if it is unusable."""
    if not isinstance(msgs, list) or not msgs:
        return None
    out = []
    for m in msgs[-2 * MAX_USER_TURNS - 2:]:
        if not isinstance(m, dict) or m.get("role") not in ("user", "assistant"):
            continue
        t = str(m.get("text") or "").strip()
        if not t:
            continue
        t = t[:MAX_USER_CHARS] if m["role"] == "user" else t[:MAX_ASSISTANT_CHARS]
        if out and out[-1]["role"] == m["role"]:
            out[-1]["content"][0]["text"] += "\n\n" + t
        else:
            out.append({"role": m["role"], "content": [{"text": t}]})
    while out and out[0]["role"] != "user":
        out.pop(0)
    if not out or out[-1]["role"] != "user":
        return None
    return out


def run_tool(name, args, cards):
    try:
        if name == "find_advocates":
            r = data.find_advocates(args.get("court"), args.get("area"), args.get("kind"))
        elif name == "lookup_advocate":
            r = data.lookup_advocate(args.get("name"), args.get("court"))
        else:
            return {"error": "unknown tool"}
    except Exception as e:
        print(json.dumps({"event": "tool_error", "tool": name, "error": type(e).__name__}))
        return {"error": "Courtcard's records did not respond. Say the list is not available right now."}
    if "error" in r:
        return r
    added = 0
    for a in r.get("advocates", []):
        if a["href"] not in {c["href"] for c in cards} and len(cards) < 10:
            cards.append({**a, "basis": r.get("basis")})
            added += 1
    # The model sees counts only, never names or figures, so it cannot repeat or embellish them.
    return {"court": r.get("court"), "area": r.get("area"), "listed_below": added,
            "basis": r.get("basis"),
            "note": "These advocates are shown to the person in a list under your reply. Do not repeat names or numbers."
                    if added else "No advocates to list for this court/area in Courtcard's records."}


def handler(event, context):
    http = (event.get("requestContext") or {}).get("http") or {}
    if http.get("method") != "POST":
        return resp(405, {"status": "error"})
    headers = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
    if ORIGINS and headers.get("origin") not in ORIGINS:
        return resp(403, {"status": "error"})
    body = event.get("body") or ""
    if event.get("isBase64Encoded"):
        body = base64.b64decode(body).decode("utf-8", "replace")
    if len(body) > 24_000:
        return resp(413, {"status": "error"})

    now = datetime.now(IST)
    day, month = now.strftime("%Y-%m-%d"), now.strftime("%Y-%m")
    ttl_day, ttl_month = int(time.time()) + 3 * 86400, int(time.time()) + 40 * 86400

    # 1. Flood guard inside this container: no database write needed.
    if _local["day"] != day:
        _local.update(day=day, hits=0)
    _local["hits"] += 1
    if _local["hits"] > KILL_HITS_CONTAINER:
        kill_switch("container hits")
        return canned("busy", 429)

    try:
        # 2. Global hit counter.
        g = add(f"g#{day}", ttl_day, "ADD hits :one", {":one": n(1)}, ret="UPDATED_NEW")
        if int(g["Attributes"]["hits"]["N"]) > KILL_HITS_DAY:
            kill_switch("daily hits")
            return canned("busy", 429)

        try:
            req = json.loads(body)
        except ValueError:
            return resp(400, {"status": "error"})
        messages = clean_history(req.get("messages") if isinstance(req, dict) else None)
        if messages is None:
            return resp(400, {"status": "error"})
        if sum(1 for m in messages if m["role"] == "user") > MAX_USER_TURNS:
            return canned("too_long")
        if not llm.ready():  # e.g. the API key parameter has not been stored yet
            return canned("unavailable")

        # 3. Per visitor (salted, daily-rotating hash of the IP; the IP itself is never stored).
        ip = http.get("sourceIp", "")
        vid = hashlib.sha256(f"{SALT}|{day}|{ip}".encode()).hexdigest()[:24]
        try:
            v = add(f"v#{vid}", ttl_day, "ADD n :one", {":one": n(1), ":cap": n(IP_MSGS)},
                    cond="attribute_not_exists(n) OR n < :cap", ret="UPDATED_NEW")
        except ClientError as e:
            if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return canned("limited", 429)
            raise
        left = IP_MSGS - int(v["Attributes"]["n"]["N"])

        # 4. Reserve the worst case for this turn against the daily and monthly ceilings.
        reserve = micro(MAX_CALLS * (MAX_INPUT_TOKENS_GUESS * PRICE_IN + MAX_TOKENS * PRICE_OUT) / 1e6)
        try:
            add(f"g#{day}", ttl_day, "ADD msgs :one, c :r", {":one": n(1), ":r": n(reserve), ":mcap": n(DAY_MSGS),
                                                             ":clim": n(micro(DAY_USD) - reserve)},
                cond="(attribute_not_exists(msgs) OR msgs < :mcap) AND (attribute_not_exists(c) OR c <= :clim)")
        except ClientError as e:
            if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return canned("resting")
            raise
        try:
            add(f"m#{month}", ttl_month, "ADD c :r", {":r": n(reserve), ":clim": n(micro(MONTH_USD) - reserve)},
                cond="attribute_not_exists(c) OR c <= :clim")
        except ClientError as e:
            add(f"g#{day}", ttl_day, "ADD c :r", {":r": n(-reserve)})
            if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return canned("resting")
            raise
    except ClientError as e:
        if e.response["Error"]["Code"] in ("ProvisionedThroughputExceededException", "ThrottlingException"):
            return canned("busy", 429)
        raise

    # 5. One turn of the conversation.
    cards, usage, status, text = [], {"in": 0, "out": 0, "calls": 0}, "ok", ""
    t0 = time.time()
    try:
        text, usage = llm.converse(SYSTEM, [{"role": m["role"], "text": m["content"][0]["text"]} for m in messages], TOOLS,
                                   MAX_TOKENS, MAX_CALLS, lambda name, args: run_tool(name, args, cards))
    except llm.ProviderError as e:
        print(json.dumps({"event": "model_error", "provider": llm.PROVIDER, "error": str(e)[:120]}))
        status = "busy" if e.code == 429 else "unavailable"  # 429: the provider's rate limit (e.g. Gemini free tier)
    actual = micro((usage["in"] * PRICE_IN + usage["out"] * PRICE_OUT) / 1e6)
    try:
        add(f"g#{day}", ttl_day, "ADD c :d", {":d": n(actual - reserve)})
        add(f"m#{month}", ttl_month, "ADD c :d", {":d": n(actual - reserve)})
    except ClientError:
        pass  # the reservation stays: errs on the side of spending less
    print(json.dumps({"event": "turn", "provider": llm.PROVIDER, "model": llm.MODEL, "status": status, "calls": usage["calls"], "in": usage["in"], "out": usage["out"],
                      "usd": actual / 1e6, "cards": len(cards), "ms": int((time.time() - t0) * 1000)}))
    if status == "busy":
        return canned("busy", 429)
    if status != "ok" or not text:
        return canned("unavailable")
    return resp(200, {"status": "ok", "reply": text, "advocates": cards, "remaining": left,
                      "usage": {"input_tokens": usage["in"], "output_tokens": usage["out"], "calls": usage["calls"], "usd": actual / 1e6},
                      **LEGAL_AID})
