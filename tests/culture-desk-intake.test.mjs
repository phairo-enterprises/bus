import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {discover, editEdition, updateFile} from '../tools/culture-desk.mjs';
import {outsideBulletins, outsideNewsEdition} from '../axiom-gauge/works-news.js';

test('publisher listing discovery returns unique article links for review and surfaces unavailable sources', async () => {
  const xbox = 'https://news.xbox.com/en-us/2025/05/05/gears-of-war-reloaded-release-date/';
  const toei = 'https://www.toei-animation.com/one-piece-elbaph/';
  const articleMarkup = '<a href="' + xbox + '">Campaign</a><a href="' + xbox + '?x=1">Repeated</a>' +
    '<a href="/en-us/tag/xbox/">Tag</a><a href="https://example.org/">Elsewhere</a>' +
    '<a href="' + toei + '">Read more</a><script><a href="/another/">Read more</a></script>';
  const request = async () => new Response(articleMarkup);
  assert.deepEqual((await discover('xbox', request)).articles, [xbox]);
  assert.deepEqual((await discover('toei', request)).articles, [toei]);
  await assert.rejects(discover('xbox', async () => new Response('', {status:503})), /503/);
  await assert.rejects(discover('toei', async () => new Response('<p>Site layout changed</p>')), /No article links/);
});

test('admission and correction update the same sourced work and historical cutoff without allocating duplicate readers', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'outside-edition-'));
  t.after(() => rm(folder, {recursive:true, force:true}));
  const file = join(folder, 'bulletins.mjs');
  await writeFile(file, 'export const outsideIssueDate="2025-04-01"; export const outsideBulletins=[];\n');
  const article = outsideBulletins.find(story => story.id === 'forza-spec-division-rivals');
  const added = await updateFile(file, article, 'admit');
  assert.equal(added.outsideIssueDate, '2025-04-07');
  const data = () => import(pathToFileURL(file).href + '?i=' + Math.random());
  const issue = await data();
  const simulate = (issue, asOf) => outsideNewsEdition({asOf:asOf ?? issue.outsideIssueDate, bulletins:issue.outsideBulletins});
  assert.equal(simulate(issue).byWork[article.workId].points, 1);
  assert.equal(simulate(issue, '2025-04-06').byWork[article.workId].bulletin, null);
  const prior = await readFile(file, 'utf8');
  assert.equal((await updateFile(file, article, 'admit')).changed, false);
  const corrected = {...article, topics:[]};
  await assert.rejects(updateFile(file, corrected, 'admit'), /Use correct/);
  assert.equal(await readFile(file, 'utf8'), prior);
  await updateFile(file, corrected, 'correct');
  assert.equal(simulate(await data()).byWork[article.workId].points, 0);
  await assert.rejects(updateFile(file, {...article, id:'other-story'}, 'admit'), /already admitted/);
  await assert.rejects(updateFile(file, {...article, id:'missing'}, 'correct'), /existing bulletin ID/);
});

test('unreviewed candidates, impossible dates, unsupported topics and mismatched media cannot enter the edition', () => {
  const catalog = {outsideIssueDate:'2026-12-04', outsideBulletins:[]};
  const article = outsideBulletins[0];
  for (const change of [{published:'2026-02-30'}, {published:'2026-12-05'}, {workId:'unknown'}, {section:'anime'},
    {topics:['unsupported']}, {source:{title:'Publisher',url:'http://example.org/post'}}]) {
    assert.throws(() => editEdition(catalog, {...article, ...change}, 'admit', '2026-12-04'));
  }
  assert.throws(() => editEdition(catalog, {articles:[article.source.url]}, 'admit'), /bulletin ID/);
});
