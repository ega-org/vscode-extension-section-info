import { compareVersions, parseVersion } from './marketplace-version.mjs';

export async function planRelease({ manifest, sha, lookupTag, isAncestor, latestVersion }) {
  const { version } = manifest;
  const current = parseVersion(version);

  const tag = `release/v${version}`;
  const target = lookupTag(tag);
  if (target) {
    if (target === sha || isAncestor(target, sha)) {
      return { reason: `${tag} already points to ${target}.` };
    }
    throw new Error(`${tag} points to ${target}, which is not an ancestor of ${sha}. Refusing to move it.`);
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
