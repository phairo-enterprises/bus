// All amounts use the caller's declared resource unit. A null viewing cost is
// an unknown measurement. Production callers bind actors, funding and costs
// to verified receipts before passing events into this model.
const version = 1;
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function check(condition, message) {
  if (!condition) throw Error(message);
}

function units(value, label, minimum = 0) {
  check(Number.isSafeInteger(value) && value >= minimum, `${label} must be a safe whole number of at least ${minimum}.`);
  return value;
}

function plus(left, right) {
  return units(left + right, 'Resource total');
}

function field(value, label, limit, multiline = false) {
  check(typeof value === 'string', `${label} is required.`);
  const trimmed = value.trim();
  const invalid = multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/;
  check(trimmed.length && trimmed.length <= limit && !invalid.test(trimmed), `${label} must be 1–${limit} characters.`);
  return trimmed;
}

function rating(value, label) {
  if (value == null) return null;
  check(Number.isInteger(value) && value >= 0 && value <= 4, `${label} must be an integer from 0 to 4, or unknown.`);
  return value;
}

export function normalizeCommunityEvent(raw) {
  check(raw && typeof raw === 'object' && !Array.isArray(raw), 'Supply an Axiom Gauge event.');
  const id = field(raw.id, 'Receipt ID', 192);
  const actor = field(raw.actor, 'Participant ID', 192);
  const {type} = raw;
  const event = {id, actor, type};
  if (type === 'category' || type === 'review') {
    event.subject = field(raw.subject, 'Comparison subject', 120);
    event.title = field(raw.title, 'Title', 120);
    event.description = field(raw.description, type === 'review' ? 'Assessment basis' : 'Category definition', 2000, true);
    if (type === 'review') {
      event.categoryId = field(raw.categoryId, 'Category ID', 192);
      event.timely = rating(raw.timely, 'Timely rating');
      event.timeless = rating(raw.timeless, 'Timeless rating');
      if (raw.source != null) {
        event.source = {outlet:field(raw.source.outlet, 'Source or outlet', 120),
          reference:field(raw.source.reference, 'Original review reference', 512)};
      }
    }
    return event;
  }
  if (type === 'fund') return {...event, amount:units(raw.amount, 'Funding', 1)};
  event.targetId = field(raw.targetId, 'Target ID', 192);
  if (type === 'view') {
    check(own(raw, 'viewCost'), 'Supply a viewing cost or null for unknown.');
    event.viewCost = raw.viewCost === null ? null : units(raw.viewCost, 'Viewing cost');
  } else if (type === 'super' || type === 'allocate') {
    event.amount = units(raw.amount, 'Contribution', 1);
  } else {
    check(type === 'subscribe', 'Unknown Axiom Gauge event.');
  }
  return event;
}

export function createCommunity({budget = 0} = {}) {
  return {version, budget:units(budget, 'Initial budget'), events:[]};
}

export function redirectableAmount(available, declinedCost, redirected) {
  return Math.min(available, Math.max(0, declinedCost - redirected));
}

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function groupKey(entry) {
  return JSON.stringify([entry.type, entry.categoryId ?? null, entry.subject.normalize('NFKC').toLowerCase()]);
}

// Rank definitions within their subject, and reviews of the same subject
// within one definition. The stable ID orders tied entries for display only.
export function rankCommunityEntries(entries) {
  const groups = new Map();
  for (const entry of entries) {
    const key = groupKey(entry);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  const ranked = [];
  for (const key of [...groups.keys()].sort(compareText)) {
    const group = groups.get(key);
    group.sort((a, b) => b.supporters - a.supporters || compareText(a.id, b.id));
    let rank = null;
    for (const [index, entry] of group.entries()) {
      if (!entry.supporters) rank = null;
      else if (index === 0 || entry.supporters !== group[index - 1].supporters) rank = index + 1;
      ranked.push({...entry, rank, selected:rank === 1});
    }
  }
  return ranked;
}

// The comparison publishes cited scores. Opening a review separately provides
// its full assessment and records a view through the usual interaction.
export function reviewEvidenceRow(entry) {
  const {id, type, categoryId, subject, timely, timeless} = entry;
  const row = {id, type, categoryId, subject, timely, timeless};
  if (entry.source) row.source = {outlet:entry.source.outlet, reference:entry.source.reference};
  return row;
}

// This optional descriptive mean is scoped to one subject under one declared
// category. A citation identifies the original review, including on reposts.
// A catalog page is incomplete unless its caller has the entire comparison.
export function reviewEvidenceSummary(reviews, {categoryId, subject, complete = false}) {
  const key = groupKey({type:'review', categoryId, subject});
  const sources = new Map();
  const unreferenced = [];
  for (const review of reviews) {
    if (groupKey(review) !== key) continue;
    if (!review.source?.reference) {
      unreferenced.push(review.id);
      continue;
    }
    const {reference} = review.source;
    if (!sources.has(reference)) sources.set(reference, []);
    sources.get(reference).push(review);
  }
  const inputs = [...sources].map(([reference, records]) => ({reference,
    records:records.map(({id, source, description, timely, timeless}) => ({
      id, outlet:source.outlet, basis:description, timely:timely ?? null, timeless:timeless ?? null}))}));
  function lens(name) {
    let sum = 0, known = 0, conflicts = 0;
    for (const {records} of inputs) {
      const scores = new Set(records.map(record => record[name]).filter(score => score !== null));
      if (scores.size > 1) conflicts++;
      else if (scores.size === 1) {
        sum += scores.values().next().value;
        known++;
      }
    }
    const unknown = inputs.length - known - conflicts;
    const mean = complete === true && known > 0 && !unknown && !conflicts ? sum / known : null;
    return {sum, known, unknown, conflicts, mean};
  }
  return {categoryId, subject, complete:complete === true, sourceCount:inputs.length, unreferenced,
    inputs, timely:lens('timely'), timeless:lens('timeless')};
}

function account(budget) {
  return {budget, available:budget, viewingCostCovered:0, donations:0, redirected:0, declinedCost:0, targets:new Map()};
}

function publicEntry(event) {
  const {actor, ...item} = event;
  return {...item, supporters:0, unsubscribedViews:0, views:0, unknownViewCosts:0,
    viewingCostCovered:0, donations:0, redirected:0, contributions:[]};
}

function contribute(item, receipt, kind, amount) {
  item.contributions.push({kind, receipt, amount});
}

function recordView(item, viewer, event) {
  const prior = viewer.targets.get(item.id);
  if (prior) {
    // A single unknown quote may be resolved once. A refresh or a price
    // change cannot create another allocation or reprice settled viewing.
    if (event.viewCost === null || event.viewCost === prior.viewCost) return false;
    check(prior.viewCost === null, 'A confirmed viewing cost cannot be changed.');
    prior.viewCost = event.viewCost;
    item.unknownViewCosts--;
    viewer.declinedCost = plus(viewer.declinedCost, event.viewCost);
    contribute(item, event.id, 'measured-view-cost', event.viewCost);
    return true;
  }
  viewer.targets.set(item.id, {targetId:item.id, viewCost:event.viewCost, subscribed:false, donations:0, redirected:0});
  item.views++;
  item.unsubscribedViews++;
  if (event.viewCost === null) item.unknownViewCosts++;
  else viewer.declinedCost = plus(viewer.declinedCost, event.viewCost);
  contribute(item, event.id, 'view', 1);
  contribute(item, event.id, 'measured-view-cost', event.viewCost);
  return true;
}

function support(item, viewer, visit, event) {
  if (visit.subscribed) return false;
  check(visit.viewCost !== null, 'The viewing cost still needs a receipt.');
  check(visit.viewCost <= viewer.available, 'The funded balance cannot cover this view.');
  viewer.available -= visit.viewCost;
  viewer.declinedCost -= visit.viewCost;
  viewer.viewingCostCovered = plus(viewer.viewingCostCovered, visit.viewCost);
  item.viewingCostCovered = plus(item.viewingCostCovered, visit.viewCost);
  item.supporters++;
  item.unsubscribedViews--;
  visit.subscribed = true;
  contribute(item, event.id, 'subscriber', 1);
  contribute(item, event.id, 'view-cost-covered', visit.viewCost);
  return true;
}

function processEvent(projection, event) {
  const {entries, actors, receipts, budget, authors} = projection;
  const prior = receipts.get(event.id);
  if (prior) {
    check(JSON.stringify(prior) === JSON.stringify(event), 'This receipt ID already identifies a different event.');
    return false;
  }
  receipts.set(event.id, event);
  if (event.type === 'category' || event.type === 'review') {
    if (event.type === 'review') check(entries.get(event.categoryId)?.type === 'category', 'Choose an existing category.');
    entries.set(event.id, publicEntry(event));
    authors?.set(event.id, event.actor);
    return true;
  }
  if (!actors.has(event.actor)) actors.set(event.actor, account(budget));
  const viewer = actors.get(event.actor);
  if (event.type === 'fund') {
    viewer.budget = plus(viewer.budget, event.amount);
    viewer.available = plus(viewer.available, event.amount);
    return true;
  }
  const item = entries.get(event.targetId);
  check(item, 'Choose an existing category or review.');
  if (authors?.get(item.id) === event.actor) {
    check(event.type === 'view', 'Support comes from other participants.');
    return false;
  }
  if (event.type === 'view') return recordView(item, viewer, event);
  const visit = viewer.targets.get(item.id);
  check(visit, 'View the category or review before contributing.');
  if (event.type === 'subscribe') return support(item, viewer, visit, event);
  if (event.type === 'super') {
    support(item, viewer, visit, event);
    check(event.amount <= viewer.available, 'The donation exceeds the remaining funded balance.');
    visit.donations = plus(visit.donations, event.amount);
    item.donations = plus(item.donations, event.amount);
    viewer.donations = plus(viewer.donations, event.amount);
    contribute(item, event.id, 'donation', event.amount);
  } else {
    check(visit.subscribed, 'Subscribe before directing resources to this entry.');
    check(event.amount <= redirectableAmount(viewer.available, viewer.declinedCost, viewer.redirected), 'The allocation exceeds the remaining redirectable resources.');
    visit.redirected = plus(visit.redirected, event.amount);
    item.redirected = plus(item.redirected, event.amount);
    viewer.redirected = plus(viewer.redirected, event.amount);
    contribute(item, event.id, 'redirected', event.amount);
  }
  viewer.available -= event.amount;
  return true;
}

function project(state) {
  check(state?.version === version && Array.isArray(state.events), 'Unknown community record.');
  const projection = {budget:units(state.budget, 'Initial budget'), receipts:new Map(), entries:new Map(), authors:new Map(), actors:new Map()};
  for (const raw of state.events) processEvent(projection, normalizeCommunityEvent(raw));
  return projection;
}

export function applyCommunityEvent(state, raw) {
  const event = normalizeCommunityEvent(raw);
  if (!processEvent(project(state), event)) return state;
  return {...state, events:[...state.events, event]};
}

export function communitySummary(state, actor) {
  const {entries, actors, budget} = project(state);
  const ranked = rankCommunityEntries([...entries.values()]);
  const viewer = actors.get(actor) ?? account(budget);
  return {categories:ranked.filter(item => item.type === 'category'), reviews:ranked.filter(item => item.type === 'review'),
    viewer:{...viewer, targets:[...viewer.targets.values()], redirectable:redirectableAmount(viewer.available, viewer.declinedCost, viewer.redirected)}};
}

// The shared host supplies maps containing only the addressed receipt, target
// and participant, then commits the same transition in one World transaction.
export {processEvent as processCommunityEvent, publicEntry as createCommunityEntry, account as createCommunityViewer};
