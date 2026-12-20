# Redactor Notes

## Round 1 — design

- Encoding: read raw bytes once and decode with `latin1` (Node maps each byte to one UTF-16 code unit, U+0000–U+00FF); write back with `Buffer.from(text, 'latin1')`. The three regexes use only ASCII classes, so matching is unchanged, and every non-matched byte round-trips 1:1. UTF-8 decoding would turn invalid byte sequences into U+FFFD and corrupt arbitrary logs; latin1 is also V8's cheap one-byte string representation.
- Length effects: replacements (`[KEY]`, `[EMAIL]`, `[CARD]`) are ASCII, so each replacement character is one byte in latin1; length changes shift following bytes but never alter them.
- Pipeline: exactly one file read, then three global `String.prototype.replace` calls in the specified order (keys, emails, cards), then one write. Patterns are copied verbatim: key/email have no word boundaries (so `disk_usage_bytes_total` -> `di[KEY]`); cards keep `\b` and optional single space/hyphen gaps. No line splitting or extra parsing.
- I/O: if `/input` exists and has a file, read the first entry, create `/output` if needed, and write `<id>.out` (strip `.in`). Otherwise read all stdin and write stdout for local tests.
- Validation plan: `verify.mjs` generates the example, inside-word key, near-misses, mixed/positive cases, non-ASCII bytes, blank lines, and no-trailing-newline cases, then times a ~2 MB generated log.

## Round 2 — review before final rewrite

- Risk found: the first draft used TypeScript annotations (`: string`, `string | undefined`, non-null `!`). Plain `node main.ts` on Node 22 may require `--experimental-strip-types`, so the final rewrite will be pure JavaScript (import lines only) to run under plain `node main.ts`.
- The three regex literals stay verbatim in the order key -> email -> card, each a single global replace on the whole latin1 string.
- `verify.mjs` will self-generate all cases, including near-misses that must pass untouched, byte-exact comparisons with Buffers, stdin/stdout mode, and a timed ~2 MB run.

## Final verification (constraint by constraint)

- Entrypoint: `main.ts`, plain JavaScript with only `import fs from 'node:fs'`; `node --check main.ts` passes; no enums/namespaces, no deps, no network. (889 bytes, under 2KB target.)
- Input mode: if `/input` has a file, reads the first regular file once with `latin1`, ensures `/output`, writes `/output/<id>.out` with `.in` stripped; if `/input` is absent/empty/errors, reads fd 0 and writes fd 1. One read, one write.
- Transform order and patterns: exact verbatim `/(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g` then `/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g` then `/\b(?:\d{4}[- ]?){3}\d{4}\b/g`, global replaces on the whole string, no word boundaries added, no line splitting.
- Encoding/bytes: `latin1` decode/encode round-trips every byte 1:1; regexes are ASCII-only; replacements are ASCII so length shifts do not corrupt other bytes.
- Self-test: `node verify.mjs` -> 19 passed, 0 failed (example, inside-word key, short/uppercase near-misses, min-length keys, near-miss emails, 15/17-digit runs, dotted/double-space/left-and-right glued cards, UUID, phone, live_/test_ keys, subdomain/plus/percent/uppercase emails, mixed-gap/contiguous cards, key-before-email, non-ASCII UTF-8, invalid bytes, blank lines, no trailing newline).
- Timing: ~2.0 MB generated log (2,108,200 in / 1,261,600 out bytes), Node startup included: 310.7 / 204.4 / 189.1 ms across 3 runs, best 189.1 ms, byte-exact true, well under 1.5s.
