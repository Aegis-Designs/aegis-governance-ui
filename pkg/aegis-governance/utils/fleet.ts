/**
 * Which commit an object came from, read from Fleet's own labels (docs/object-shapes.md). The object's `objectset.rio.cattle.io/id` annotation is
 * `default-<bundle>-<agent namespace>`; the bundle's `fleet.cattle.io/commit`
 * label is the commit. This is a bundle commit, never a claim about which PR
 * changed the object.
 */
import { FLEET_LOCAL, KObj, TYPES } from '../types';
import { condValue, findCondition } from './chip';

export const OBJECTSET_ID = 'objectset.rio.cattle.io/id';
export const COMMIT_LABEL = 'fleet.cattle.io/commit';
export const REPO_LABEL = 'fleet.cattle.io/repo-name';

export interface CommitSource {
  via: 'bundle' | 'gitrepo' | 'none';
  bundle?: string;
  repo?: string;
  commit?: string;
}

/** The bundle whose name the objectset id carries. The longest match wins (platform-backup-crd over platform-backup). */
export function bundleFor(obj: KObj, bundles: KObj[]): KObj | undefined {
  const id = obj.metadata?.annotations?.[OBJECTSET_ID];

  if (!id || !id.startsWith('default-')) {
    return undefined;
  }
  let best: KObj | undefined;

  for (const b of bundles || []) {
    const name = b.metadata?.name;

    if (name && id.startsWith(`default-${ name }-`) && (!best || name.length > best.metadata.name.length)) {
      best = b;
    }
  }

  return best;
}

export function commitFor(obj: KObj, bundles: KObj[], gitRepos: KObj[]): CommitSource {
  const b = bundleFor(obj, bundles);
  const label = b?.metadata?.labels?.[COMMIT_LABEL];

  if (b && label) {
    return {
      via: 'bundle', bundle: b.metadata.name, repo: b.metadata.labels?.[REPO_LABEL], commit: label
    };
  }
  const repoName = b?.metadata?.labels?.[REPO_LABEL];
  const repo = repoName ? (gitRepos || []).find((g) => g.metadata.name === repoName) : undefined;

  if (repo?.status?.commit) {
    return {
      via: 'gitrepo', repo: repo.metadata.name, commit: repo.status.commit
    };
  }

  return { via: 'none' };
}

export interface HeaderRepo {
  name: string;
  commit?: string;
  ready?: boolean;
}

/** Every GitRepo in fleet-local, by name, with its synced commit and Ready condition. */
export function headerRepos(gitRepos: KObj[]): HeaderRepo[] {
  return (gitRepos || [])
    .filter((g) => g.metadata?.namespace === FLEET_LOCAL)
    .map((g) => ({
      name:   g.metadata.name,
      commit: g.status?.commit,
      ready:  condValue(findCondition(g.status?.conditions, 'Ready')),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Ready count over fleet-local bundles. A bundle with no Ready condition is not counted as Ready. */
export function bundlesReady(bundles: KObj[]): { ready: number; total: number } {
  const local = (bundles || []).filter((b) => b.metadata.namespace === FLEET_LOCAL);

  return {
    ready: local.filter((b) => condValue(findCondition(b.status?.conditions, 'Ready')) === true).length,
    total: local.length,
  };
}

export const FLEET_TYPES = [TYPES.GIT_REPO, TYPES.BUNDLE];
