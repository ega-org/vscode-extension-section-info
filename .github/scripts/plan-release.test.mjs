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
  isAncestor: () => assert.fail('Unexpected ancestry lookup'),
  latestVersion: async () => parseVersion('0.9.10'),
};

test('only a new version above the Marketplace version gets a release tag', async () => {
  assert.deepEqual(await planRelease(inputs), { tag: 'release/v0.10.0' });
  for (const latest of ['0.10.0', '0.11.0']) {
    const result = await planRelease({ ...inputs, latestVersion: async () => parseVersion(latest) });
    assert.match(result.reason, /not newer than Marketplace/);
  }
});

test('dependency-only changes and version downgrades skip without a Marketplace lookup', async () => {
  const latestVersion = async () => assert.fail('Unexpected Marketplace lookup');
  for (const before of ['0.10.0', '0.11.0']) {
    assert.match((await planRelease({ ...inputs, before, latestVersion })).reason, /did not increase/);
    const released = await planRelease({ ...inputs, before, latestVersion, lookupTag: () => otherSha, isAncestor: () => true });
    assert.match(released.reason, /did not increase/);
  }
});

test('a tag at another commit fails before the version check unless it is the earlier release', async () => {
  const latestVersion = async () => assert.fail('Unexpected Marketplace lookup');
  for (const before of ['0.10.0', '0.11.0']) {
    await assert.rejects(
      planRelease({ ...inputs, before, latestVersion, lookupTag: () => otherSha, isAncestor: () => false }),
      /Refusing to move/,
    );
  }
  await assert.rejects(
    planRelease({ ...inputs, latestVersion, lookupTag: () => otherSha, isAncestor: () => true }),
    /Refusing to move/,
  );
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
