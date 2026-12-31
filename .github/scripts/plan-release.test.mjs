import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseVersion } from './marketplace-version.mjs';
import { planRelease, resolveTagRef } from './plan-release.mjs';

const sha = 'a'.repeat(40);
const otherSha = 'b'.repeat(40);
const inputs = {
  before: '0.9.9',
  manifest: { version: '0.10.0' },
  sha,
  lookupTag: () => undefined,
  latestVersion: async () => parseVersion('0.9.10'),
};

test('only a new version above the Marketplace version gets a release tag', async () => {
  assert.deepEqual(await planRelease(inputs), { tag: 'release/v0.10.0' });
  for (const latest of ['0.10.0', '0.11.0']) {
    const result = await planRelease({ ...inputs, latestVersion: async () => parseVersion(latest) });
    assert.match(result.reason, /not newer than Marketplace/);
  }
});

test('dependency-only changes and version downgrades skip before checking tags', async () => {
  for (const before of ['0.10.0', '0.11.0']) {
    const result = await planRelease({ ...inputs, before, lookupTag: () => assert.fail('Unexpected tag lookup') });
    assert.match(result.reason, /did not increase/);
  }
});

test('an existing tag skips at the selected commit but fails at any other commit', async () => {
  const latestVersion = async () => assert.fail('Unexpected Marketplace lookup');
  const result = await planRelease({ ...inputs, latestVersion, lookupTag: () => sha });
  assert.match(result.reason, /already points/);
  await assert.rejects(planRelease({ ...inputs, latestVersion, lookupTag: () => otherSha }), /Refusing to move/);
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
