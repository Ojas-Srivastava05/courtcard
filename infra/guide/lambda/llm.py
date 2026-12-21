"""Model providers for the guide. One turn = at most MAX_CALLS model calls with one tool round in between.

GUIDE_PROVIDER=openai  : any OpenAI-compatible /chat/completions endpoint (Gemini, OpenAI, Groq, ...).
                          GUIDE_LLM_BASE_URL, GUIDE_LLM_MODEL; API key read at runtime from the SSM SecureString
                          GUIDE_LLM_KEY_PARAM (default /courtcard/guide/llm-key), cached per container, never logged.
GUIDE_PROVIDER=bedrock : Amazon Bedrock Converse (MODEL_ID, MODEL_EXTRA).

Both return (text, usage) with usage = {"in", "out", "calls"}; failures raise ProviderError."""
import json
import os
import time
import urllib.error
import urllib.request

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

ENV = os.environ.get
PROVIDER = ENV("GUIDE_PROVIDER") or ("openai" if ENV("GUIDE_LLM_BASE_URL") else "bedrock")
BASE_URL = (ENV("GUIDE_LLM_BASE_URL") or "").rstrip("/")
MODEL = ENV("GUIDE_LLM_MODEL") or ENV("MODEL_ID", "in.anthropic.claude-haiku-5-5")
# Extra request fields, e.g. {"reasoning_effort": "minimal"} (Gemini 3 / OpenAI) /
# {"thinking": {"type": "disabled"}} (Bedrock Claude).
EXTRA = json.loads(ENV("GUIDE_LLM_EXTRA") or ENV("MODEL_EXTRA") or "{}")
MAX_TOKENS_PARAM = ENV("GUIDE_LLM_MAX_TOKENS_PARAM", "max_tokens")  # OpenAI reasoning models: max_completion_tokens
KEY_PARAM = ENV("GUIDE_LLM_KEY_PARAM", "/courtcard/guide/llm-key")
TIMEOUT = 25

_key = {"value": None, "checked": 0.0}
_ssm = None
_bedrock = None


class ProviderError(Exception):
    """Carries only a short, key-free description safe to log. .code is the HTTP status when there is one."""
    def __init__(self, msg, code=None):
        super().__init__(msg)
        self.code = code


_extra = {"ok": True}  # set False if the provider rejects EXTRA (e.g. a reasoning_effort value the model lacks)


def ready():
    """True when the provider can be called. For the OpenAI path: the key parameter exists."""
    return PROVIDER != "openai" or bool(_api_key())


def _api_key():
    global _ssm
    # Cache a found key for the container's life; re-check a missing one every 5 minutes.
    if _key["value"] or time.time() - _key["checked"] < 300 and _key["checked"]:
        return _key["value"]
    _key["checked"] = time.time()
    try:
        _ssm = _ssm or boto3.client("ssm")
        _key["value"] = _ssm.get_parameter(Name=KEY_PARAM, WithDecryption=True)["Parameter"]["Value"].strip() or None
    except ClientError as e:
        print(json.dumps({"event": "key_unavailable", "code": e.response["Error"]["Code"]}))
        _key["value"] = None
    return _key["value"]


def converse(system, messages, tools, max_tokens, max_calls, run_tool):
    """messages: [{"role": "user"|"assistant", "text": str}], alternating, ending with user.
    tools: [{"name", "description", "schema"}]. run_tool(name, args) -> JSON-serialisable result."""
    if PROVIDER == "openai":
        return _openai(system, messages, tools, max_tokens, max_calls, run_tool)
    return _bedrock_converse(system, messages, tools, max_tokens, max_calls, run_tool)


# ---------- OpenAI-compatible chat completions ----------

