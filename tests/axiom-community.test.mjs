import test from 'node:test';
import assert from 'node:assert/strict';
import {applyCommunityEvent, communitySummary, createCommunity, normalizeCommunityEvent, reviewEvidenceSummary} from '../axiom-gauge/community.mjs';

const category = (id, subject = 'Video games') => ({id, type:'category', actor:'author', title:id, subject, description:'Review games against available evidence.'});
const review = (id, categoryId, subject, scores = {}) => ({id, type:'review', actor:'reviewer', categoryId, subject, title:id, description:'Played the version named in the subject.', ...scores});
const view = (id, actor, targetId, viewCost) => ({id, type:'view', actor, targetId, viewCost});
const support = (id, actor, targetId) => ({id, type:'subscribe', actor, targetId});
const extra = (id, type, actor, targetId, amount) => ({id, type, actor, targetId, amount});
const apply = (state, ...events) => events.reduce(applyCommunityEvent, state);

test('a distinct unsubscribed view frees bounded redirection, which can only fund subscribed entries', () => {
  const state = apply(createCommunity({budget:20}), category('audio'), category('accessibility'),
    view('first','reader','audio',12), view('second','reader','accessibility',2),
    support('paid','reader','accessibility'), extra('resources','allocate','reader','accessibility',12));
  const snapshot = communitySummary(state, 'reader');
  assert.equal(snapshot.viewer.available, 6);
  assert.equal(snapshot.viewer.redirectable, 0);
  assert.equal(snapshot.viewer.viewingCostCovered, 2);
  assert.equal(snapshot.viewer.redirected, 12);
  const target = snapshot.categories.find(item => item.id === 'accessibility');
  assert.equal(target.supporters, 1);
  assert.equal(target.donations, 0);
  assert.equal(target.redirected, 12);
  assert.ok(target.contributions.some(c => c.kind === 'redirected' && c.amount === 12 && c.receipt === 'resources'));
  assert.throws(() => apply(state, extra('more','allocate','reader','accessibility',1)), /exceeds/);
  assert.throws(() => apply(state, extra('wrong','allocate','reader','audio',1)), /Subscribe/);
  assert.throws(() => apply(state, support('convert','reader','audio')), /balance/);
  assert.equal(communitySummary(apply(state, view('refresh','reader','audio',12)), 'reader').viewer.redirectable, 0);
  assert.equal(snapshot.categories.find(item => item.id === 'audio').unsubscribedViews, 1);
  assert.deepEqual(communitySummary(state, 'reader'), snapshot);
});

test('pending cost can acquire a confirmed zero, actual zero and missing measurements stay distinct', () => {
  let state = apply(createCommunity(), category('visuals'), view('open','reader','visuals',null));
  assert.equal(communitySummary(state, 'reader').categories[0].unknownViewCosts, 1);
  assert.throws(() => apply(state, support('pay','reader','visuals')), /needs a receipt/);
  state = apply(state, view('cost','reader','visuals',0), support('pay','reader','visuals'));
  const result = communitySummary(state, 'reader');
  assert.equal(result.categories[0].unknownViewCosts, 0);
  assert.equal(result.categories[0].viewingCostCovered, 0);
  assert.equal(result.categories[0].views, 1);
  assert.equal(result.categories[0].supporters, 1);
  assert.equal(result.categories[0].unsubscribedViews, 0);
  assert.equal(result.viewer.targets[0].viewCost, 0);
  assert.throws(() => apply(state, view('reprice','reader','visuals',3)), /cannot be changed/);
});

test('verified funding is per participant and a super subscription atomically covers base and donation once', () => {
  const grant = {id:'deposit', actor:'subscriber', type:'fund', amount:7};
  const start = apply(createCommunity(), category('physics'), view('open','subscriber','physics',2), grant);
  const give = extra('extra','super','subscriber','physics',5);
  assert.throws(() => apply(start, {...give, amount:6}), /donation exceeds/);
  assert.equal(communitySummary(start, 'subscriber').categories[0].supporters, 0);
  const state = apply(start, give);
  assert.equal(apply(state, {...give}), state);
  assert.equal(apply(state, grant), state);
  assert.throws(() => apply(state, {...give, amount:1}), /already identifies/);
  const {viewer, categories:[entry]} = communitySummary(state, 'subscriber');
  assert.deepEqual([viewer.budget, viewer.available, viewer.viewingCostCovered, viewer.donations], [7,0,2,5]);
  assert.equal(entry.supporters, 1);
  assert.equal(entry.donations, 5);
  assert.ok(!JSON.stringify(entry).includes('"actor"'));
  assert.equal(communitySummary(state, 'other viewer').viewer.budget, 0);
  assert.deepEqual(communitySummary(JSON.parse(JSON.stringify(state)), 'subscriber'), communitySummary(state, 'subscriber'));
});

