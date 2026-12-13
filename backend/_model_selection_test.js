const http = require("node:http");
const assert = require("node:assert/strict");
const net = require("node:net");
const ultra = "nvidia/nemotron-3-ultra-550b-a55b:free", muse = "meta/muse-ember-1.1:free";
const providerCalls = [];
let failRequested = false;
const stub = http.createServer(async (req, res) => {
  if (req.url === "/models") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ data: [
    { id: ultra, pricing: { prompt: "0", completion: "0" }, reasoning: { supported_efforts: ["high", "medium", "none"], default_effort: "high" } },
    { id: muse, pricing: { prompt: "0", completion: "0" }, reasoning: { supported_efforts: ["max", "high", "low"], default_effort: "max" } },
  ] }));
  let data = ""; for await (const chunk of req) data += chunk; providerCalls.push({ url: req.url, body: JSON.parse(data) });
  if (failRequested) return res.writeHead(429, { "content-type": "application/json" }).end(JSON.stringify({ error: { message: "busy" } }));
  res.writeHead(200, { "content-type": "text/event-stream" });
  res.end('data: {"choices":[{"delta":{"content":"Peace be with you, friend. Grace is a gift from God."},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
});
(async () => {
  await new Promise((r) => stub.listen(0, "127.0.0.1", r));
  const probe = net.createServer(); await new Promise((r) => probe.listen(0, "127.0.0.1", r)); const port = probe.address().port; await new Promise((r) => probe.close(r));
  Object.assign(process.env, { PORT: String(port), GROQ_API_KEY: "stub", OPENROUTER_API_KEY: "stub", GROQ_BASE_URL: `http://127.0.0.1:${stub.address().port}/groq`, OPENROUTER_BASE_URL: `http://127.0.0.1:${stub.address().port}` });
  require("./server"); const base = `http://127.0.0.1:${port}`;
  await new Promise((r) => setTimeout(r, 100));
  const list = await (await fetch(base + "/api/mobile/models")).json();
  assert.deepEqual(list.models.map((m) => m.id), ["groq-primary", ultra, muse]);
  assert.deepEqual(list.models[1].efforts, ["none", "medium", "high"]);
  for (const [id, effort] of [["groq-primary", "low"], [ultra, "medium"], [muse, "max"]]) {
    const response = await fetch(base + "/api/mobile/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model: id, effort, reasoning: "quick", completionEvents: true, messages: [{ role: "user", content: "Hello" }] }) });
    assert.equal(response.status, 200); const stream = await response.text(); assert.match(stream, /"outcome":"completed"/); const sent = providerCalls.at(-1);
    assert.equal(sent.body.model, id === "groq-primary" ? "openai/gpt-oss-120b" : id);
    if (id === "groq-primary") assert.equal(sent.body.reasoning_effort, effort);
    else assert.deepEqual(sent.body.reasoning, { effort, exclude: true });
    assert.equal(response.headers.get("x-provider-used"), id === "groq-primary" ? "groq" : "openrouter");
  }
  const count = providerCalls.length;
  const invalid = await fetch(base + "/api/mobile/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model: ultra, effort: "low", messages: [{ role: "user", content: "Hello" }] }) });
  assert.equal(invalid.status, 400); assert.equal(providerCalls.length, count);
  failRequested = true;
  const beforeFailure = providerCalls.length;
  const failed = await fetch(base + "/api/mobile/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model: ultra, effort: "high", messages: [{ role: "user", content: "Hello" }] }) });
  assert.equal(failed.status, 429); assert.equal(providerCalls.length, beforeFailure + 1);
  assert.match((await failed.json()).error, /selected model is unavailable/i);
  console.log("PASS: three model selections route directly; supported effort maps to each provider; unsupported effort is rejected."); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

