# Default free reasoning model — 6 December 2026

Current default: Groq `openai/gpt-oss-120b`, for chat and daily saint content.
Preferred free backup: OpenRouter `google/gemma-4-31b-it:free`.

Groq's official model page lists reasoning, JSON object/schema output, and about
500 tokens/second. Its published free-plan limits list 30 requests/minute,
1,000 requests/day, 8,000 tokens/minute, and 200,000 tokens/day; any one can bind
first, and the app shares the backend account's quota. These published figures
are not a guarantee of app latency or the account's current remaining quota.

Quick/Thoughtful/Contemplative use low/medium/high reasoning effort. Daily saint
generation uses high effort with a 4,096-token Groq completion budget, JSON output,
validation, reviewed sources, and date/source caching. Free OpenRouter backups
use an 8,192-token budget. `include_reasoning: false` keeps thinking private. OpenRouter
backups also enable reasoning and exclude its trace, with a zero price ceiling.

The old Liquid route, Inkling Small, and Nemotron 3 Super were absent from the
current free catalog. Their saved IDs resolve to the current primary. Gemma 4
26B and Nemotron 3.5 Super VL are further JSON-capable free backups. Nemotron 3
Ultra remains available for chat, with no claim that it supports enforced JSON.

Provider priority is explicit release policy. The old `PRIMARY_PROVIDER` variable
is superseded, so an old Render `openrouter` value cannot defeat the new default.
No keys or authentication changes are needed. The live web app and Expo wrapper
share this backend, and native chat obtains the default from `/api/models`.

Sources checked for this update:

- https://console.groq.com/docs/model/openai/gpt-oss-120b
- https://console.groq.com/docs/reasoning
- https://console.groq.com/docs/rate-limits
- https://openrouter.ai/api/v1/models
- https://openrouter.ai/google/gemma-4-31b-it:free

## Superseded decision — 18 October 2026

Default: `liquid/lfm-2.5-2.6b:free` through OpenRouter, for chat and daily saint content.

The live catalog listed it at zero input/output cost, with mandatory reasoning,
a 65,536-token context, and JSON output support. Its public model page reported
229 tokens/second and 0.27-second P50 latency. These are OpenRouter aggregate
figures, not a benchmark of this deployment, and can change with free-tier load.

Other checked free routes included Inkling Small (103 tokens/second), North Mini
Code (65), Laguna XS (60), Dots3 Note (56), Nemotron 3.5 Super VL (52), Nemotron
3 Ultra (48), Gemma 4 26B (41), Nemotron 3 Super (41), Gemma 4 31B (26), Xing4.0
(22), and Nemotron 3.5 Lightning (5). Coding specialists and content moderation
models are unsuitable defaults for this general conversation product. Inkling
Small and Nemotron 3 Super are stronger free fallbacks.

Liquid is a small reasoning model. Its model card advises against knowledge-heavy
tasks and states that prompts/outputs may be retained and used for training.
The model picker and backend documentation disclose that tradeoff. Daily saint
content receives the complete sourced biography plus a reviewed Augustine passage;
it does not depend on the model inventing a historical connection from memory.

The reasoning config is `{ enabled: true, exclude: true }`. A zero price ceiling
and `:free` IDs prevent routing a free-model request to a paid variant. A 4,096
token minimum leaves room for private reasoning as well as the answer. The joint
saint feature uses 8,192 tokens: the live 4,096-token run exhausted its budget
before finishing JSON. Supported fallback controls use low effort for Inkling
and a 1,024-token private budget for Nemotron 3 Super. Inkling's free endpoint
returned 403 during deployment checks, so it is not treated as confirmed usable.
Quick/Thoughtful/Contemplative still control the visible answer through prompts.

The saint biography (240–320 target words) and Augustine connection (90–140)
are generated together, validated, coalesced across concurrent calls, and cached
by date/name/source fingerprint. Invalid or truncated content uses a free backup,
then configured provider fallbacks, and finally explicitly marked sourced text.

## Sources

- [Live model catalog](https://openrouter.ai/api/v1/models)
- [Liquid free route and limitations](https://openrouter.ai/liquid/lfm-2.5-2.6b:free)
- [Inkling Small free route](https://openrouter.ai/thinkingmachines/inkling-small:free)
- [OpenRouter reasoning configuration](https://openrouter.ai/docs/guides/best-practices/reasoning-tokens)
- Reviewed Augustine passages and links are versioned in `saint-context.js`.

No credentials were read, copied, added to the browser, or committed for this change.
