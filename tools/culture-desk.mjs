// discover [xbox|toei] lists candidate publisher articles for editorial review.
// Read the original article. Supply one JSON bulletin in the shape exported by
// axiom-gauge/outside-bulletins.js, with its actual subject, date, and supported
// topics. An empty topics array records an item without a tracked reader interest.
// node tools/culture-desk.mjs admit reviewed.json   (new item or exact replay)
// node tools/culture-desk.mjs correct reviewed.json (replace an existing ID)
// Run node tools/build-map-stream.mjs and release the edited data through the
// ordinary browser and shared-module release. Discovery never edits a release.
import {open, readFile, rename, rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {outsideWorks} from '../axiom-gauge/works-lexicon.js';
import {outsideReaderTopics} from '../axiom-gauge/works-news.js';

const catalog = new Map(outsideWorks.map(work => [work.id, work]));
const bulletinsFile = fileURLToPath(new URL('../axiom-gauge/outside-bulletins.js', import.meta.url));
const listings = {
  xbox: 'https://news.xbox.com/en-us/recent-news/',
  toei: 'https://www.toei-animation.com/news/'
};
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const lexical = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export function articleLinks(publisher, html) {
  const listing = new URL(listings[publisher]);
  const body = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  const links = new Set();
  for (const match of body.matchAll(/<a\b[^>]*?\s+href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a\s*>/gi)) {
    let url;
    try { url = new URL(match[2].replace(/&amp;/gi, '&'), listing); } catch { continue; }
    if (url.origin !== listing.origin || url.username || url.password) continue;
    if (publisher === 'xbox' && !/^\/en-us\/\d{4}\/\d{2}\/\d{2}\/[^/]+\/?$/i.test(url.pathname)) continue;
    if (publisher === 'toei' && (!/^\/[\w-]+\/?$/.test(url.pathname) ||
        !/\bread\s+more\b/i.test(match[3].replace(/<[^>]*>/g, ' ')))) continue;
    url.hash = ''; url.search = '';
    links.add(url.href);
  }
  return [...links];
}

export async function discover(publisher, request = fetch) {
  if (!Object.hasOwn(listings, publisher)) throw Error('Unknown publisher listing: ' + publisher);
  const response = await request(listings[publisher], {signal:AbortSignal.timeout(15000),
    headers:{Accept:'text/html'}}).catch(error => {
      throw Error('Could not read ' + listings[publisher] + ': ' + error.message);
    });
  if (!response.ok) throw Error(publisher + ' listing returned HTTP ' + response.status);
  const articles = articleLinks(publisher, await response.text());
  if (!articles.length) throw Error('No article links found on ' + listings[publisher] + '. Inspect the listing before admission.');
  return {publisher, listing:listings[publisher], articles};
}

function field(value, label, limit) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit ||
      /[\u0000-\u001f\u007f]/.test(value)) throw Error('Invalid ' + label);
  return value.trim();
}

function validate(raw, today) {
  if (!raw || typeof raw !== 'object') throw Error('A reviewed bulletin object is required.');
  const id = field(raw.id, 'bulletin ID', 96);
  const franchise = field(raw.franchise, 'franchise', 96);
  if (!slug.test(id) || !slug.test(franchise)) throw Error('Use a lowercase hyphenated ID and franchise.');
  const work = catalog.get(raw.workId);
  if (!work || raw.section !== ({game:'games', anime:'anime'})[work.medium]) throw Error('Unknown work or mismatched section.');
  const published = raw.published;
  if (typeof published !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(published) ||
      !Number.isFinite(Date.parse(published)) || new Date(published).toISOString().slice(0,10) !== published ||
      published > today) throw Error('Supply the actual publication date of an available article.');
  if (!Array.isArray(raw.topics) || raw.topics.some(topic => !outsideReaderTopics.includes(topic)))
    throw Error('Choose supported reader topics (' + outsideReaderTopics.join(', ') + ') or [].');
  const source = new URL(field(raw.source?.url, 'publisher article URL', 2048));
  if (source.protocol !== 'https:' || source.username || source.password || source.pathname === '/')
    throw Error('Supply an HTTPS publisher article URL.');
  return {id, workId:work.id, subject:field(raw.subject, 'edition or series subject', 200), published,
    title:field(raw.title, 'supported headline', 320), topics:[...new Set(raw.topics)].sort(),
    publisherGroup:field(raw.publisherGroup, 'publisher group', 100), franchise, section:raw.section,
    source:{title:field(raw.source.title, 'source name', 160), url:source.href}};
}

export function editEdition({outsideIssueDate, outsideBulletins}, raw, action, today = new Date().toISOString().slice(0,10)) {
  if (!['admit','correct'].includes(action)) throw Error('Choose admit or correct.');
  const story = validate(raw, today);
  const prior = outsideBulletins.find(row => row.id === story.id);
  if (!prior && action === 'correct') throw Error('Correction requires an existing bulletin ID.');
  if (outsideBulletins.some(row => row.id !== story.id && row.workId === story.workId &&
      row.source.url.split('#')[0] === story.source.url.split('#')[0])) throw Error('Article already admitted for this work.');
  if (prior && JSON.stringify(validate(prior, today)) === JSON.stringify(story))
    return {outsideIssueDate, outsideBulletins, changed:false};
  if (prior && action !== 'correct') throw Error('Existing bulletin changed. Use correct with its original ID.');
  const stories = outsideBulletins.filter(row => row.id !== story.id).concat(story);
  stories.sort((a,b) => lexical(a.published,b.published) || lexical(a.id,b.id));
  return {outsideIssueDate:story.published > outsideIssueDate ? story.published : outsideIssueDate,
    outsideBulletins:stories, changed:true};
}

export async function updateFile(file, reviewed, action) {
  // Serialize editors and leave the last complete edition intact if the process is interrupted.
  const temp = file + '.editing';
  const handle = await open(temp, 'wx');
  let published = false;
  try {
    const edition = await import(pathToFileURL(file).href + '?read=' + randomUUID());
    const next = editEdition(edition, reviewed, action);
    if (!next.changed) return next;
    const source = '// Reviewed publisher bulletins. Update with node tools/culture-desk.mjs admit or correct.\n' +
      'export const outsideIssueDate = ' + JSON.stringify(next.outsideIssueDate) + ';\n' +
      'export const outsideBulletins = ' + JSON.stringify(next.outsideBulletins, null, 2) + ';\n';
    await handle.writeFile(source, 'utf8');
    await handle.close();
    await rename(temp, file);
    published = true;
    return next;
  } finally {
    await handle.close();
    if (!published) await rm(temp, {force:true});
  }
}

async function main([action, argument]) {
  if (action === 'discover') {
    const sources = argument ? [argument] : Object.keys(listings);
    const results = await Promise.allSettled(sources.map(id => discover(id)));
    for (const outcome of results) {
      if (outcome.status === 'fulfilled') console.log(JSON.stringify(outcome.value, null, 2));
      else { console.error(outcome.reason.message); process.exitCode = 1; }
    }
  } else if (['admit','correct'].includes(action) && argument) {
    const result = await updateFile(bulletinsFile, JSON.parse(await readFile(argument, 'utf8')), action);
    console.log((result.changed ? 'Updated' : 'Unchanged') + ' edition ' + result.outsideIssueDate);
  } else throw Error('Usage: node tools/culture-desk.mjs discover [xbox|toei] | admit reviewed.json | correct reviewed.json');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
