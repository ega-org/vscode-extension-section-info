import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { compareVersions, fetchMarketplaceVersion, parseVersion } from './marketplace-version.mjs';

export async function planRelease({ before, manifest, sha, lookupTag, isAncestor, latestVersion }) {
  const { version } = manifest;
  const current = parseVersion(version);
  const increased = compareVersions(current, parseVersion(before)) > 0;

  const tag = `release/v${version}`;
  const target = lookupTag(tag);
  if (target === sha) {
    return { reason: `${tag} already points to ${sha}.` };
  }
  // An unchanged version legitimately keeps its tag on the earlier release commit.
  if (target && (increased || !isAncestor(target, sha))) {
    throw new Error(`${tag} already points to ${target}, not ${sha}. Refusing to move it.`);
  }
  if (!increased) {
    return { reason: `Version did not increase (${before} → ${version}).` };
  }

  const latest = await latestVersion(manifest);
  if (compareVersions(current, latest) <= 0) {
    return { reason: `${version} is not newer than Marketplace version ${latest.join('.')}.` };
  }
  return { tag };
}

export function resolveTagRef(output, ref) {
  const refs = new Map(output.trim().split('\n').filter(Boolean).map(line => {
    const [sha, name] = line.trim().split('\t');
    return [name, sha];
  }));
  return refs.get(`${ref}^{}`) ?? refs.get(ref);
}

if (import.meta.main) {
  const { tag, reason } = await planRelease({
    before: JSON.parse(readFileSync(0, 'utf8')).version,
    manifest: JSON.parse(readFileSync('package.json', 'utf8')),
    sha: process.env.GITHUB_SHA,
    lookupTag: candidate => {
      const ref = `refs/tags/${candidate}`;
      const output = execFileSync('git', ['ls-remote', 'origin', ref, `${ref}^{}`], { encoding: 'utf8' });
      return resolveTagRef(output, ref);
    },
    isAncestor: (ancestor, descendant) => {
      const status = execFileSync('gh', ['api', `repos/${process.env.GITHUB_REPOSITORY}/compare/${ancestor}...${descendant}`, '--jq', '.status'], { encoding: 'utf8' }).trim();
      return status === 'ahead';
    },
    latestVersion: fetchMarketplaceVersion,
  });
  if (tag) {
    console.log(tag);
  } else {
    console.error(`Skipping release: ${reason}`);
  }
}
