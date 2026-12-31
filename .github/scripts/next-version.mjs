import { readFileSync } from 'node:fs';

function parseVersion(version) {
  if (typeof version !== 'string' || !/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(version)) {
    throw new Error(`Expected a numeric major.minor.patch version, got ${JSON.stringify(version)}`);
  }
  return version.split('.').map(BigInt);
}

function compareVersions(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return a[i] > b[i] ? 1 : -1;
    }
  }
  return 0;
}

const bump = ['major', 'minor', 'patch'].indexOf(process.argv[2]);
if (bump === -1) {
  throw new Error('Choose a patch, minor, or major version bump.');
}

const { name, publisher, version } = JSON.parse(readFileSync('package.json', 'utf8'));
const extensionId = 'akiega.quick-copy-as-markdown';
if (`${publisher}.${name}` !== extensionId) {
  throw new Error(`Expected Marketplace extension ${extensionId}, got ${publisher}.${name}`);
}
const repoVersion = parseVersion(version);
const response = await fetch('https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery', {
  method: 'POST',
  headers: { Accept: 'application/json;api-version=7.2-preview.1', 'Content-Type': 'application/json' },
  body: JSON.stringify({ filters: [{ criteria: [{ filterType: 7, value: extensionId }] }], flags: 1 }),
  signal: AbortSignal.timeout(20_000),
});
if (!response.ok) {
  throw new Error(`Marketplace version query for ${extensionId} returned HTTP ${response.status}`);
}
const gallery = await response.json();
const extension = gallery.results?.flatMap(result => result.extensions ?? []).find(
  item => item.publisher?.publisherName === publisher && item.extensionName === name,
);
if (!extension?.versions?.length) {
  throw new Error(`Marketplace returned no public versions for ${extensionId}; refusing to bump.`);
}

const latest = extension.versions.map(item => parseVersion(item.version)).reduce(
  (highest, candidate) => compareVersions(candidate, highest) > 0 ? candidate : highest,
);
const next = [...(compareVersions(repoVersion, latest) >= 0 ? repoVersion : latest)];
next[bump]++;
next.fill(0n, bump + 1);
if (compareVersions(next, latest) <= 0 || compareVersions(next, repoVersion) <= 0) {
  throw new Error('The bump must be greater than both the repository and Marketplace versions.');
}

console.error(`Repository: ${version}; Marketplace: ${latest.join('.')}; bump: ${next.join('.')}`);
console.log(next.join('.'));
