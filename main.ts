import fs from 'node:fs';

const redact = (s) =>
  s
    .replace(/(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL]')
    .replace(/\b(?:\d{4}[- ]?){3}\d{4}\b/g, '[CARD]');

let input;
let outPath;

try {
  const files = fs.readdirSync('/input', { withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => e.name);
  if (files.length > 0) {
    const name = files[0];
    input = fs.readFileSync(`/input/${name}`, 'latin1');
    fs.mkdirSync('/output', { recursive: true });
    outPath = `/output/${name.replace(/\.in$/, '')}.out`;
  }
} catch {
  // No /input directory: use stdin/stdout below.
}

if (input === undefined) {
  const data = fs.readFileSync(0, 'latin1');
  fs.writeFileSync(1, Buffer.from(redact(data), 'latin1'));
} else {
  fs.writeFileSync(outPath, Buffer.from(redact(input), 'latin1'));
}