def _post(body):
    key = _api_key()
    if not key:
        raise ProviderError("no api key")
    req = urllib.request.Request(f"{BASE_URL}/chat/completions", data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            _key.update(value=None, checked=0.0)  # re-read the parameter next time (key may have been rotated)
        raise ProviderError(f"http {e.code}", e.code) from None  # body not logged: some providers echo part of the key
    except (urllib.error.URLError, TimeoutError, ValueError) as e:
        raise ProviderError(type(e).__name__) from None


def _openai(system, messages, tools, max_tokens, max_calls, run_tool):
    fns = [{"type": "function", "function": {"name": t["name"], "description": t["description"],
                                             "parameters": _plain_schema(t["schema"])}} for t in tools]
    msgs = [{"role": "system", "content": system}] + [{"role": m["role"], "content": m["text"]} for m in messages]
    usage, text = {"in": 0, "out": 0, "calls": 0}, ""
    for i in range(max_calls):
        body = {"model": MODEL, "messages": msgs, "tools": fns, MAX_TOKENS_PARAM: max_tokens, **(EXTRA if _extra["ok"] else {})}
        try:
            r = _post(body)
        except ProviderError as e:
            if e.code != 400 or not EXTRA or not _extra["ok"]:
                raise
            print(json.dumps({"event": "extra_rejected", "extra": list(EXTRA)}))  # retry once without it, remember
            _extra["ok"] = False
            r = _post({k: v for k, v in body.items() if k not in EXTRA})
        u = r.get("usage") or {}
        usage["in"] += u.get("prompt_tokens", 0)
        usage["out"] += u.get("completion_tokens", 0)  # includes reasoning tokens where the provider reports them
        usage["calls"] += 1
        choice = (r.get("choices") or [{}])[0]
        msg = choice.get("message") or {}
        text = (msg.get("content") or "").strip() or text
        calls = msg.get("tool_calls") or []
        if not calls or i == max_calls - 1:
            break
        msgs.append({"role": "assistant", "content": msg.get("content") or "", "tool_calls": calls[:3]})
        for c in calls[:3]:
            try:
                args = json.loads(c["function"].get("arguments") or "{}")
            except ValueError:
                args = {}
            msgs.append({"role": "tool", "tool_call_id": c["id"],
                         "content": json.dumps(run_tool(c["function"]["name"], args if isinstance(args, dict) else {}))})
    return text, usage


def _plain_schema(s):
    """Drop keywords some OpenAI-compatible providers (notably Gemini) reject."""
    if isinstance(s, dict):
        return {k: _plain_schema(v) for k, v in s.items() if k != "additionalProperties"}
    if isinstance(s, list):
        return [_plain_schema(v) for v in s]
    return s


# ---------- Amazon Bedrock Converse ----------

def _bedrock_converse(system, messages, tools, max_tokens, max_calls, run_tool):
    global _bedrock
    _bedrock = _bedrock or boto3.client("bedrock-runtime", config=Config(read_timeout=TIMEOUT, retries={"max_attempts": 2}))
    specs = [{"toolSpec": {"name": t["name"], "description": t["description"], "inputSchema": {"json": t["schema"]}}} for t in tools]
    msgs = [{"role": m["role"], "content": [{"text": m["text"]}]} for m in messages]
    usage, text = {"in": 0, "out": 0, "calls": 0}, ""
    for i in range(max_calls):
        kw = {"modelId": MODEL, "system": [{"text": system}], "messages": msgs,
              "inferenceConfig": {"maxTokens": max_tokens}, "toolConfig": {"tools": specs}}
        if EXTRA:
            kw["additionalModelRequestFields"] = EXTRA
        try:
            r = _bedrock.converse(**kw)
        except ClientError as e:
            raise ProviderError(f"{e.response['Error']['Code']}: {e.response['Error'].get('Message', '')[:80]}") from None
        u = r.get("usage", {})
        usage["in"] += u.get("inputTokens", 0) + u.get("cacheReadInputTokens", 0) + u.get("cacheWriteInputTokens", 0)
        usage["out"] += u.get("outputTokens", 0)
        usage["calls"] += 1
        msg = r["output"]["message"]
        text = "\n".join(b["text"] for b in msg["content"] if "text" in b).strip() or text
        uses = [b["toolUse"] for b in msg["content"] if "toolUse" in b]
        if r.get("stopReason") != "tool_use" or not uses or i == max_calls - 1:
            break
        msgs = msgs + [msg, {"role": "user", "content": [
            {"toolResult": {"toolUseId": t["toolUseId"], "content": [{"json": run_tool(t["name"], t.get("input") or {})}]}}
            for t in uses[:3]]}]
    return text, usage
