const functionSubject = term => 'museum:function/'+term.id;
export const museumWorkSubject = work => 'museum:'+(work.medium === 'anime' ? 'anime' : 'game')+'/'+work.id;

export function outsideAssessmentTerm(axis) {
  return {id:axis.id, name:axis.name, medium:axis.medium, actions:[], complete:axis.test};
}
const scopeChanged = 'The Gauge connection changed. Refresh to read the current catalog.';
// Keep the same subject equivalence as the Gauge's comparison groups.
const subjectKey = item => item.subject.normalize('NFKC').toLowerCase();
function nextPage(page,offset) {
  if (page.nextOffset == null) return null;
  if (!Number.isSafeInteger(page.nextOffset) || page.nextOffset <= offset) throw Error('The Gauge returned an invalid catalog page.');
  return page.nextOffset;
}

// The Gauge groups competing definitions by subject. Each review identifies its
// particular definition by UUID, even when two definitions have the same name.
export async function readMuseumAssessments({term, game, call, getScope}) {
  if (!call) throw Error('The community Gauge is unavailable in this World session.');
  const origin = getScope?.();
  const categories = new Map(), reviews = new Map();
  let offset = 0, scope;
  async function read(packet) {
    if (origin !== getScope?.()) throw Error(scopeChanged);
    const page = await call(packet);
    if (origin !== getScope?.()) throw Error(scopeChanged);
    if (!['device','shared'].includes(page?.scope)) throw Error(page?.error || 'The Gauge did not return a readable catalog.');
    if (scope && scope !== page.scope) throw Error(scopeChanged);
    scope = page.scope;
    return page;
  }
  do {
    const page = await read({type:'summary', offset});
    if (!Array.isArray(page.categories) || !Array.isArray(page.reviews)) throw Error('The Gauge did not return a readable catalog.');
    for (const item of page.categories) {
      if (item.type === 'category' && subjectKey(item) === functionSubject(term)) categories.set(item.id,item);
    }
    if (game) {
      for (const item of page.reviews) {
        if (item.type === 'review' && subjectKey(item) === museumWorkSubject(game)) reviews.set(item.id,item);
      }
    }
    offset = nextPage(page,offset);
  } while (offset !== null);

  // Catalog entries carry public rank. Scores come from the public evidence
  // listing; full-text inspection of an author's work requires an explicit view.
  const matches = [...reviews.values()].filter(review=>categories.has(review.categoryId));
  const evidence = new Map();
  for (const categoryId of new Set(matches.map(review=>review.categoryId))) {
    const subject = museumWorkSubject(game);
    let limitTotal;
    offset = 0;
    do {
      const page = await read({type:'evidence',categoryId,subject,offset,...(limitTotal == null ? {} : {limitTotal})});
      if (page.categoryId !== categoryId || page.subject !== subject || !Array.isArray(page.reviews)) throw Error('The Gauge returned a different review comparison.');
      limitTotal ??= page.total;
      for (const row of page.reviews) {
        if (row.type === 'review' && row.categoryId === categoryId && subjectKey(row) === subject) evidence.set(row.id,row);
      }
      offset = nextPage(page,offset);
    } while (offset !== null);
  }
  const assessments = matches.map(review=>{
    const detail = evidence.get(review.id);
    if (!detail) throw Error('The requested review is missing from the comparison. Refresh to read the current assessments.');
    return {...review,timely:detail.timely,timeless:detail.timeless};
  });
  return {scope, categories:[...categories.values()], reviews:assessments};
}

export function museumAssessmentPanel({term, game, call, getScope, openEditor, openRecord, compare, back, tex, button, list}) {
  const status = tex('p','');
  status.setAttribute('role','status');
  const results = list();
  const panel = list(tex('p',game ? game.title+' · '+game.edition+' · '+term.name : term.name),
    ...(term.actions.length ? [tex('p',term.actions.join(' → '))] : []), tex('p',term.complete), status, results, button('Back',back));

  async function load() {
    const origin = getScope?.();
    const guarded = action => () => origin === getScope?.() ? action() : load();
    status.textContent = 'Reading community assessments…';
    results.replaceChildren();
    try {
      const data = await readMuseumAssessments({term,game,call,getScope});
      if (origin !== getScope?.()) throw Error(scopeChanged);
      const shared = data.scope === 'shared';
      status.textContent = shared ? 'Shared World Gauge' : 'Device practice Gauge · Shared World assessments are unavailable here.';
      if (!data.categories.length) results.append(tex('p','No community definition for this action in this catalog.'));
      for (const category of data.categories) {
        results.append(tex('h3',category.title),tex('p',category.rank == null ? 'Definition unranked' : 'Definition rank '+category.rank));
        if (!game && compare) results.append(button('Compare '+(term.medium === 'anime' ? 'anime' : 'games')+' in this definition',guarded(()=>compare(category))));
        const rows = data.reviews.filter(review=>review.categoryId===category.id);
        if (game && !rows.length) results.append(tex('p','No assessment of '+game.title+' under this definition.'));
        for (const review of rows) {
          const score = value => value == null ? 'Unknown' : value+' / 4';
          const rank = review.rank == null ? 'Unranked' : 'Community rank '+review.rank;
          results.append(tex('h4',review.title),tex('p',rank+' · Timely '+score(review.timely)+' · Timeless '+score(review.timeless)));
          if (openRecord) results.append(button('Open review in Axiom Gauge',guarded(()=>openRecord(review))));
        }
        if (openRecord) results.append(button('Open definition in Axiom Gauge',guarded(()=>openRecord(category))));
        if (game && openEditor) results.append(button('Submit a review of '+game.title,guarded(()=>openEditor({parent:category,subject:museumWorkSubject(game)}))));
      }
      if (openEditor) results.append(button('Submit a definition for '+term.name,guarded(()=>openEditor({
        parent:null, subject:functionSubject(term), title:term.name, description:[term.actions.join(' → '),term.complete].filter(Boolean).join('. ')
      }))));
    } catch (error) {
      status.textContent = 'Community assessments unavailable. '+(error?.message || 'The Gauge request failed.');
    }
    if (call) results.append(button('Refresh assessments',load));
  }
  void load();
  return panel;
}
