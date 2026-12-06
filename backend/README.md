# Saint Augustine AI backend

Zero-dependency Node.js service with Groq `openai/gpt-oss-120b` reasoning as
the default for chat and the daily saint feature. If Groq cannot answer,
OpenRouter starts with `google/gemma-4-31b-it:free`. Legacy Bedrock remains
available without Groq. Credentials and reasoning traces stay server-side.

The biography targets 240–320 words; the Augustine connection targets 90–140.
Both are generated together from the complete biography and a reviewed passage
from Augustine, then validated and cached by date, saint, and source fingerprint.
Concurrent requests share the same generation. Short sources are not padded.
Responses expose `summaryModel`, `summaryProvider`, `summarySource`, and reviewed
`connectionReferences`; source fallbacks never claim to be AI-generated.

Groq reasoning effort follows the answer mode: Quick uses low, Thoughtful medium,
and Contemplative high. Daily saint generation uses high effort and a 4,096-token
Groq completion budget for thinking and answer text; free OpenRouter backups use
8,192 tokens. Invalid or truncated content proceeds to a validated fallback.
Daily content is grounded in supplied biographies and reviewed Augustine passages.

## Run

```bash
cd backend
npm install
npm start
npm test
```

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP listen port. |
| `GROQ_API_KEY` | — | Server-side key for the primary Groq provider. |
| `GROQ_MODEL_ID` | `openai/gpt-oss-120b` | Groq model ID. |
| `GROQ_BASE_URL` | `https://api.groq.com/openai/v1` | Optional Groq-compatible API base URL. The server appends `/chat/completions`. |
| `GROQ_TIMEOUT_MS` | `20000` | Max time waiting for Groq response headers before trying OpenRouter. |
| `GROQ_STREAM_START_TIMEOUT_MS` | `7000` | Max time waiting for the first Groq stream bytes before trying OpenRouter. |
| `AWS_BEARER_TOKEN_BEDROCK` | — | Amazon Bedrock API key. Set it in Render's secret environment settings. `BEDROCK_API_KEY` is also accepted as an alias. |
| `AWS_REGION` | `us-east-1` | Bedrock region used by the default endpoint. |
| `BEDROCK_MODEL_ID` | `nvidia.nemotron-super-3-120b` | Primary Bedrock model ID. Choose a model available in the selected region that supports Chat Completions and streaming. |
| `BEDROCK_BASE_URL` | `https://bedrock-mantle.<region>.api.aws/v1` | Optional Bedrock API base URL override. Nemotron 3 Super serves Chat Completions on Bedrock Mantle. The server appends `/chat/completions`. |
| `BEDROCK_TIMEOUT_MS` | `20000` | Max time waiting for Bedrock response headers before trying OpenRouter. |
| `BEDROCK_STREAM_START_TIMEOUT_MS` | `7000` | Max time waiting for the first Bedrock stream bytes before trying OpenRouter. |
| `OPENROUTER_API_KEY` | — | Server-side key for free model fallbacks. |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` | Optional OpenRouter URL override, used by the self-contained backend checks. |
| `SYSPROMPT_CACHE_MS` | `120000` | Cache duration for the model picker list. |

Never commit provider keys or put them in frontend configuration. Groq's free
plan has provider-set quotas; all app users share the backend key's quota.
Provider priority is release policy: Groq, then OpenRouter, then legacy Bedrock
when eligible. The old `PRIMARY_PROVIDER` environment variable is superseded and
ignored, including an older `openrouter` value still present on Render.

## Routes

| Method | Route | Notes |
| --- | --- | --- |
| GET | `/api/health` | Liveness probe. |
| GET | `/api/healthz` | Liveness probe used before chat sends. |
| GET | `/api/models` | Configured primary option followed by OpenRouter fallback choices. |
| GET | `/api/readings` | Best-effort daily Mass readings. |
| GET | `/api/saint` | Saint of the day and its reflections. |
| POST | `/api/chat` | Streaming chat; forwards answer text only and discards reasoning. |
| POST/GET | `/api/feedback` | Category-only feedback; never stores conversation text. |

## Provider order

1. The browser can choose the configured primary or nominate a preferred
   OpenRouter backup. The server accepts only these known IDs; callers cannot
   use this public endpoint to proxy arbitrary paid models.
2. Groq GPT-OSS 120B answers first whenever Groq is configured. Reasoning effort
   is explicit and `include_reasoning: false` keeps private reasoning off the wire.
3. OpenRouter starts with Gemma 4 31B Free or the nominated curated backup.
   Reasoning is enabled internally and excluded from the response. Routes have
   a zero input/output price ceiling and prefer higher throughput.
4. Chat and daily saint generation share this order. The daily JSON feature tries
   Gemma 4 31B, Gemma 4 26B, and Nemotron 3.5 Super VL as its free backups. Nemotron
   3 Ultra remains a chat backup because its route lacks enforced JSON output.
   Saved requests naming retired Liquid, Inkling, or Nemotron 3 Super IDs resolve
   to the current primary without clearing local history or preferences.

The OpenRouter model list is cached and used for backup choices. If OpenRouter
is temporarily unable to list models while Groq or Bedrock is configured,
`/api/models` still returns the configured primary option.

## Data and credentials

Conversation history is stored in the browser. A message sent for a reply is
transmitted from the browser through this backend to Groq by default. Free
OpenRouter routes may receive the message if Groq cannot answer; legacy Bedrock
is available only without Groq. Each provider has its own data policies, so avoid
sending sensitive information. API keys remain in Render environment variables
and are not returned from health routes.

The Expo app's launch screen loads `https://staugustineai.vercel.app/`, which uses
this same backend. Reloading that screen picks up the deployed default without a
native rebuild. The separate native chat screen also takes its default from
`/api/models`; the configured primary is always first in that response.
