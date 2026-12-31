import { readFileSync } from 'node:fs';
import { compareVersions, fetchMarketplaceVersion, parseVersion } from './marketplace-version.mjs';

const bump = ['major', 'minor', 'patch'].indexOf(process.argv[2]);
if (bump === -1) {
  throw new Error('Choose a patch, minor, or major version bump.');
}

const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
const { version } = manifest;
const repoVersion = parseVersion(version);
const latest = await fetchMarketplaceVersion(manifest);
const next = [...(compareVersions(repoVersion, latest) >= 0 ? repoVersion : latest)];
next[bump]++;
next.fill(0n, bump + 1);
if (compareVersions(next, latest) <= 0 || compareVersions(next, repoVersion) <= 0) {
  throw new Error('The bump must be greater than both the repository and Marketplace versions.');
}

console.error(`Repository: ${version}; Marketplace: ${latest.join('.')}; bump: ${next.join('.')}`);
console.log(next.join('.'));
