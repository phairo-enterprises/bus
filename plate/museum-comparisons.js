import {reviewEvidenceSummary} from '../axiom-gauge/community.mjs';
import {gamesForFunction} from '../axiom-gauge/game-lexicon.js';
import {outsideWorks} from '../axiom-gauge/works-lexicon.js';
import {museumWorkSubject} from './museum-assessments.js';

const lenses = {timely:'Timely', timeless:'Timeless'};
const changed = 'The Gauge connection changed. Reopen the definition in the current catalog.';
const incomplete = 'The Gauge returned incomplete evidence. Refresh to try again.';
const key = subject => subject.normalize('NFKC').toLowerCase();

export async function readMuseumComparison({term, category, call, getScope}) {
  if (category.type !== 'category' || key(category.subject) !== 'museum:function/'+term.id) {
    throw Error('Choose a definition for this player action.');
  }
  // A new community assessment can contribute evidence for a work the source
  // catalog has not classified under this criterion yet.
  const games = term.medium ? outsideWorks.filter(work=>work.medium===term.medium) : gamesForFunction(term.id);
  if (!games.length) return {scope:null, reports:[]};
  if (!call) throw Error('The Gauge is unavailable in this World session.');
  const origin = getScope?.();
  let scope;
  const reports = [];
  for (const game of games) {
    const subject = museumWorkSubject(game), categoryId = category.id;
    const rows = [], ids = new Set();
    let total, offset = 0;
    do {
      if (origin !== getScope?.()) throw Error(changed);
      const page = await call({type:'evidence', categoryId, subject, offset, ...(total === undefined ? {} : {limitTotal:total})});
      if (origin !== getScope?.()) throw Error(changed);
      if (!['device','shared'].includes(page?.scope)) throw Error(page?.error || incomplete);
      if (scope && page.scope !== scope) throw Error(changed);
      scope = page.scope;
      total ??= page.total;
      if (page.categoryId !== categoryId || page.subject !== subject || !Array.isArray(page.reviews) ||
          !Number.isSafeInteger(total) || total < 0 || page.total !== total) throw Error(incomplete);
      for (const row of page.reviews) {
        if (row?.type !== 'review' || row.categoryId !== categoryId || typeof row.subject !== 'string' ||
            key(row.subject) !== subject || !row.id || ids.has(row.id)) throw Error(incomplete);
        ids.add(row.id);
        rows.push(row);
      }
      if (page.nextOffset === null) {
        if (rows.length !== total) throw Error(incomplete);
        break;
      }
      if (page.nextOffset !== rows.length || page.nextOffset <= offset || page.nextOffset >= total) throw Error(incomplete);
      offset = page.nextOffset;
    } while (true);
    reports.push({game, report:reviewEvidenceSummary(rows,{categoryId, subject, complete:true})});
  }
  return {scope, reports};
}

// Rank only determined means for this lens. Equal means share the same place.
export function orderMuseumComparison(reports, lens) {
  const known = reports.filter(({report})=>report[lens].mean !== null)
    .sort((a,b)=>b.report[lens].mean - a.report[lens].mean);
  let rank;
  const ordered = known.map((row,index)=>{
    const mean = row.report[lens].mean;
    const matchPrevious = index > 0 && known[index-1].report[lens].mean === mean;
    if (!matchPrevious) rank = index + 1;
    return {...row, rank, tied:matchPrevious || known[index+1]?.report[lens].mean === mean};
  });
  return ordered.concat(reports.filter(({report})=>report[lens].mean === null)
    .map(row=>({...row, rank:null, tied:false})));
}

export function museumComparisonsPanel({term, category, call, getScope, back, tex, button, list}) {
  const status = tex('p',''), content = list();
  status.setAttribute('role','status');
  const origin = getScope?.();
  let lens = 'timely', data, revision = 0;
  function draw() {
    content.replaceChildren();
    if (origin !== getScope?.()) { status.textContent = changed; return; }
    const {scope, reports} = data;
    if (!reports.length) { status.textContent = 'No cataloged works for this criterion yet.'; return; }
    status.textContent = scope === 'shared' ? 'Shared World Gauge' : 'Device practice Gauge · evidence on this device only.';
    const label = lenses[lens], other = lens === 'timely' ? 'timeless' : 'timely';
    const table = tex('table','','museum-scores'), head = tex('thead',''), body = tex('tbody','');
    const header = tex('tr','');
    for (const title of [term.medium==='anime'?'Anime':'Game','Place',label+' / 4','Cited sources','Evidence gaps']) {
      const cell = tex('th',title);
      cell.setAttribute('scope','col');
      header.append(cell);
    }
    head.append(header);
    table.append(tex('caption',label+' comparison of '+reports.length+' eligible work'+(reports.length === 1 ? '' : 's')),head,body);
    for (const {game,report,rank,tied} of orderMuseumComparison(reports,lens)) {
      const score = report[lens], row = tex('tr',''), name = tex('th',game.title+' · '+game.edition);
      name.setAttribute('scope','row');
      const gaps = [];
      if (!report.sourceCount) gaps.push('No cited sources');
      if (score.unknown) gaps.push(score.unknown+' missing '+label+' rating');
      if (score.conflicts) gaps.push(score.conflicts+' conflicting');
      if (report.unreferenced.length) gaps.push(report.unreferenced.length+' uncited');
      const mean = score.mean === null ? 'Unknown' : String(Number(score.mean.toFixed(3)));
      const value = tex('td',mean);
      if (score.mean !== null) value.title = score.sum+' total points across '+score.known+' cited sources';
      row.append(name,tex('td',rank === null ? 'Unranked' : (tied ? 'Tied ' : '')+'#'+rank),value,
        tex('td',String(report.sourceCount)),tex('td',gaps.join(' · ') || 'None'));
      body.append(row);
    }
    const scroll=tex('div','','museum-scores-scroll');
    scroll.append(table);
    content.append(scroll,button('Compare by '+lenses[other],()=>{lens = other; draw();}));
  }
  async function load() {
    const current = ++revision;
    content.replaceChildren();
    if (origin !== getScope?.()) { status.textContent = changed; return; }
    status.textContent = 'Reading cited review evidence…';
    try {
      const result = await readMuseumComparison({term,category,call,getScope});
      if (current !== revision) return;
      data = result;
      draw();
    } catch (error) {
      if (current === revision) status.textContent = error?.message || incomplete;
    }
  }
  const panel = list(tex('h3',category.title),tex('p',term.name+' · '+term.complete),
    tex('p','Timely measures current usefulness. Timeless measures lasting value. Each distinct cited reference contributes equally to the selected mean.'),
    status,content,button('Refresh evidence',load),button('Back to definitions',back));
  void load();
  return panel;
}
