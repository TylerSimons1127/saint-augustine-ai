const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");

function notifier() {
  let resolve;
  const promise = new Promise((accept) => { resolve = accept; });
  return { promise, resolve };
}

async function bounded(promise, label) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label)), 2000);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

const first = 'data: {"choices":[{"delta":{"content":"First"}}]}\n\n';
const stop = 'data: {"choices":[{"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';

async function main() {
  let fixture;
  const provider = http.createServer(async (req, res) => {
    if (req.url === "/backup/models") return res.writeHead(200, { "Content-Type": "application/json" }).end("{\"data\":[]}");
    for await (const _ of req) { /* Synthetic request body. */ }
    const current = fixture;
    current.paths.push(req.url);
    res.once("close", () => { if (current.paths[0] === req.url) current.closed.resolve(); });
    current.started.resolve();
    if (current.stage === "reject-primary" && req.url.startsWith("/groq"))
      return res.writeHead(503, { "Content-Type": "application/json" }).end("{}");
    const clockPrimary = current.stage.startsWith("clock-") && req.url.startsWith("/groq");
    if (clockPrimary) current.unblock = () => {
      if (!res.headersSent) res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end(first + stop);
    };
    if (current.stage === "headers" || (clockPrimary && current.stage === "clock-headers")) return;
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.flushHeaders();
    if (current.stage === "first-bytes" || (clockPrimary && current.stage === "clock-bytes")) return;
    res.write(first);
    if (current.stage === "content") return;
    if (current.stage === "final") return res.write(stop);
    res.end(stop);
  });
  await once(provider.listen(0, "127.0.0.1"), "listening");
  const providerBase = "http://127.0.0.1:" + provider.address().port;
  Object.assign(process.env, {
    PORT: "0", GROQ_API_KEY: "fixture", GROQ_BASE_URL: providerBase + "/groq",
    OPENROUTER_API_KEY: "fixture", OPENROUTER_BASE_URL: providerBase + "/backup",
    PRIMARY_PROVIDER: "groq", BEDROCK_API_KEY: "fixture", BEDROCK_BASE_URL: providerBase + "/bedrock",
  });
  const listen = http.Server.prototype.listen;
  let backend;
  try {
    http.Server.prototype.listen = function (port, callback) {
      backend = this;
      return listen.call(this, Number(port), "127.0.0.1", callback);
    };
    require("./server");
  } finally {
    http.Server.prototype.listen = listen;
  }
  if (!backend.listening) await once(backend, "listening");
  const endpoint = "http://127.0.0.1:" + backend.address().port + "/api/chat";
  let client = 0;
  const send = (signal, keepModel, model = "groq-primary") => fetch(endpoint, {
    method: "POST", signal, headers: { "Content-Type": "application/json", "X-Forwarded-For": "192.0.2." + ++client },
    body: JSON.stringify({
      model, keepModel, completionEvents: true,
      messages: [{ role: "user", content: "Synthetic Stop case" }],
    }),
  });
  const begin = (stage) => ({
    stage, started: notifier(), closed: notifier(), paths: [],
  });
  try {
    const cases = [
      ...["headers", "first-bytes", "content", "final", "normal"].map((stage) => [stage, "groq-primary", "/groq/chat/completions"]),
      ["headers", "bedrock-primary", "/bedrock/chat/completions"],
      ["first-bytes", "bedrock-primary", "/bedrock/chat/completions"],
      ["headers", "google/gemma-4-31b-it:free", "/backup/chat/completions"],
      ["content", "google/gemma-4-31b-it:free", "/backup/chat/completions"],
    ];
    for (const [stage, model, upstreamPath] of cases) {
      fixture = begin(stage);
      const controller = new AbortController();
      const receiving = send(controller.signal, model !== "groq-primary", model);
      // Attach rejection handling before cancelling a pre-header attempt.
      void receiving.catch(() => {});
      await bounded(fixture.started.promise, "Provider start: " + stage);
      if (stage === "content") {
        const response = await bounded(receiving, "Client headers");
        const reader = response.body.getReader();
        try {
          const { value } = await bounded(reader.read(), "Visible bytes");
          assert.match(Buffer.from(value).toString(), /First/);
          controller.abort();
        } finally {
          reader.releaseLock();
        }
      } else if (stage === "normal" || stage === "final") {
        const response = await bounded(receiving, "Completion headers");
        assert.match(response.headers.get("X-Request-ID"), /^[0-9a-f-]{36}$/i);
        const wire = await bounded(response.text(), "Completed response");
        assert.equal((wire.match(/"outcome":"completed"/g) ?? []).length, 1);
        assert.match(wire, /"text":"First"/);
      }
      controller.abort();
      await bounded(fixture.closed.promise, "Provider remained open after " + stage);
      assert.deepEqual(fixture.paths, [upstreamPath], stage);
    }
    const catalogue = await bounded(fetch(endpoint.replace(/chat$/, "models")), "Legacy capability");
    assert.equal((await catalogue.json()).supportsKeepModel, true);
    for (const [stage, ms] of [["clock-headers", 20000], ["clock-bytes", 7000]]) {
      for (const expired of [false, true]) {
        const originalSet = global.setTimeout, originalClear = global.clearTimeout;
        const armed = notifier();
        const clock = { elapsed: 0, cancelled: false, advance(by) {
          this.elapsed += by;
          if (!this.cancelled && this.elapsed >= ms) this.callback();
        } };
        global.setTimeout = (callback, delay, ...args) => {
          if (delay !== ms) return originalSet(callback, delay, ...args);
          clock.callback = () => callback(...args);
          armed.resolve();
          return clock;
        };
        global.clearTimeout = (handle) => {
          if (handle === clock) clock.cancelled = true;
          else originalClear(handle);
        };
        try {
          fixture = begin(stage);
          const receiving = send(undefined, false);
          void receiving.catch(() => {});
          await bounded(Promise.all([fixture.started.promise, armed.promise]), "Provider clock armed");
          clock.advance(ms - 1);
          assert.deepEqual(fixture.paths, ["/groq/chat/completions"]);
          if (expired) clock.advance(1);
          else fixture.unblock();
          const result = await bounded(receiving, "Timed provider attempt settles");
          assert.match(await bounded(result.text(), "Timed provider completes"), /"outcome":"completed"/);
          assert.equal(clock.cancelled, true);
          await bounded(fixture.closed.promise, "Timed provider closes");
          assert.deepEqual(fixture.paths, expired ? ["/groq/chat/completions", "/backup/chat/completions"] : ["/groq/chat/completions"]);
        } finally {
          global.setTimeout = originalSet;
          global.clearTimeout = originalClear;
        }
      }
    }
    fixture = begin("reject-primary");
    const explicit = await bounded(send(undefined, true), "Explicit response");
    assert.equal(explicit.status, 503);
    await explicit.text();
    assert.deepEqual(fixture.paths, ["/groq/chat/completions"]);
    fixture = begin("reject-primary");
    const automatic = await bounded(send(undefined, false), "Automatic response");
    assert.match(await automatic.text(), /"outcome":"completed"/);
    assert.deepEqual(fixture.paths, ["/groq/chat/completions", "/backup/chat/completions"]);
  } finally {
    backend.closeAllConnections();
    provider.closeAllConnections();
    backend.close();
    provider.close();
  }
  console.log("PASS: bounded disconnects through headers, first bytes and content; normal/final controls and legacy model selection");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });

