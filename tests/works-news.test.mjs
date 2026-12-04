import test from 'node:test';
import assert from 'node:assert/strict';
import {outsideBulletins,outsideNewsEdition,outsideNewsMix} from '../axiom-gauge/works-news.js';

test('dated franchise news replaces each reader’s subscription once and preserves the edition actually covered',()=>{
  const before=outsideNewsEdition({asOf:'2026-11-29'}), after=outsideNewsEdition({asOf:'2026-11-30'});
  const gears=after.byWork.gears;
  assert.equal(before.byWork.gears.bulletin.subject,'Gears of War: Reloaded');
  assert.equal(gears.bulletin.subject,'Gears of War: E-Day');
  const subscribers=row=>row.decisions.filter(d=>d.subscribed).map(d=>d.readerId);
  assert.deepEqual(subscribers(before.byWork.gears),['sandbox-B0998']);
  assert.deepEqual(subscribers(gears),['sandbox-B0999','sandbox-B1000']);
  assert.equal(gears.points,2);
  assert.deepEqual(after.byWork.halo,before.byWork.halo);
  assert.equal(after.byWork.jojo.bulletin,null);
  assert.deepEqual(after.byWork.jojo.decisions,[]);
  const reread=outsideNewsEdition({asOf:after.asOf,bulletins:[...outsideBulletins,...outsideBulletins].reverse()});
  assert.deepEqual(reread,after);
  const edition=outsideNewsEdition();
  assert.equal(edition.byWork.jojo.bulletin.subject,'JoJo’s Bizarre Adventure · Steel Ball Run');
  assert.equal(edition.byWork.jojo.points,1);
  assert.ok(edition.byWork['disney-illusion-island'].points>0);
  assert.ok(edition.bulletins.some(story=>story.section==='anime'));
  assert.ok(edition.bulletins.some(story=>story.section==='games'));
});

function wire(workId,section,publisherGroup,options={}) {
  return {id:workId,workId,section,publisherGroup,franchise:workId,subject:'Fixture '+workId,
    title:'A new release',topics:['anime-trailer'],source:{title:'Test publication',url:'https://example.org/news'},
    published:'2026-12-04',...options};
}
function fixture(bulletins,options={}) {
  const works=bulletins.map(story=>({id:story.workId,medium:story.section==='anime'?'anime':'game'}));
  return outsideNewsEdition({works,bulletins,...options});
}

test('a publisher flood shares one Disney/Marvel slot while fictional combat and outside anime remain eligible',()=>{
  const first=wire('a','games','Disney'), second=wire('b','games','Marvel Games');
  const anime=wire('c','anime','Independent Animation');
  const independent=wire('d','games','Studio D',{title:'A new battle in a fictional war'});
  const wireNews=wire('e','world-news','General news desk',{title:'Real-world military report'});
  const mix=fixture([wireNews,second,anime,first,independent]);
  assert.deepEqual(mix.bulletins.map(story=>story.id),['a','c','d']);
  assert.equal(mix.byWork.b.bulletin,null);
  assert.equal(mix.byWork.e.bulletin,null);
  assert.deepEqual(fixture([second,first]).bulletins.map(story=>story.id),['a']);
  assert.deepEqual(fixture([second,first],{mix:{...outsideNewsMix,perDisneyMarvel:2}}).bulletins.map(story=>story.id),['a','b']);
  // A licensed Marvel title from an independent publisher still shares the brand slot.
  const licensed=wire('z','games','Publisher Z');
  const works=[{id:'a',medium:'game'},{id:'z',medium:'game',brands:['Marvel']}];
  assert.deepEqual(fixture([first,licensed],{works}).bulletins.map(story=>story.id),['a']);
});

test('when both media can fit, one high-volume publisher cannot use the sole slot that makes this possible',()=>{
  const edition=fixture([wire('a','games','Marvel'),wire('b','games','Xbox'),wire('c','anime','Disney')]);
  assert.deepEqual(edition.bulletins.map(story=>story.id),['b','c']);
});

test('front-page turnover preserves prior subscriptions when other franchises publish',()=>{
  const known=outsideNewsEdition().byWork['mario-kart-8'];
  assert.ok(known.points>0);
  assert.ok(!outsideNewsEdition().bulletins.includes(known.bulletin));
  const article=outsideBulletins.find(story=>story.workId==='mario-kart-8');
  const story={...article,id:'kart-scoreboard',published:'2026-12-04',title:'A results feature',topics:['results']};
  const decline=outsideNewsEdition({bulletins:[...outsideBulletins,story]}).byWork['mario-kart-8'];
  assert.equal(decline.points,0);
  assert.equal(decline.decisions.length,3);
  assert.ok(decline.decisions.every(d=>!d.subscribed));
  assert.throws(()=>outsideNewsEdition({asOf:'2026-02-31'}));
});

test('a later work in the same franchise receives the current points exactly once, and can yield back the feature',()=>{
  const old=wire('forza-motorsport-7','games','Xbox',{franchise:'forza-motorsport',published:'2026-11-30',topics:['time-trial']});
  const next={...old,id:'new-forza-trials',workId:'forza-motorsport',published:'2026-12-02'};
  const back={...old,id:'old-forza-event',published:'2026-12-04'};
  const before=fixture([old,next],{asOf:'2026-12-01'});
  assert.equal(before.byWork[old.workId].points,1);
  const moved=fixture([old,next]);
  assert.equal(moved.byWork[next.workId].points,1);
  assert.deepEqual(moved.byWork[old.workId],{workId:old.workId,bulletin:old,points:0,decisions:[],supersededBy:next.workId});
  assert.deepEqual(moved.bulletins,[next]);
  const restored=fixture([old,next,back]);
  assert.equal(restored.byWork[old.workId].points,1);
  assert.equal(restored.byWork[next.workId].points,0);
  assert.deepEqual(restored.bulletins,[back]);
});
