import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseVersion } from './marketplace-version.mjs';
import { planRelease, resolveTagRef } from './plan-release.mjs';

const sha = 'a'.repeat(40);
const otherSha = 'b'.repeat(40);
const inputs = {
  manifest: { version: '0.10.0' },
  sha,
  lookupTag: () => undefined,
  isAncestor: () => assert.fail('Unexpected ancestry lookup'),
  latestVersion: async () => parseVersion('0.9.10'),
};

test('an untagged version above the Marketplace version gets a release tag', async () => {
  assert.deepEqual(await planRelease(inputs), { tag: 'release/v0.10.0' });
  for (const latest of ['0.10.0', '0.11.0']) {
    const result = await planRelease({ ...inputs, latestVersion: async () => parseVersion(latest) });
    assert.match(result.reason, /not newer than Marketplace/);
  }
});

test('an existing tag skips at the selected commit or an ancestor but fails elsewhere', async () => {
  const latestVersion = async () => assert.fail('Unexpected Marketplace lookup');
  const result = await planRelease({ ...inputs, latestVersion, lookupTag: () => sha });
  assert.match(result.reason, /already points/);
  const ancestor = await planRelease({ ...inputs, latestVersion, lookupTag: () => otherSha, isAncestor: () => true });
  assert.match(ancestor.reason, /already points/);
  await assert.rejects(
    planRelease({ ...inputs, latestVersion, lookupTag: () => otherSha, isAncestor: () => false }),
    /Refusing to move/,
  );
});

test('a failed Marketplace lookup blocks a release', async () => {
  const latestVersion = async () => { throw new Error('Marketplace unavailable'); };
  await assert.rejects(planRelease({ ...inputs, latestVersion }), /Marketplace unavailable/);
});

test('uses the peeled commit of an annotated tag and the direct SHA of a lightweight tag', () => {
  const ref = 'refs/tags/release/v0.10.0';
  assert.equal(resolveTagRef('', ref), undefined);
  assert.equal(resolveTagRef(`${sha}\t${ref}\n`, ref), sha);
  assert.equal(resolveTagRef(`${otherSha}\t${ref}\n${sha}\t${ref}^{}\n`, ref), sha);
});

test('the CLI emits a tag or an explicit skip, and fails without a push context', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'release-plan-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  execFileSync('git', ['init', '-q'], { cwd });
  execFileSync('git', ['remote', 'add', 'origin', '.'], { cwd });
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({
    name: 'quick-copy-as-markdown', publisher: 'akiega', version: '0.10.0',
  }));
  const cli = fileURLToPath(new URL('./run-release-plan.mjs', import.meta.url));
  const run = (marketplaceVersion, githubSha = sha) => {
    const gallery = { results: [{ extensions: [{
      publisher: { publisherName: 'akiega' },
      extensionName: 'quick-copy-as-markdown',
      versions: [{ version: marketplaceVersion }],
    }] }] };
    const fixture = `globalThis.fetch = async () => Response.json(${JSON.stringify(gallery)});`;
    return spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(fixture)}`, cli], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, GITHUB_SHA: githubSha, GITHUB_REPOSITORY: 'ega-org/vscode-extension-section-info' },
    });
  };

  const release = run('0.9.10');
  assert.equal(release.status, 0, release.stderr);
  assert.equal(release.stdout.trim(), 'release/v0.10.0');

  const skip = run('0.10.0');
  assert.equal(skip.status, 0, skip.stderr);
  assert.equal(skip.stdout.trim(), 'skip');
  assert.match(skip.stderr, /Skipping release: .*not newer than Marketplace/);

  const failure = run('0.9.10', '');
  assert.equal(failure.status, 1, failure.stderr);
  assert.equal(failure.stdout, '');
  assert.match(failure.stderr, /requires GITHUB_SHA/);
});
