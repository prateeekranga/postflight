import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const cliBin = path.join(repoRoot, 'packages/cli/dist/index.js');

function runCliProc(args) {
  try {
    const stdout = execFileSync(process.execPath, [cliBin, ...args], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      code: err.status ?? 1,
      stdout: String(err.stdout ?? ''),
      stderr: String(err.stderr ?? ''),
    };
  }
}

describe('@postflight/cli — Integration Tests', () => {
  it('passes check on clean launch campaign and outputs valid JSON & SARIF 2.1.0', () => {
    const ok = runCliProc(['check', 'examples/campaigns/launch-announcement.md', '--format', 'json']);
    assert.equal(ok.code, 0, `Expected exit 0, stderr: ${ok.stderr}`);
    const parsed = JSON.parse(ok.stdout);
    assert.equal(parsed.passed, true);

    const sarifRes = runCliProc(['check', 'examples/campaigns/launch-announcement.md', '--format', 'sarif']);
    assert.equal(sarifRes.code, 0);
    const sarif = JSON.parse(sarifRes.stdout);
    assert.equal(sarif.version, '2.1.0');
  });

  it('exits non-zero on broken sponsored campaign with FTC/hashtag/Unicode failures', () => {
    const fail = runCliProc(['check', 'examples/campaigns/sponsored-promo-broken.md', '--format', 'json']);
    assert.equal(fail.code, 1);
    const parsed = JSON.parse(fail.stdout);
    assert.equal(parsed.passed, false);
    assert.ok(parsed.totalErrors > 0);
  });

  it('rejects empty and malformed triage input without a stack trace', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'postflight-triage-input-'));
    try {
      const emptyPath = path.join(tmpDir, 'empty.json');
      fs.writeFileSync(emptyPath, '[]\n', 'utf8');
      const empty = runCliProc(['triage', emptyPath, '--format', 'json']);
      assert.equal(empty.code, 1);
      assert.match(empty.stderr, /Error: No comments found/);
      assert.doesNotMatch(empty.stderr, /\n\s+at\s/);

      const malformedPath = path.join(tmpDir, 'malformed.json');
      fs.writeFileSync(malformedPath, '[{"id":"missing-required-fields"}]\n', 'utf8');
      const malformed = runCliProc(['triage', malformedPath, '--format', 'json']);
      assert.equal(malformed.code, 1);
      assert.match(malformed.stderr, /Error: Invalid comment at index 0/);
      assert.doesNotMatch(malformed.stderr, /\n\s+at\s/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('compiles canonical post, audits safezone/utm/triage/ffmpeg/tokens/contrast, and verifies killswitch chain', () => {
    const comp = runCliProc(['compile', 'examples/campaigns/canonical-thread-source.md', '--format', 'json']);
    assert.equal(comp.code, 0);
    const bundle = JSON.parse(comp.stdout);
    assert.ok(bundle.artifacts.length >= 4);
    const xArt = bundle.artifacts.find((a) => a.platform === 'x');
    assert.ok(xArt && xArt.posts.length >= 2, 'Expected X compiler to auto-thread long canonical post');

    const szFail = runCliProc(['safezone', '--preset', 'tiktok-ad', '--box', '800,950,200,150:CTA', '--format', 'json']);
    assert.equal(szFail.code, 1);
    assert.equal(JSON.parse(szFail.stdout).allClear, false);

    const szPass = runCliProc(['safezone', '--preset', 'tiktok-ad', '--box', '200,400,400,200:Title', '--format', 'json']);
    assert.equal(szPass.code, 0);
    assert.equal(JSON.parse(szPass.stdout).allClear, true);

    const utmDirty = runCliProc([
      'utm',
      '--url',
      'https://postflight.dev/?utm_source=LinkedIn&fbclid=123',
      '--platform',
      'linkedin',
      '--campaign',
      'launch',
      '--format',
      'json',
    ]);
    assert.equal(utmDirty.code, 1);
    const utmDirtyData = JSON.parse(utmDirty.stdout);
    assert.equal(utmDirtyData.hasClickIdNoise, true);
    assert.ok(utmDirtyData.canonicalUrl.includes('utm_source=linkedin'));

    const utmClean = runCliProc([
      'utm',
      '--url',
      'https://postflight.dev/?utm_source=linkedin&utm_medium=organic-social&utm_campaign=launch',
      '--platform',
      'linkedin',
      '--format',
      'json',
    ]);
    assert.equal(utmClean.code, 0);

    const triage = runCliProc(['triage', 'examples/comments-sample.json', '--format', 'json']);
    assert.equal(triage.code, 0);
    const triaged = JSON.parse(triage.stdout);
    assert.equal(triaged[0].intent, 'crisis-urgent');

    const ff = runCliProc(['ffmpeg', '--platform', 'instagram-reels', '--hdr', '--format', 'json']);
    assert.equal(ff.code, 0);
    assert.ok(JSON.parse(ff.stdout).command.includes('+faststart'));

    const contrast = runCliProc(['contrast', '--fg', '#141920', '--bg', '#F6F4EE', '--format', 'json']);
    assert.equal(contrast.code, 0);
    assert.equal(JSON.parse(contrast.stdout).aaNormal, true);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'postflight-ks-'));
    try {
      const frz = runCliProc(['killswitch', 'freeze', '--actor', 'ci-test', '--reason', 'Drill', '--dir', tmpDir]);
      assert.equal(frz.code, 0);
      const ver = runCliProc(['killswitch', 'verify', '--dir', tmpDir]);
      assert.equal(ver.code, 0);
      const res = runCliProc(['killswitch', 'resume', '--actor', 'ci-test', '--reason', 'Clear', '--dir', tmpDir]);
      assert.equal(res.code, 0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
