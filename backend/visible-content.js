// Hide explicitly delimited reasoning in provider content without guessing that
// numbered lists, headings, quotations, or ordinary prose are internal thoughts.
// Providers' separate reasoning fields are never forwarded by proxyStream.
function createVisibleContentGate() {
  const opens = ["<think>", "<analysis>", "<reasoning>"];
  let buffer = "", closing = null;
  const longestSuffix = (value, patterns) => {
    const lower = value.toLowerCase(); let keep = 0;
    for (const pattern of patterns) for (let n = 1; n < pattern.length && n <= lower.length; n++)
      if (lower.endsWith(pattern.slice(0, n))) keep = Math.max(keep, n);
    return keep;
  };
  function drain(final = false) {
    const out = [];
    while (buffer) {
      const lower = buffer.toLowerCase();
      if (closing) {
        const end = lower.indexOf(closing);
        if (end >= 0) { buffer = buffer.slice(end + closing.length); closing = null; continue; }
        if (final) { buffer = ""; break; }
        const keep = longestSuffix(buffer, [closing]); buffer = keep ? buffer.slice(-keep) : ""; break;
      }
      let start = -1, tag = "";
      for (const candidate of opens) { const index = lower.indexOf(candidate); if (index >= 0 && (start < 0 || index < start)) { start = index; tag = candidate; } }
      if (start >= 0) { if (start) out.push(buffer.slice(0, start)); buffer = buffer.slice(start + tag.length); closing = "</" + tag.slice(1); continue; }
      const keep = final ? 0 : longestSuffix(buffer, opens);
      if (buffer.length > keep) out.push(buffer.slice(0, buffer.length - keep));
      buffer = keep ? buffer.slice(-keep) : ""; break;
    }
    return out;
  }
  function gate(chunk) { buffer += chunk; return drain(); }
  gate.final = () => drain(true);
  gate.unclosed = () => closing !== null;
  return gate;
}
module.exports = { createVisibleContentGate };
