const assert = require("node:assert/strict");
process.env.PORT = "0";
const { proxyStream } = require("./server");
const answer = "# Prayer\n\n1. **Pray slowly.** Begin with peace.\n2. Read Scripture.\n3. Give thanks — χάρις and café.\n\n> A short quotation.\n";
function source(fragment) { return 'data: ' + JSON.stringify({ choices: [{ delta: { content: fragment } }] }) + '\n\n'; }
const wire = Buffer.from(source('<think>private analysis</think>') + source(answer) + 'data: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] }) + '\n\ndata: [DONE]\n\n');
(async () => {
  for (let step = 1; step <= 100; step++) {
    let i = 0; const body = new ReadableStream({ pull(c) { if (i >= wire.length) return c.close(); const end = Math.min(wire.length, i + step); c.enqueue(wire.subarray(i, end)); i = end; } });
    let text = ''; await proxyStream({ body }, { write(s) { text += s; }, end() {} }, { mobile: true });
    const events = text.split('\n').filter(x => x.startsWith('data: ')).map(x => JSON.parse(x.slice(6)));
    assert.equal(events.map(x => x.text || '').join(''), answer, `chunk size ${step}`);
    assert(!text.includes('private analysis')); assert.equal(events.at(-1).outcome, 'completed');
  }
  const conflict = Buffer.from(source("A valid answer remains visible.") + 'data: ' + JSON.stringify({error: {message: "provider error"}}) + '\n\n' + 'data: ' + JSON.stringify({choices: [{delta: {}, finish_reason: "stop"}]}) + '\n\n');
  let output = ""; const body = new ReadableStream({start(c){c.enqueue(conflict);c.close()}});
  await proxyStream({body}, {write(s){output += s},end(){}}, {mobile:true});
  assert.match(output, /"outcome":"interrupted"/, "provider errors take precedence over a stop event");
  const malformed = Buffer.from(source("Preserved answer.") + 'data: {invalid json}\n\n' + 'data: ' + JSON.stringify({choices: [{delta: {}, finish_reason: "stop"}]}) + '\n\n');
  let malformedOutput = "";
  await proxyStream({body: new ReadableStream({start(c){c.enqueue(malformed);c.close()}})}, {write(s){malformedOutput += s},end(){}}, {mobile:true});
  assert.match(malformedOutput, /"outcome":"interrupted"/, "malformed provider events cannot be reported as complete");
  await assertTerminalLayouts();
  await assertFinishDeadline();
  console.log('PASS: 100 SSE byte chunk sizes preserve all text, lists, UTF-8 and terminal state while hiding tagged reasoning.');
})().then(() => process.exit(0), e => { console.error(e); process.exit(1); });


async function assertTerminalLayouts() {
  const content = (text, reason) => 'data: ' + JSON.stringify({
    choices: [{ delta: { content: text, reasoning: "PRIVATE-409" }, finish_reason: reason }],
  }) + '\r\n\r\n';
  const done = "data: [DONE]\r\n\r\n";
  const error = 'data: {"error":{"message":"FIXTURE"},"choices":[{"delta":{"content":"never visible"}}]}\r\n\r\n';
  const first = content("First");
  const extra = content(" EXTRA");
  const stop = content(undefined, "stop");
  const length = content(undefined, "length");
  const markdown = "Analysis\n\n1. Café — χάρις 🌿\n\n" +
    "\x60\x60\x60text\nA_B\n\x60\x60\x60\n\n" + "  preserves spaces\n".repeat(32) + "END-731";
  for (const [records, expected, outcome, exhaustive] of [
    [[first, done, extra], "First", "completed", true],
    [[first, error, extra], "First", "interrupted", true],
    [[first, stop, extra, done], "First", "completed", true],
    [[first, length, stop, done], "First", "length", true],
    [[first, stop, length, done], "First", "length", true],
    [[first, "data: {bad}\r\n\r\n", stop], "First", "interrupted", true],
    [[first, content("<thi"), content("nk>PRIVATE-409"), stop], "First", "interrupted", true],
    [[first, "data:\r\n\r\n", ": heartbeat\r\n\r\n", stop.trimEnd()], "First", "completed", true],
    [[content("First", "stop"), done], "First", "completed", true],
    [[first, content(undefined, "unsupported"), done], "First", "interrupted", true],
    [[content(markdown), stop, done.trimEnd()], markdown, "completed", false],
  ]) {
    const chunks = records.map((record) => Buffer.from(record));
    const bytes = Buffer.concat(chunks);
    const layouts = [[bytes], chunks, Array.from(bytes, (byte) => Uint8Array.of(byte))];
    if (exhaustive) {
      for (let offset = 1; offset < bytes.length; offset++)
        layouts.push([bytes.subarray(0, offset), bytes.subarray(offset)]);
    } else {
      for (let seed = 1; seed <= 100; seed++) {
        let state = seed;
        const layout = [];
        for (let offset = 0; offset < bytes.length;) {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
          const end = Math.min(bytes.length, offset + (state % 53) + 1);
          layout.push(bytes.subarray(offset, end));
          offset = end;
        }
        layouts.push(layout);
      }
    }
    for (const layout of layouts) {
      const body = new ReadableStream({ start(controller) {
        layout.forEach((chunk) => controller.enqueue(chunk));
        controller.close();
      } });
      let output = "", ends = 0;
      const complete = await proxyStream({ body }, { write(s) { output += s; }, end() { ends++; } }, { mobile: true });
      const events = output.split("\n").filter((line) => line.startsWith("data: ")).map((line) => JSON.parse(line.slice(6)));
      assert.equal(events.map((event) => event.text ?? "").join(""), expected);
      assert.equal(events.filter((event) => event.outcome).length, 1);
      assert.equal(events.at(-1).outcome, outcome);
      assert.equal(complete, outcome === "completed");
      assert.equal(ends, 1);
    }
  }
}



async function assertFinishDeadline() {
  const actualSet = global.setTimeout;
  const actualClear = global.clearTimeout;
  const timers = new Set();
  global.setTimeout = (fn, ms, ...args) => {
    if (ms !== 75000) return actualSet(fn, ms, ...args);
    const alarm = () => fn(...args);
    timers.add(alarm);
    return alarm;
  };
  global.clearTimeout = (timer) => {
    if (!timers.delete(timer)) actualClear(timer);
  };
  let source, cancelled = 0, output = "", ends = 0;
  const pause = () => new Promise((resolve) => setImmediate(resolve));
  const body = new ReadableStream({
    start(controller) { source = controller; },
    cancel() { cancelled++; },
  });
  try {
    const pending = proxyStream({ body }, { write(s) { output += s; }, end() { ends++; } }, { mobile: true });
    source.enqueue(Buffer.from('data: {"choices":[{"delta":{"content":"First"},"finish_reason":"stop"}]}\n\n'));
    await pause();
    assert.equal(timers.size, 2);
    const [finishAlarm, oldIdle] = [...timers];
    source.enqueue(Buffer.from("data:\n\n: heartbeat\n\n"));
    await pause();
    assert.equal(timers.size, 2);
    assert(timers.has(finishAlarm));
    assert(!timers.has(oldIdle));
    finishAlarm();
    assert.equal(await pending, false);
    assert.match(output, /"text":"First"/);
    assert.match(output, /"outcome":"interrupted"/);
    assert.equal(ends, 1);
    assert.equal(cancelled, 1);
    assert.equal(timers.size, 0);
  } finally {
    global.setTimeout = actualSet;
    global.clearTimeout = actualClear;
  }
}
