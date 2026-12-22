// Run from the separately pinned verifier commit. Never import candidate code.
// A manifest produced by the build can describe delivery, but grants no rights.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const origin = 'https://github.com/phairo-enterprises/bus.git';
const queue = 'refs/heads/gh-pages';
const register = 'refs/heads/max/release-approvals';
const declaration = 'review/max-release.json';
const authority = 'review/max-approvals.json';
const sha = /^[0-9a-f]{40}$/;
const kinds = ['assets', 'ui', 'entryPoints'];
const git = (...args) => execFileSync('git', ['--no-replace-objects', ...args], {
  encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  env: {...process.env, GIT_TERMINAL_PROMPT: '0'}
});
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const commit = value => {
  requireThat(typeof value === 'string' && sha.test(value) && /[1-9a-f]/.test(value), 'Expected a full Git commit ID');
  return value;
};
const unique = (map, key, value) => {
  requireThat(!map.has(key), 'Duplicate declaration: ' + key);
  map.set(key, value);
};
function tree(ref) {
  const files = new Map();
  for (const item of git('ls-tree', '-rz', '--full-tree', commit(ref)).split('\0')) {
    if (!item) continue;
    const match = /^(100644|100755) blob ([0-9a-f]{40})\t([^\0\r\n\t\\]+)$/.exec(item);
    requireThat(match, 'Only regular source files are allowed in the public tree');
    unique(files, match[3], match[1] + ':' + match[2]);
  }
  return files;
}
function read(ref, path) {
  return git('show', commit(ref) + ':' + path);
}
function record(object, fields, label) {
  requireThat(object && typeof object === 'object' && !Array.isArray(object) &&
    Object.keys(object).length === fields.length && fields.every(key => Object.hasOwn(object, key)),
    'Unexpected fields in ' + label);
}
function canonical(ref, path) {
  const raw = read(ref, path);
  const value = JSON.parse(raw);
  // One representation, no duplicate JSON keys or hidden trailing values.
  requireThat(raw === JSON.stringify(value, null, 2) + '\n', 'Noncanonical JSON in ' + path);
  return value;
}
function currentRefs() {
  const lines = git('ls-remote', '--refs', origin, queue, register).trim().split('\n');
  return new Map(lines.map(line => {
    const [id, name] = line.split('\t');
    return [name, commit(id)];
  }));
}
function fetchCommit(id, depth = 1) {
  git('fetch', '--quiet', '--no-tags', '--no-recurse-submodules', '--depth=' + depth, origin, commit(id));
}
function resolveCandidate() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const pr = event.pull_request;
  requireThat(process.env.GITHUB_EVENT_NAME === 'pull_request' &&
    event.repository.full_name === 'phairo-enterprises/bus' &&
    pr.base.repo.full_name === event.repository.full_name && pr.base.ref === 'gh-pages',
    'The approval check only accepts a pull request to phairo-enterprises/bus:gh-pages');
  const head = commit(pr.head.sha), base = commit(pr.base.sha), merge = commit(process.env.GITHUB_SHA);
  const refs = currentRefs();
  requireThat(refs.get(queue) === base, 'Release base changed. Review the updated candidate.');
  fetchCommit(merge, 2);
  const parents = git('show', '-s', '--format=%P', merge).trim();
  requireThat(parents === base + ' ' + head, 'The proposed merge does not have the expected base and head');
  const treeId = commit(git('rev-parse', head + '^{tree}').trim());
  requireThat(git('rev-parse', merge + '^{tree}').trim() === treeId,
    'Merge would change the reviewed tree. Update the public branch first.');
  console.log('Base', base, 'candidate', head, 'proposed tree', treeId);
  return {base, head, treeId, approval: refs.get(register)};
}
const verifier = 'tools/check-max-release.mjs';
const workflow = '.github/workflows/local-world.yml';
const bookkeeping = new Set([verifier, workflow, declaration]);
const digest = value => createHash('sha256').update(value).digest('hex');
const owner = 149274898; // Shared repository account. Never infer an architect decision from it.

