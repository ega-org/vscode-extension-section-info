import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fetchMarketplaceVersion } from './marketplace-version.mjs';
import { planRelease, resolveTagRef } from './plan-release.mjs';

const { GITHUB_SHA: sha, GITHUB_REPOSITORY: repository } = process.env;
if (!sha || !repository) {
  throw new Error('Release planning requires GITHUB_SHA and GITHUB_REPOSITORY.');
}

const { tag, reason } = await planRelease({
  manifest: JSON.parse(readFileSync('package.json', 'utf8')),
  sha,
  lookupTag: candidate => {
    const ref = `refs/tags/${candidate}`;
    const output = execFileSync('git', ['ls-remote', 'origin', ref, `${ref}^{}`], { encoding: 'utf8' });
    return resolveTagRef(output, ref);
  },
  isAncestor: (ancestor, descendant) => {
    const status = execFileSync('gh', ['api', `repos/${repository}/compare/${ancestor}...${descendant}`, '--jq', '.status'], { encoding: 'utf8' }).trim();
    return status === 'ahead';
  },
  latestVersion: fetchMarketplaceVersion,
});

if (tag) {
  console.log(tag);
} else if (reason) {
  console.error(`Skipping release: ${reason}`);
  console.log('skip');
} else {
  throw new Error('Release planner returned neither a tag nor a skip reason.');
}
