'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, 'build.sh');

function runBuild({ failures = 0, http = '200', tx = 'https://tx.example/r4' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-build-'));
  try {
    const bin = path.join(dir, 'bin');
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, 'java'), `#!/bin/bash
echo "\${@: -1}" >> "$CALLS"
count=$(wc -l < "$CALLS")
if (( count <= FAILURES )); then echo "publisher failed"; exit 1; fi
echo "publisher succeeded"
`, { mode: 0o755 });
    fs.writeFileSync(path.join(bin, 'curl'), `#!/bin/bash
echo "$HTTP_CODE"
[[ "$HTTP_CODE" != 000 ]]
`, { mode: 0o755 });
    fs.writeFileSync(path.join(bin, 'sleep'), '#!/bin/bash\nexit 0\n', { mode: 0o755 });
    const output = path.join(dir, 'output.txt');
    const summary = path.join(dir, 'summary.txt');
    const calls = path.join(dir, 'calls.txt');
    const result = spawnSync('bash', [script], {
      cwd: dir,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        TX: tx,
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: summary,
        CALLS: calls,
        FAILURES: String(failures),
        HTTP_CODE: http,
      },
    });
    const read = (file) => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    return {
      status: result.status,
      log: result.stdout + result.stderr,
      output: read(output),
      summary: read(summary),
      calls: read(calls).trim().split('\n').filter(Boolean),
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('successful terminology build does not fall back', () => {
  const result = runBuild();
  assert.equal(result.status, 0);
  assert.deepEqual(result.calls, ['https://tx.example/r4']);
  assert.match(result.output, /terminology=enabled/);
  assert.doesNotMatch(result.summary, /skipped|unavailable/);
});

test('unreachable terminology server triggers a clearly marked fallback', () => {
  const result = runBuild({ failures: 2, http: '000' });
  assert.equal(result.status, 0);
  assert.deepEqual(result.calls, ['https://tx.example/r4', 'https://tx.example/r4', 'n/a']);
  assert.match(result.output, /terminology=fallback/);
  assert.match(result.log, /::warning::.*does not include terminology validation/);
  assert.match(result.summary, /does not include terminology validation/);
});

test('an unrelated build error does not cause fallback when the server responds', () => {
  const result = runBuild({ failures: 2, http: '200' });
  assert.notEqual(result.status, 0);
  assert.equal(result.calls.length, 2);
  assert.doesNotMatch(result.output, /terminology=fallback/);
});

test('a failed fallback remains a failed build', () => {
  const result = runBuild({ failures: 3, http: '503' });
  assert.notEqual(result.status, 0);
  assert.equal(result.calls[2], 'n/a');
  assert.match(result.output, /terminology=fallback/);
});

test('explicitly disabled terminology is clearly marked', () => {
  const result = runBuild({ tx: 'n/a' });
  assert.equal(result.status, 0);
  assert.deepEqual(result.calls, ['n/a']);
  assert.match(result.output, /terminology=disabled/);
  assert.match(result.summary, /explicitly disabled/);
});
