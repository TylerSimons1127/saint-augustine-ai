const assert = require('node:assert/strict');
process.env.PORT = '0';
const { proxyStream } = require('./server.js');

async function run(chunks, fail = false) {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(`data: ${typeof chunk === 'string' ? chunk : JSON.stringify(chunk)}\n\n`));
      if (fail) controller.error(new Error('connection lost'));
      else controller.close();
    },
  });
  let output = '';
  await proxyStream({ body }, { write(chunk) { output += chunk; }, end() {} }, 'contemplative');
  return output.split('\n').filter(line => line.startsWith('data: ')).map(line => JSON.parse(line.slice(6)));
}
const message = { choices: [{ delta: { content: 'Peace be with you. How may I help?' } }] };
const finish = reason => ({ choices: [{ delta: {}, finish_reason: reason }] });
(async () => {
  const complete = await run([message, finish('stop'), '[DONE]']);
  assert(!complete.some(event => event.truncated || event.stalled), 'normal answer should be complete without TLDR');
  const limited = await run([message, finish('length'), '[DONE]']);
  assert(limited.some(event => event.truncated), 'token limit must remain visible');
  const interrupted = await run([message]);
  assert(interrupted.some(event => event.stalled), 'unterminated stream must remain visible');
  const doneOnly = await run([message, '[DONE]']);
  assert(!doneOnly.some(event => event.truncated || event.stalled), 'DONE confirms completion');
  console.log('PASS: stream completion uses provider signals, not answer wording.');
})().then(() => process.exit(0), error => { console.error(error); process.exit(1); });