// Compare just the release fields the existing Windows integrity job
// reconstructs. A new URL, script, inline handler, rule or startup member
// remains visible. Worker logic, including manifestChange, stays in scope.
function withoutStamps(path, text) {
  if (path === 'index.html' || path === 'plate/index.html') {
    return text.replace(/(data-(?:title-build|screen-id)=")[a-f0-9]{12}"/g, '$1_"')
      .replace(/(\?(?:asset|boot)=)[a-f0-9]{64}(?=")/g, '$1_')
      .replace(/( integrity="sha256-)[a-zA-Z0-9+/]{43}="/g, '$1_"');
  }
  if (path === 'map-stream-worker.js') {
    return text.replace(/^const version="[a-f0-9]{64}";$/m, 'const version="_";');
  }
  if (path === 'map-stream-version.js') {
    return text.replace(/^export const version="[a-f0-9]{64}";$/m, 'version')
      .replace(/^export const integrity="sha256-[a-zA-Z0-9+/]{43}=";$/m, 'integrity')
      .replace(/^export const titleBuild="[a-f0-9]{12}";$/m, 'title');
  }
  return null;
}
function stream(ref) {
  const raw = read(ref, 'map-stream-manifest.json');
  const value = JSON.parse(raw);
  requireThat(raw === JSON.stringify(value) + '\n', 'Noncanonical stream data');
  return value;
}
function normalizedStream(value) {
  // Preserve file identity, membership, chunk flags, worker and startup set.
  const files = Object.entries(value.files).map(([url, info]) => {
    const {integrity, bytes, ...flags} = info;
    return [url, flags];
  });
  return JSON.stringify({...value, files});
}
function changes(base, head, before, after) {
  const oldStream = stream(base), newStream = stream(head);
  const files = new Set([...before.keys(), ...after.keys()]);
  const changed = new Set(), generated = [], tests = [];
  for (const url of Object.keys(newStream.files)) {
    requireThat(url.startsWith('/') && after.has(url.slice(1)), 'Missing delivery path: ' + url);
  }
  for (const path of files) {
    if (before.get(path) === after.get(path)) continue;
    if (bookkeeping.has(path)) {
      requireThat(!Object.hasOwn(newStream.files, '/' + path), 'Release records cannot be runtime inputs');
      continue;
    }
    if (before.has(path) && after.has(path) && before.get(path).slice(0, 6) === after.get(path).slice(0, 6)) {
      if (path === 'map-stream-manifest.json' && normalizedStream(oldStream) === normalizedStream(newStream)) {
        generated.push(path);
        continue;
      }
      if (withoutStamps(path, '') !== null &&
          withoutStamps(path, read(base, path)) === withoutStamps(path, read(head, path))) {
        generated.push(path);
        continue;
      }
      if (/^tests\/[^/]+\.test\.mjs$/.test(path) &&
          !Object.hasOwn(oldStream.files, '/' + path) && !Object.hasOwn(newStream.files, '/' + path)) {
        tests.push(path);
        continue;
      }
    }
    changed.add(path);
  }
  console.log('Unchanged sources confer no approval. Delivery metadata', generated.length, 'test edits', tests.length);
  console.log('Review paths', JSON.stringify([...changed].sort()));
  return changed;
}

// A witness proves who wrote the public handoff and exactly which text was
// reviewed. The external register, never the PR or a URL, selects that text.
const checked = new Map();
async function witness(proof, phrase) {
  record(proof, ['comment', 'sha256'], 'evidence');
  requireThat(Number.isSafeInteger(proof.comment) && proof.comment > 0, 'Invalid evidence ID');
  const api = 'https://api.github.com/repos/phairo-enterprises/bus/issues';
  if (!checked.has(proof.comment)) {
    const response = await fetch(api + '/comments/' + proof.comment, {
      headers: {'User-Agent': 'MAX-release-review', Accept: 'application/vnd.github+json'},
      redirect: 'error', signal: AbortSignal.timeout(15000)
    });
    requireThat(response.ok, 'Evidence unavailable: ' + proof.comment + ' HTTP ' + response.status);
    checked.set(proof.comment, await response.json());
  }
  const comment = checked.get(proof.comment);
  const body = comment.body.replace(/\r/g, '');
  requireThat(comment.user.id === owner && comment.id === proof.comment &&
    comment.issue_url === api + '/93' && digest(body) === proof.sha256 && body.includes(phrase),
    'Evidence changed or does not substantiate this record: ' + proof.comment);
  console.log('Verified issue 93 comment', proof.comment, 'author ID', comment.user.id, 'digest', proof.sha256);
}

function declarations(manifest) {
  record(manifest, ['schema', ...kinds], declaration);
  requireThat(manifest.schema === 2, 'Unsupported declaration version');
  const result = new Map();
  for (const kind of kinds) {
    requireThat(Array.isArray(manifest[kind]), 'Missing declarations for ' + kind);
    for (const item of manifest[kind]) {
      record(item, ['id', 'operation', 'sources'], kind);
      const {id, operation, sources} = item;
      requireThat(typeof id === 'string' && /^[a-z0-9][a-z0-9._/-]{1,139}$/.test(id) &&
        ['add', 'change', 'restore', 'remove'].includes(operation), 'Invalid subject in ' + kind);
      requireThat(Array.isArray(sources) && sources.length && new Set(sources).size === sources.length &&
        sources.every(path => typeof path === 'string' && !bookkeeping.has(path) && path !== authority),
        'Invalid source list for ' + id);
      unique(result, kind + '/' + id, item);
    }
  }
  return result;
}

// A reviewer independently names the supplying subject, its operation, and
// the exact public source revision. Several subjects may share one file.
// A change anywhere in that file invalidates the review, including inline UI.
async function matchSubjects(registry, proposed, changed, before, after, excluded) {
  const owners = new Map(), reviewed = new Set(), accepted = new Set();
  requireThat(Array.isArray(registry.subjects) && Array.isArray(registry.additions), 'Missing release evidence');
  for (const permit of registry.additions) {
    record(permit, ['subject', 'source', 'decision'], 'specific approval');
    const name = permit.subject;
    requireThat(proposed.get(name)?.operation === 'add' && !accepted.has(name), 'Unmatched or duplicate addition: ' + name);
    const source = commit(permit.source);
    await witness(permit.decision, 'Architect approved MAX addition ' + name + ' at ' + source);
    accepted.add(name);
  }
  for (const entry of registry.subjects) {
    record(entry, ['subject', 'operation', 'sources', 'source', 'handoff'], 'reviewed subject');
    const {subject, operation, sources, source} = entry;
    const item = proposed.get(subject);
    requireThat(item && item.operation === operation && !reviewed.has(subject) &&
      JSON.stringify(item.sources) === JSON.stringify(sources), 'Unmatched or repeated subject: ' + subject);
    requireThat(operation !== 'add' || accepted.has(subject) &&
      registry.additions.some(p => p.subject === subject && p.source === source &&
        p.decision.comment !== entry.handoff.comment), 'New subject lacks separate architect approval: ' + subject);
    commit(source);
    requireThat(!excluded.has(source), 'Review requires an independent owner revision');
    await witness(entry.handoff, source);
    if (!owners.has(source)) {
      fetchCommit(source);
      owners.set(source, tree(source));
    }
    const supplied = owners.get(source);
    const seal = [];
    for (const path of sources) {
      requireThat((before.has(path) || after.has(path)) && before.get(path) !== after.get(path) &&
        supplied.get(path) === after.get(path), 'Unreviewed supplier or change inside ' + subject + ': ' + path);
      requireThat(after.has(path) || operation === 'remove', 'Undeclared removal: ' + path);
      changed.delete(path);
      seal.push([path, before.get(path) ?? null, after.get(path) ?? null]);
    }
    console.log('Inspected', operation, subject, source, digest(JSON.stringify(seal)));
    reviewed.add(subject);
  }
  requireThat(reviewed.size === proposed.size, 'Candidate contains unreviewed subjects: ' +
    [...proposed.keys()].filter(k => !reviewed.has(k)).join(', '));
  requireThat(!changed.size, 'Undeclared changes: ' + JSON.stringify([...changed].sort()));
}

async function main() {
  const {base, head, treeId, approval} = resolveCandidate();
  const pinned = commit(git('rev-parse', 'HEAD').trim());
  const before = tree(base), after = tree(head);
  requireThat(!after.has(authority), 'A release cannot supply its own approval register');
  requireThat(approval && ![head, base, pinned].includes(approval), 'Missing independent approval register');
  fetchCommit(approval);
  const independent = tree(approval);
  const registry = canonical(approval, authority);
  record(registry, ['schema', 'base', 'verifier', 'workflowBlob', 'publisher', 'subjects', 'additions'], authority);
  requireThat(registry.schema === 2 && registry.base === base && registry.verifier === pinned,
    'Unreviewed base or verifier. Check the register against the proposed release.');
  requireThat(after.get(verifier) === tree(pinned).get(verifier) && after.get(verifier) === independent.get(verifier) &&
    after.get(workflow) === '100644:' + commit(registry.workflowBlob), 'Workflow or verifier differs from independent review');
  console.log('Pinned verifier', pinned, 'independent register', approval);
  await witness(registry.publisher, 'Agent Gate Gatsby · 6b2a5b20-9564-83e9-be6c-e7dfd77e0150 · sole Main publisher');
  const changed = changes(base, head, before, after);
  const proposed = declarations(canonical(head, declaration));
  await matchSubjects(registry, proposed, changed, before, after, new Set([base, head, approval, pinned, process.env.GITHUB_SHA]));
  const final = currentRefs();
  requireThat(final.get(queue) === base && final.get(register) === approval, 'Release or approval reference moved');
  console.log('MAX release review passed for', head, 'tree', treeId, 'base', base, 'register', approval);
}
try { await main(); } catch (error) {
  console.error('MAX release held:', JSON.stringify(error.message));
  process.exitCode = 1;
}
