import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const main = path.join(path.dirname(fileURLToPath(import.meta.url)), 'main.ts');

const ref = (s) =>
  s
    .replace(new RegExp('(sk|pk|mfk)_[A-Za-z0-9_-]{12,}', 'g'), '[KEY]')
    .replace(new RegExp('[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}', 'g'), '[EMAIL]')
    .replace(new RegExp('\\b(?:\\d{4}[- ]?){3}\\d{4}\\b', 'g'), '[CARD]');

const run = (buf) => {
  const t0 = process.hrtime.bigint();
  const r = spawnSync(process.execPath, [main], { input: buf, maxBuffer: 64 << 20 });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  if (r.status !== 0) throw new Error(r.stderr?.toString() || `exit ${r.status}`);
  return { out: r.stdout, ms };
};

const cases = [];
const add = (name, input, expected) =>
  cases.push({
    name,
    input: Buffer.isBuffer(input) ? input : Buffer.from(input, 'utf8'),
    expected: Buffer.isBuffer(expected) ? expected : Buffer.from(expected, 'utf8'),
  });

add(
  'example line',
  'user=alice@example.com token=sk_1234567890abcdef card=4532-1111-2222-3333 ok=200',
  'user=[EMAIL] token=[KEY] card=[CARD] ok=200',
);
add('inside-word key', 'disk_usage_bytes_total', 'di[KEY]');
add('near-miss short/uppercase keys', 'sk_short sk_12345678901 SK_123456789012', 'sk_short sk_12345678901 SK_123456789012');
add('min-length keys', 'sk_123456789012 pk_123456789012 mfk_123456789012', '[KEY] [KEY] [KEY]');
add('near-miss emails', 'bob@localhost a@b.c', 'bob@localhost a@b.c');
add('near-miss 15/17 digit runs', '123456789012345 12345678901234567', '123456789012345 12345678901234567');
add('near-miss dotted card', '4532.1111.2222.3333', '4532.1111.2222.3333');
add('near-miss double-space card', '4532  1111 2222 3333', '4532  1111 2222 3333');
add('near-miss card glued left', 'x4532-1111-2222-3333', 'x4532-1111-2222-3333');
add('near-miss card glued right', '4532-1111-2222-3333x', '4532-1111-2222-3333x');
add('near-miss UUID/phone', '550e8400-e29b-41d4-a716-446655440000 +1-555-123-4567 555-123-4567', '550e8400-e29b-41d4-a716-446655440000 +1-555-123-4567 555-123-4567');
add('live_/test_ prefix keys', 'live_sk_1234567890abcdef test_pk_1234567890abcdef mfk_abcdefghijkl', 'live_[KEY] test_[KEY] [KEY]');
add('emails subdomain/plus/percent/uppercase', 'Alice.Smith+tag%x@Sub.Example.COM a_b-c.d%e+f@x-y.co.uk', '[EMAIL] [EMAIL]');
add('cards mixed gaps/contiguous', '4532 1111-2222 3333 4532111122223333', '[CARD] [CARD]');
add('key replaced before email', 'sk_1234567890abcdef@example.com', '[KEY]@example.com');
add(
  'non-ASCII UTF-8 preserved',
  Buffer.from('héllo 世界 — café token=sk_1234567890abcdef end\n', 'utf8'),
  Buffer.from('héllo 世界 — café token=[KEY] end\n', 'utf8'),
);
add(
  'invalid bytes preserved',
  Buffer.concat([
    Buffer.from([0xff, 0xfe, 0x80, 0x0a]),
    Buffer.from('mail=x@y.zz\n', 'latin1'),
    Buffer.from([0xc3, 0x28, 0x0a]),
  ]),
  Buffer.concat([
    Buffer.from([0xff, 0xfe, 0x80, 0x0a]),
    Buffer.from('mail=[EMAIL]\n', 'latin1'),
    Buffer.from([0xc3, 0x28, 0x0a]),
  ]),
);
add('blank lines', '\n\n\n', '\n\n\n');
add('no trailing newline', 'a@b.co', '[EMAIL]');

let pass = 0;
let fail = 0;
for (const c of cases) {
  const { out } = run(c.input);
  if (Buffer.compare(out, c.expected) === 0) {
    pass++;
  } else {
    fail++;
    console.log(`FAIL ${c.name}\n  got: ${JSON.stringify(out.toString('latin1').slice(0, 160))}\n  exp: ${JSON.stringify(c.expected.toString('latin1').slice(0, 160))}`);
  }
}
console.log(`Cases: ${pass} passed, ${fail} failed`);

const line = '2026-01-01T00:00:00Z user=alice.smith+tag@sub.example.com token=sk_1234567890abcdef card=4532-1111-2222-3333 status=200 msg=ok\n';
const block = line.repeat(200);
const target = 2 * 1024 * 1024;
const bigText = block.repeat(Math.ceil(target / Buffer.byteLength(block, 'latin1')));
const bigIn = Buffer.from(bigText, 'latin1');
const expected = Buffer.from(ref(bigIn.toString('latin1')), 'latin1');

const times = [];
let bigOk = true;
for (let i = 0; i < 3; i++) {
  const { out, ms } = run(bigIn);
  times.push(ms);
  if (Buffer.compare(out, expected) !== 0) bigOk = false;
}
const minMs = Math.min(...times);
console.log(`Timing: input ${bigIn.length} bytes, output ${expected.length} bytes, runs ${times.map((t) => t.toFixed(1)).join('/')} ms, best ${minMs.toFixed(1)} ms, byte-exact=${bigOk}`);
if (!bigOk) process.exitCode = 1;
if (fail) process.exitCode = 1;
