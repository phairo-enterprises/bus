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
    Object.keys(object).sort().join('\n') === [...fields].sort().join('\n'),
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
function sources(subjects, files) {
  const names = new Map(), coverage = new Map();
  record(subjects, ['schema', ...kinds], declaration);
  requireThat(subjects.schema === 1, 'Unknown MAX release declaration format');
  for (const kind of kinds) {
    const rows = subjects[kind];
    requireThat(Array.isArray(rows) && rows.length, 'Empty declaration: ' + kind);
    for (const row of rows) {
      record(row, ['id', 'sources'], kind);
      requireThat(typeof row.id === 'string' && /^[a-z0-9][a-z0-9._/-]{1,139}$/.test(row.id),
        'Each subject needs its specific stable ID');
      const name = kind + '/' + row.id;
      requireThat(Array.isArray(row.sources) && row.sources.length &&
        new Set(row.sources).size === row.sources.length, 'Empty or repeated source in ' + name);
      const seals = row.sources.map(path => {
        requireThat(typeof path === 'string' && files.has(path) &&
          path !== declaration && path !== authority, 'Missing or invalid source in ' + name + ': ' + path);
        if (!coverage.has(path)) coverage.set(path, new Set());
        coverage.get(path).add(kind);
        return [path, files.get(path)];
      });
      unique(names, name, createHash('sha256').update(JSON.stringify([name, seals])).digest('hex'));
    }
  }
  return {names, coverage};
}

// Discover direct Pages files even when the generated stream leaves them out.
// Bind the whole supplying source, including computed imports, procedural art,
// selectors and dynamically constructed UI. No parser heuristic can waive a seal.
const runtimeRoot = /^(?:plate|world|revive|update|axiom-gauge|vendor|games)\//;
const webFile = /\.(?:html?|xhtml|webmanifest|wasm|svg|css|woff2?|ttf|otf|ico|png|gif|jpe?g|webp|avif|bmp|mp[34]|ogg|wav|webm|glb|gltf|obj|ktx2?)$/i;
const script = /\.[cm]?js$/i;
const verifier = 'tools/check-max-release.mjs';
const gateFiles = new Set([declaration, verifier, '.github/workflows/local-world.yml']);
function inventory(base, head, files, coverage) {
  const previous = tree(base);
  const stream = JSON.parse(read(head, 'map-stream-manifest.json'));
  const live = new Set(Object.keys(stream.files).map(url => {
    requireThat(url.startsWith('/') && files.has(url.slice(1)), 'Missing delivery source: ' + url);
    return url.slice(1);
  }));
  for (const url of stream.startup) requireThat(live.has(url.slice(1)) && url.startsWith('/'), 'Unknown startup path: ' + url);
  const missing = [], counts = new Map();
  const need = (path, kind) => {
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
    if (kind === 'source' ? !coverage.has(path) : !coverage.get(path)?.has(kind)) missing.push([kind, path]);
  };
  for (const [path, blob] of files) {
    if (gateFiles.has(path) && !live.has(path)) continue;
    const delivered = live.has(path) || webFile.test(path) ||
      (runtimeRoot.test(path) && !/\.(?:txt|md)$/i.test(path)) ||
      (!path.includes('/') && (script.test(path) || path === 'map-stream-manifest.json'));
    // New or changed sources cannot hide under another suffix, a dormant
    // module, a test-only directory or a path outside the startup graph.
    if (!delivered && previous.get(path) === blob) continue;
    if (/\.(?:html?|xhtml|webmanifest|wasm)$/i.test(path) ||
        /(?:^|\/)(?:sw|[^/]*worker|main|map-bootstrap|plate-ui|redirect-to-shell|map-stream-version)\.[cm]?js$/i.test(path)) {
      need(path, 'entryPoints');
    } else if (/\.css$/i.test(path)) {
      need(path, 'ui');
    } else if (script.test(path)) {
      need(path, 'source');
    } else {
      need(path, 'assets');
    }
  }
  console.log('Generated delivery', live.size, 'startup', stream.startup.length, 'tracked', files.size);
  console.log('Required source coverage', Object.fromEntries(counts));
  for (const kind of [...kinds, 'source']) {
    const items = missing.filter(([k]) => k === kind).map(([,path]) => path);
    if (items.length) console.log('Undeclared', kind, items.length, JSON.stringify(items.slice(0, 12)));
  }
  return missing.length;
}
function decisions(ref, head, base, names) {
  requireThat(ref && ref !== head && ref !== base, 'Missing independent MAX approval register');
  fetchCommit(ref);
  const approved = canonical(ref, authority);
  record(approved, ['schema', 'base', 'head', 'decisions'], authority);
  requireThat(approved.schema === 1 && approved.head === head && approved.base === base,
    'No independent approval for this exact base and candidate');
  requireThat(Array.isArray(approved.decisions), 'Missing named decisions');
  const seen = new Map();
  for (const row of approved.decisions) {
    record(row, ['subject', 'sha256', 'evidence'], 'approval');
    requireThat(names.has(row.subject) && names.get(row.subject) === row.sha256,
      'Unknown or changed subject: ' + row.subject);
    requireThat(typeof row.evidence === 'string' &&
      /^https:\/\/github\.com\/phairo-enterprises\/bus\/(?:issues\/93#issuecomment-[1-9]\d+|pull\/[1-9]\d+#(?:issuecomment|pullrequestreview)-[1-9]\d+)$/.test(row.evidence),
      'Missing specific public decision reference for ' + row.subject);
    unique(seen, row.subject, row.evidence);
  }
  const pending = [...names.keys()].filter(name => !seen.has(name));
  requireThat(!pending.length, 'No matching decision for ' + pending.slice(0, 16).join(', '));
  console.log('Independent register', ref, 'matched decisions', seen.size);
}
function main() {
  const {base, head, treeId, approval} = resolveCandidate();
  const files = tree(head);
  const pinned = commit(git('rev-parse', 'HEAD').trim());
  requireThat(files.get(verifier) === tree(pinned).get(verifier), 'Candidate verifier differs from the independently pinned code');
  console.log('Verifier', pinned);
  requireThat(!files.has(authority), 'Approval records must come from outside the candidate');
  const {names, coverage} = sources(canonical(head, declaration), files);
  for (const [name, digest] of names) console.log('Subject', name, digest);
  const missing = inventory(base, head, files, coverage);
  if (!approval) console.log('No independent evidence at', register);
  requireThat(missing === 0, 'Undeclared release sources: ' + missing);
  decisions(approval, head, base, names);
  const end = currentRefs();
  requireThat(end.get(queue) === base && end.get(register) === approval, 'Release or approval reference changed');
  console.log('MAX release review passed for', head, 'tree', treeId, 'base', base, 'register', approval);
}
try { main(); } catch (error) {
  console.error('MAX release held:', JSON.stringify(error.message));
  process.exitCode = 1;
}
