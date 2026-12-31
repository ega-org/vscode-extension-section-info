export function parseVersion(version) {
  if (typeof version !== 'string' || !/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(version)) {
    throw new Error(`Expected a numeric major.minor.patch version, got ${JSON.stringify(version)}`);
  }
  return version.split('.').map(BigInt);
}

export function compareVersions(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return a[i] > b[i] ? 1 : -1;
    }
  }
  return 0;
}

export async function fetchMarketplaceVersion({ name, publisher }) {
  const extensionId = 'akiega.quick-copy-as-markdown';
  if (`${publisher}.${name}` !== extensionId) {
    throw new Error(`Expected Marketplace extension ${extensionId}, got ${publisher}.${name}`);
  }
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
    throw new Error(`Marketplace returned no public versions for ${extensionId}.`);
  }
  return extension.versions.map(item => parseVersion(item.version)).reduce(
    (highest, candidate) => compareVersions(candidate, highest) > 0 ? candidate : highest,
  );
}
