# Courtcard guide (chat backend)

A person describes a legal problem in English or Hindi. The guide names the likely area of law and the usual forum,
gives the general next step, and lists advocates with the most **recorded cases** in that court (Supreme Court: by
subject area; High Courts: by court) with links to their Courtcard pages. It never ranks by success rate, never
says "best", never advises on the merits, and always shows a "not a recommendation" note and free legal-aid
contacts (NALSA 15100, State and District Legal Services Authorities).

```
browser (GuideChat.tsx) --POST {messages:[{role,text}]}--> Lambda Function URL (courtcard-guide, ap-south-1)
                                                              |-- DynamoDB courtcard-guide-limits (counters only)
                                                              |-- model: any OpenAI-compatible chat API (default Gemini Flash),
                                                              |          key from SSM /courtcard/guide/llm-key; or Bedrock (switch)
                                                              |-- tools: find_advocates / lookup_advocate
                                                                     |-- SC: <site>/data/rank.json (cached 6 h)
                                                                     |-- HC: Supabase hc_search (publishable, read-only)
```

Advocate cards come straight from the tool results and are rendered by the page. The model only sees how many
advocates were listed, never their names or figures, so it cannot invent or embellish them.

## Files

- `lambda/handler.py`: request handling, limits, the model loop
- `lambda/prompt.py`: system prompt and tool definitions
- `lambda/llm.py`: model providers (OpenAI-compatible chat completions, Amazon Bedrock Converse)
- `lambda/data.py`: the two lookups
- `deploy.sh`: creates or updates everything (idempotent): `AWS_PROFILE=kohra ./infra/guide/deploy.sh`
- `test_local.py`: offline checks of the guards with a fake model (`pip install boto3`)
- `e2e.py`: real conversations against the deployed endpoint, with cost per conversation

## Cost limits (target: at most about $10 a month even under abuse)

| Guard | Value | Effect |
|---|---|---|
| Max output tokens per model call | 1,200 | Gemini 3 thinking tokens count as output, so this covers thinking plus the answer |
| Model calls per turn | 3 | one tool round plus the answer |
| Message length / conversation | 700 chars / 6 user turns | longer chats are asked to start again |
| Per visitor per day | 25 messages | salted, daily-rotating hash of the IP; the IP is never stored |
| All visitors per day | 1,000 messages | then "the guide is resting" |
| Spend ceiling | $0.30 a day and $8 a month | worst case reserved before each turn, settled to the real cost after |
| Flood guard | 3,000 requests per container or 8,000 per day | the function sets its own concurrency to 0 (throttled requests are not billed); a schedule removes that at 00:05 IST |
| DynamoDB | provisioned 4 WCU / 1 RCU | a flood is throttled, not billed |
| Logs | 7 days, counts and cost only | no conversation text is logged |

Prices used for the ceiling are set slightly above list price (`PRICE_IN_PER_M` 0.33, `PRICE_OUT_PER_M` 2.75 USD
for Gemini 3.5 Flash-Lite, list $0.30 / $2.50 plus 10%; `gemini-3.8-flash` answered HTTP 503 on 21 Dec 2026); adjust in `deploy.sh` if the list price differs.
Reserved concurrency cannot be set above 0 while the account's concurrency limit is 10 (AWS keeps 10 unreserved);
the account limit itself caps the guide at 10 parallel requests.

## Wiring the site

Set the repository variable `GUIDE_URL` to the Function URL printed by `deploy.sh`. The nightly build passes it
as `NEXT_PUBLIC_GUIDE_URL`. `FEATURES.guide` is on only when that value is set, which shows the home-page card
and the floating launcher. Unset, the launchers stay hidden and `/guide/` shows the legal-aid contacts and a
"not switched on" note.
Allowed origins: https://ojas-srivastava05.github.io, https://courtcard-ten.vercel.app, http://localhost:3000,
http://127.0.0.1:3000 (edit `ORIGINS` in `deploy.sh` to add the S3 copy once it has a stable origin).

## Model provider

Set at deploy time (exported values win, otherwise the function's current values are kept):

| Variable | Gemini 3.5 Flash-Lite (default) | OpenAI mini | Bedrock |
|---|---|---|---|
| `GUIDE_PROVIDER` | `openai` | `openai` | `bedrock` |
| `GUIDE_LLM_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta/openai` | `https://api.openai.com/v1` | |
| `GUIDE_LLM_MODEL` | `gemini-3.5-flash-lite` | `gpt-5-mini` | (uses `MODEL_ID`) |
| `GUIDE_LLM_EXTRA` | `{"reasoning_effort": "low"}` | `{"reasoning_effort": "minimal"}` | |
| `GUIDE_LLM_MAX_TOKENS_PARAM` | `max_tokens` | `max_completion_tokens` | |
| `MAX_TOKENS` | `1200` | | |
| `PRICE_IN_PER_M` / `PRICE_OUT_PER_M` | `0.33` / `2.75` | `0.28` / `2.20` | `0.15` / `0.75` |

Gemini 3 models always think; `reasoning_effort: "minimal"` keeps that short. If a provider rejects the extra
fields with HTTP 400, the function retries once without them. A provider 429 is answered as "busy".

The API key is never in code, env vars or logs. The owner stores it once:
`aws ssm put-parameter --profile kohra --region ap-south-1 --name /courtcard/guide/llm-key --type SecureString --value "<key>"`
(add `--overwrite` to rotate). The function reads it at runtime (cached per container; a missing key is re-checked
every 5 minutes) and can read no other parameter. Until it exists the guide answers "not available right now".
Use a paid-tier key: on Google's free tier, prompts may be used to improve Google's products.

## Deployed

Endpoint (kohra, ap-south-1): https://rzjbyyv3wedv4jkzwja7ocsneq0zpamv.lambda-url.ap-south-1.on.aws/

## Bedrock access

New accounts need the Anthropic use-case form submitted once and a non-zero tokens-per-minute quota for
Claude Haiku 5.5. On this account both are blocked at account level: the form API answers "Your account is not
authorized to perform this action. Please create a support case", and the Haiku 5.5 tokens-per-minute quota is 0
(AWS default 10,000,000), which Service Quotas cannot raise because the request must exceed the default. Both need an
AWS Support case. Until then every call fails and the guide answers "not available right now".

Measured on 21 Dec 2026 (`e2e.py`, Gemini 3.5 Flash-Lite, free-tier key): 11 of 11 scenarios pass, about $0.002 per
conversation turn at paid prices. The free tier rate-limits quick bursts; those visitors get "busy, try in a minute".