test('co-leaders use distinct subscribers within a subject while donations, scores and authorship stay separate', () => {
  let state = apply(createCommunity({budget:40}), category('base'), category('alternate','video GAMES'), category('film','Films'),
    review('critical','base','Hollow Soul v1',{timely:0,timeless:4}), review('positive','base','Hollow Soul v1',{timely:4}), review('another','base','Game B'));
  for (const [actor, target] of [['u','base'],['v','alternate'],['v','critical'],['u','positive']]) {
    state = apply(state, view('view-'+actor+target,actor,target,1), support('cover-'+actor+target,actor,target));
  }
  state = apply(state, extra('donate','super','u','positive',35));
  let {categories, reviews} = communitySummary(state, 'observer');
  assert.deepEqual(categories.filter(c => c.selected).map(c => c.id).sort(), ['alternate','base']);
  assert.equal(categories.find(c => c.id === 'film').rank, null);
  assert.deepEqual(reviews.filter(r => r.selected).map(r => r.id), ['critical','positive']);
  assert.equal(reviews.find(r => r.id === 'critical').timely, 0);
  assert.equal(reviews.find(r => r.id === 'positive').timeless, null);
  const next = apply(state, view('third','w','critical',1), support('third-support','w','critical'));
  reviews = communitySummary(next, 'observer').reviews;
  assert.equal(reviews.find(r => r.id === 'critical').rank, 1);
  assert.equal(reviews.find(r => r.id === 'positive').rank, 2);
  assert.equal(reviews.find(r => r.id === 'positive').donations, 35);
});

test('invalid subjects, dimensions and amounts cannot enter a reproduced score', () => {
  const state = apply(createCommunity(), category('movement'));
  assert.throws(() => apply(state, review('bogus','missing','Game')), /existing category/);
  assert.throws(() => apply(state, review('bogus','movement','Game',{timely:5})), /0 to 4/);
  assert.throws(() => apply(state, category('bogus','\t')), /Comparison subject/);
  assert.throws(() => normalizeCommunityEvent(view('n','reader','movement',undefined)), /whole number/);
  assert.throws(() => apply(state, {...category('movement'), title:'different'}), /different event/);
  assert.throws(() => apply(state, {id:'g',actor:'reader',type:'fund',amount:Number.MAX_SAFE_INTEGER+1}), /whole number/);
});

test('inspecting an authored entry creates no audience vote, redistribution capacity or self-donation', () => {
  const state = apply(createCommunity({budget:10}), category('course'));
  assert.equal(apply(state, view('inspect','author','course',10)), state);
  assert.throws(() => apply(state, extra('self','super','author','course',1)), /other participants/);
  assert.throws(() => apply(state, support('self-support','author','course')), /other participants/);
  assert.equal(communitySummary(state, 'author').viewer.redirectable, 0);
  assert.equal(communitySummary(state, 'author').categories[0].views, 0);
});

test('descriptive source means keep source lineage, unknowns, conflicts and partial pages visible', () => {
  const cited = (id,reference,timely,timeless) => ({...review(id,'games','Game A',{timely,timeless}),source:{outlet:id,reference}});
  const state = apply(createCommunity(), category('games'), cited('source-a','original-A',4,null),
    cited('syndicated-a','original-A',4,null), cited('source-b','original-B',0,1),
    review('uncited','games','Game A',{timely:4,timeless:4}), review('other','games','Game B',{timely:0,timeless:0}));
  const {reviews} = communitySummary(state, 'reader');
  const group = {categoryId:'games',subject:'Game A'};
  const full = reviewEvidenceSummary(reviews,{...group,complete:true});
  assert.equal(full.sourceCount, 2);
  assert.deepEqual(full.unreferenced,['uncited']);
  assert.equal(full.timely.mean, 2);
  assert.equal(full.timeless.unknown, 1);
  assert.equal(full.timeless.mean, null);
  assert.equal(full.inputs.find(input => input.reference === 'original-A').records.length, 2);
  assert.equal(reviewEvidenceSummary(reviews,group).timely.mean, null);
  const conflicted = [...reviews,cited('misattributed','original-A',1,3)];
  const result = reviewEvidenceSummary(conflicted,{...group,complete:true});
  assert.equal(result.timely.conflicts, 1);
  assert.equal(result.timely.mean, null);
  assert.equal(result.timeless.mean, 2);
});
