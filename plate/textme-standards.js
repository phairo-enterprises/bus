import '../axiom-gauge/model.js';

const schema = 'textme.standards.v1';
const encoder = new TextEncoder();
const stores = new WeakMap();
const limit = 4 * 1024 * 1024;
const empty = () => ({schema, candidates:[], ballots:[]});
const candidateKey = c => JSON.stringify([c.kind, c.id, c.version]);
const ballotKey = b => JSON.stringify([candidateKey(b.candidate), b.voter]);
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,'0')).join('');
const bytes = s => Uint8Array.from(s.match(/../g), h => parseInt(h,16));
const signing = {name:'ECDSA', hash:'SHA-256'};
const curve = {name:'ECDSA', namedCurve:'P-256'};

function field(value, label, max) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max || /[\x00-\x1f\x7f]/.test(value))
    throw Error('Enter a valid '+label+'.');
  return value.trim();
}
export function textmeCandidate(raw) {
  if (!['software','protocol'].includes(raw?.kind)) throw Error('Choose software or protocol.');
  return {kind:raw.kind,id:field(raw.id,'standard identifier',128),version:field(raw.version,'version',80),
    name:field(raw.name,'standard name',100),proof:field(raw.proof,'Encyclopedia of Proofs reference',512)};
}
// A participant can assess the nominated version under a current or future
// objective without supplying a lifecycle plan or a forecast of transition costs.
const phases = [['timely','Current'],['timeless','Future']];
export {phases as textmePhases};
const gaugeModel = globalThis.AxiomGauge;
export function textmeParticipantLens(candidate, phase, report) {
  if (!phases.some(([key])=>key===phase)) throw Error('Choose a current or future assessment.');
  const objective=field(report.objective,'phase objective',512);
  const assumptions=report.assumptions ? field(report.assumptions,'phase assumptions',512) : 'No assumptions declared.';
  if (!Array.isArray(report.criteria) || report.criteria.length!==4) throw Error('Four Gauge criteria are required.');
  const criteria=report.criteria.map(c=>{
    const unknown=c.state==='unknown', scored=c.state==='scored';
    const rationale=unknown && !c.rationale ? 'No finding recorded.' : field(c.rationale,'criterion rationale',1024);
    if (!Array.isArray(c.evidence) || c.evidence.length>16) throw Error('Use up to sixteen evidence references per criterion.');
    const evidence=c.evidence.map(e=>field(e,'criterion evidence reference',512));
    return {id:c.id,state:c.state,value:scored ? c.value : null,rationale,evidence};
  });
  const lens={phase:phase==='timely'?'Current':'Future',subjectMode:'existing-artifact',assessedVersion:candidate.version,
    objective,assumptions,basis:'Participant findings and evidence references for the nominated version.',
    proposedChanges:'The participant assessed the nominated version as submitted.',criteria};
  gaugeModel.lens(lens);
  return lens;
}
function checkedBallot(raw) {
  const candidate = textmeCandidate(raw.candidate);
  if (!/^04[0-9a-f]{128}$/.test(raw.voter) || !Number.isSafeInteger(raw.revision) || raw.revision < 1 ||
      typeof raw.support !== 'boolean' || !['unreported','success','failure'].includes(raw.trial))
    throw Error('Invalid TextMe ballot.');
  const evidence = raw.trial === 'unreported' ? '' : field(raw.evidence,'reference for the usability trial',512);
  let gauge = null;
  if (raw.gauge != null) {
    gauge = raw.gauge;
    if (![candidate.id,candidate.name].includes(gauge.program) || gauge.timely?.assessedVersion !== candidate.version)
      throw Error('The Axiom Gauge assessment must name this standard and its current version.');
    globalThis.AxiomGauge.evaluate(gauge);
  }
  const ballot={candidate,voter:raw.voter,revision:raw.revision,support:raw.support,trial:raw.trial,evidence,gauge};
  if (raw.participantGauge != null) {
    const reports={};
    for (const [phase] of phases) {
      if (raw.participantGauge[phase]) reports[phase]=textmeParticipantLens(candidate,phase,raw.participantGauge[phase]);
    }
    if (!Object.keys(reports).length) throw Error('Select at least one Axiom Gauge phase.');
    ballot.participantGauge=reports;
  }
  return ballot;
}
function signingBytes(b) {
  return encoder.encode(JSON.stringify([schema,checkedBallot(b)]));
}
async function verifyBallot(raw) {
  const b = checkedBallot(raw);
  if (typeof raw.signature !== 'string' || !/^[0-9a-f]{128}$/.test(raw.signature)) throw Error('Invalid ballot signature.');
  const key = await crypto.subtle.importKey('raw',bytes(b.voter),curve,false,['verify']);
  if (!await crypto.subtle.verify(signing,key,bytes(raw.signature),signingBytes(b)))
    throw Error('A ballot signature does not match its contents.');
  return {...b,signature:raw.signature};
}
export async function signTextmeBallot(keys, record) {
  const voter = hex(await crypto.subtle.exportKey('raw',keys.publicKey));
  const b = checkedBallot({...record,voter});
  return {...b,signature:hex(await crypto.subtle.sign(signing,keys.privateKey,signingBytes(b)))};
}

class BallotConflict extends Error {}
function merge(current, incoming) {
  const candidates = new Map(current.candidates.map(c => [candidateKey(c),c]));
  const ballots = new Map(current.ballots.map(b => [ballotKey(b),b]));
  for (const c of incoming.candidates) {
    const key = candidateKey(c);
    if (candidates.has(key) && !equal(candidates.get(key),c)) throw Error('Conflicting nomination for '+c.name+' '+c.version+'.');
    candidates.set(key,c);
  }
  for (const b of incoming.ballots) {
    if (!equal(candidates.get(candidateKey(b.candidate)),b.candidate)) throw Error('The ballot has no matching nomination.');
    const key = ballotKey(b), old = ballots.get(key);
    if (old?.revision === b.revision && !equal(checkedBallot(old),checkedBallot(b)))
      throw new BallotConflict('Two different ballots use the same key and revision.');
    if (!old || old.revision < b.revision) ballots.set(key,b);
  }
  return {schema,candidates:[...candidates.values()],ballots:[...ballots.values()]};
}
export async function readTextmeRegister(source) {
  if (typeof source !== 'string' || encoder.encode(source).length > limit) throw Error('Register exceeds the 4 MB import limit.');
  const match = source.match(/(?:^|\n)```textme-standards\r?\n([\s\S]+?)\r?\n```\s*$/);
  if (!match) throw Error('Select a TextMe standards register (.txt).');
  const raw = JSON.parse(match[1]);
  if (raw?.schema !== schema || !Array.isArray(raw.candidates) || !Array.isArray(raw.ballots))
    throw Error('Unrecognized standards register.');
  const incoming = {candidates:raw.candidates.map(textmeCandidate),ballots:[]};
  for (const ballot of raw.ballots) incoming.ballots.push(await verifyBallot(ballot));
  return merge(empty(),incoming);
}
export function textmeStandings(register, metric, count, kind='all') {
  if (!['popularity','usability'].includes(metric) || !Number.isSafeInteger(count) || count < 1)
    throw Error('Enter a positive shortlist size and select a comparison.');
  const summaries = new Map(register.candidates.map(candidate => [candidateKey(candidate),{candidate,support:0,success:0,trials:0}]));
  for (const b of register.ballots) {
    const row = summaries.get(candidateKey(b.candidate));
    if (b.support) row.support++;
    if (b.trial !== 'unreported') {row.trials++; if (b.trial === 'success') row.success++;}
  }
  const rows = [...summaries.values()].filter(r => kind === 'all' || r.candidate.kind === kind);
  const compare = metric === 'popularity' ? (a,b) => b.support-a.support :
    (a,b) => b.success*a.trials-a.success*b.trials;
  const ranked = rows.filter(r => metric === 'popularity' ? r.support > 0 : r.trials > 0);
  ranked.sort((a,b) => compare(a,b) || candidateKey(a.candidate).localeCompare(candidateKey(b.candidate)));
  const cutoff = ranked[count-1];
  return cutoff ? ranked.filter(r => compare(r,cutoff)<=0) : ranked;
}
export function writeTextmeRegister(register) {
  const lines = ['# TextMe standards register','',
    'Each ballot key contributes at most one current report per software or protocol version.',''];
  for (const c of register.candidates) lines.push('## '+c.name+' · '+c.version,
    '- '+c.kind+' · '+c.id,'- Encyclopedia of Proofs reference: '+c.proof,'');
  lines.push('## Participant records','');
  for (const b of register.ballots) lines.push('- '+b.candidate.name+' '+b.candidate.version+' · key '+b.voter.slice(2,14)+
    ' · '+(b.support?'endorsed':'no endorsement')+' · usability '+b.trial+(b.evidence?' · '+b.evidence:'')+
    (b.gauge?' · Axiom Gauge '+b.gauge.taskId.replace(/\s+/g,' '):'')+
    (b.participantGauge?' · participant Gauge '+Object.keys(b.participantGauge).map(k=>k==='timely'?'current':'future').join(' + '):''));
  return [...lines,'','```textme-standards',JSON.stringify(register),'```',''].join('\n');
}

function openRegister(browser) {
  if (!stores.has(browser)) {
    const promise = new Promise((resolve,reject) => {
      if (!browser.indexedDB) throw Error('Device storage is unavailable.');
      const request = browser.indexedDB.open('textme-standards',1);
      request.onupgradeneeded = () => request.result.createObjectStore('register');
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); stores.delete(browser); };
        resolve(db);
      };
      request.onerror = () => reject(Error('The standards register could not be opened.'));
    });
    stores.set(browser,promise);
    promise.catch(() => stores.delete(browser));
  }
  return stores.get(browser);
}
async function inRegister(browser,key,update) {
  const db = await openRegister(browser);
  return new Promise((resolve,reject) => {
    const tx = db.transaction('register',update?'readwrite':'readonly');
    const store = tx.objectStore('register'), request = store.get(key);
    let result;
    tx.onabort = () => reject(tx.error || Error('The register change could not be saved.'));
    tx.oncomplete = () => resolve(result);
    request.onsuccess = () => {
      try {
        result = request.result ?? (key === 'contents' ? empty() : null);
        if (update) { result = update(result); store.put(result,key); }
      } catch (error) {tx.abort(); reject(error);}
    };
  });
}
export async function listTextmeStandards(browser=window) {
  return (await inRegister(browser,'contents')).candidates;
}
async function saveRecords(browser,delta,expectedRevision) {
  const result = await inRegister(browser,'contents',old => {
    // Signing can overlap another tab's import or edit. Compare inside the
    // same read/write transaction as the replacement, only for local edits.
    if (expectedRevision !== undefined) {
      const key = ballotKey(delta.ballots[0]);
      const stored = old.ballots.find(b=>ballotKey(b)===key);
      if ((stored?.revision ?? 0) !== expectedRevision)
        throw new BallotConflict('Ballot changed. Reopen the candidate to review the latest revision.');
    }
    const next = merge(old,delta);
    if (encoder.encode(writeTextmeRegister(next)).length > limit) throw Error('The register would exceed the 4 MB exchange limit.');
    return next;
  });
  browser.dispatchEvent(new Event('textme-standards-change'));
  return result;
}
async function identity(browser) {
  const existing = await inRegister(browser,'identity');
  if (existing) return existing;
  const fresh = await crypto.subtle.generateKey(curve,false,['sign','verify']);
  return inRegister(browser,'identity',old => old ?? fresh);
}

// Expose only public records. Reading a candidate never creates a signing key.
export function textmeStandards(browser=window) {
  const read = () => inRegister(browser,'contents');
  return {
    read,
    async nominate(fields) {
      const candidate = textmeCandidate(fields);
      await saveRecords(browser,{candidates:[candidate],ballots:[]});
      return candidate;
    },
    async review(candidate) {
      const pair = await inRegister(browser,'identity');
      const voter = pair && hex(await crypto.subtle.exportKey('raw',pair.publicKey));
      const key = candidateKey(candidate);
      const ballots = (await read()).ballots.filter(b=>candidateKey(b.candidate)===key);
      return {ballots,local:ballots.find(b=>b.voter===voter)};
    },
    async saveBallot(candidate,revision,fields) {
      if (!Number.isSafeInteger(revision) || revision < 0) throw Error('Invalid ballot revision.');
      // Freeze the choice at Sign, before the first asynchronous key lookup.
      const record = structuredClone({...fields,candidate,revision:revision+1});
      const pair = await identity(browser);
      const ballot = await signTextmeBallot(pair,record);
      await saveRecords(browser,{candidates:[],ballots:[ballot]},revision);
      return ballot;
    },
    async importRegister(file) {
      if (!/\.txt$/i.test(file.name) || file.size>limit) throw Error('Select a register .txt file of at most 4 MB.');
      return saveRecords(browser,await readTextmeRegister(await file.text()));
    },
    async exportRegister() {return writeTextmeRegister(await read());}
  };
}

export function downloadTextmeRegister(browser,text) {
  const url=browser.URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  const link=browser.document.createElement('a');
  try {link.href=url;link.download='textme-standards.txt';link.click();}
  finally {browser.setTimeout(()=>browser.URL.revokeObjectURL(url),1000);}
}

export function textmeStandardsPanel(browser=window) {
  const operations=textmeStandards(browser);
  const doc = browser.document;
  function el(tag, text='') {const n=doc.createElement(tag); n.textContent=text; return n;}
  function input(type='text') {const n=el('input'); n.type=type;return n;}
  function select(items) {
    const n=el('select');
    for(const [value,label] of items){const o=el('option',label);o.value=value;n.append(o);}
    return n;
  }
  function label(parent,title,control){const n=el('label',title);n.className='textme-field';control.setAttribute('aria-label',title);n.append(control);parent.append(n);return control;}
  function disclosure(title){const n=el('details');n.append(el('summary',title));return n;}
  function action(parent,title,fn){
    const b=el('button',title);b.type='button';b.className='panel-option';parent.append(b);
    b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  }
  const panel=el('section'),status=el('p'),list=el('ol'),reports=el('div');
  panel.className='transaction-panel';status.setAttribute('role','status');
  panel.append(el('h3','Standards competition'),el('p','Compare endorsements and usability trials in the registers collected on this device. A ballot key identifies a signing device or browser profile.'),status);
  const filter=label(panel,'Candidates',select([['all','Software and protocols'],['software','Software'],['protocol','Protocols']]));
  const metric=label(panel,'Shortlist by',select([['popularity','Endorsements'],['usability','Successful usability trials / reported trials']]));
  const count=label(panel,'Shortlist size (cutoff ties included)',input('number'));
  count.min='1';count.step='1';count.value='3';
  panel.append(list);
  const add=disclosure('Nominate software or a protocol');panel.append(add);
  const kind=label(add,'Candidate type',select([['software','Software'],['protocol','Protocol']]));
  const name=label(add,'Name',input()),id=label(add,'Standard identifier',input()),version=label(add,'Version',input());
  const proof=label(add,'Encyclopedia of Proofs reference',input());
  for(const [control,max] of [[name,100],[id,128],[version,80],[proof,512]])control.maxLength=max;
  let register=empty(),ready=false,sequence=0;
  action(add,'Save nomination',async()=>{
    await operations.nominate({kind:kind.value,name:name.value,id:id.value,version:version.value,proof:proof.value});
    add.open=false;
    for(const n of [name,id,version,proof])n.value='';
    await refresh();status.textContent='Nomination saved.';
  });
  panel.append(el('h4','Candidates and evidence'),reports);
  function participantForm(container,candidate){
    const box=disclosure('Axiom Gauge · record a participant assessment');
    container.append(box);
    const sections=[];
    for(const [phase,title] of phases){
      const enabled=label(box,'Assess the '+title.toLowerCase()+' phase',input('checkbox'));
      const section=el('section');section.hidden=true;box.append(section);
      enabled.onchange=()=>{section.hidden=!enabled.checked;};
      const objective=label(section,title+' objective or use situation',input());
      const assumptions=label(section,'Assumptions (optional)',input());
      objective.maxLength=assumptions.maxLength=512;
      const entries=gaugeModel.criteria.map(id=>{
        const row=el('div');section.append(row);
        const state=label(row,gaugeModel.policy.dimensions[id],select([['unknown','Unknown'],['na','Not applicable'],
          ...[0,1,2,3,4].map(value=>[String(value),value+' · '+gaugeModel.policy.anchors[value]])]));
        const why=label(row,'Reason',input()),refs=label(row,'Evidence references (one per line)',el('textarea'));
        why.maxLength=1024;refs.maxLength=8192;
        function reveal(){
          why.parentElement.style.display=state.value==='unknown'?'none':'';
          refs.parentElement.style.display=['unknown','na'].includes(state.value)?'none':'';
        }
        state.onchange=reveal;reveal();
        return {read(){
          const scored=!['unknown','na'].includes(state.value);
          return {id,state:scored?'scored':state.value,value:scored?Number(state.value):null,
            rationale:state.value==='unknown'?'':why.value,evidence:scored?refs.value.split(/\n/).map(v=>v.trim()).filter(Boolean):[]};
        },load(c){
          state.value=c.state==='scored'?String(c.value):c.state;
          why.value=c.rationale;refs.value=c.evidence.join('\n');reveal();
        }};
      });
      sections.push({phase,read(){
        return enabled.checked ? textmeParticipantLens(candidate,phase,{objective:objective.value,assumptions:assumptions.value,
          criteria:entries.map(e=>e.read())}) : null;
      },load(lens){
        enabled.checked=!!lens;section.hidden=!lens;
        if (!lens)return;
        objective.value=lens.objective;assumptions.value=lens.assumptions;
        gaugeModel.criteria.forEach((id,i)=>entries[i].load(lens.criteria.find(c=>c.id===id)));
      }});
    }
    return {read(){
      const reports={};
      for(const item of sections){const lens=item.read();if(lens)reports[item.phase]=lens;}
      return Object.keys(reports).length ? reports : null;
    },load(data){for(const item of sections)item.load(data?.[item.phase]);}};
  }
  function showLens(parent,title,lens){
    const score=gaugeModel.lens(lens);
    const report=disclosure(title+' · '+(score.mean==null?score.state:score.mean+' / 4'));
    report.append(el('p',lens.objective+' · '+lens.assessedVersion),el('p','Assumptions: '+lens.assumptions));
    for(const c of lens.criteria) {
      const description=c.state==='scored'?c.value+' / 4':c.state==='na'?'not applicable':'unknown';
      report.append(el('p',gaugeModel.policy.dimensions[c.id]+' · '+description+' · '+c.rationale+
        (c.evidence.length?' · '+c.evidence.join(' · '):'')));
    }
    parent.append(report);
  }
  function paint() {
    list.replaceChildren();reports.replaceChildren();
    if (!ready) return;
    let ranked;
    try {ranked=textmeStandings(register,metric.value,count.valueAsNumber,filter.value);}
    catch(e){list.append(el('li',e.message));ranked=null;}
    if (ranked && !ranked.length) list.append(el('li','No observations for this comparison yet.'));
    for(const r of ranked??[]) list.append(el('li',r.candidate.name+' '+r.candidate.version+' · '+
      r.support+' endorsement(s) · '+r.success+'/'+r.trials+' successful trials'));
    for(const c of register.candidates.filter(c=>filter.value==='all'||c.kind===filter.value)){
      const detail=disclosure(c.name+' '+c.version+' · '+c.kind);
      detail.append(el('p','Standard '+c.id+' · Encyclopedia of Proofs reference: '+c.proof));
      reports.append(detail);
      detail.addEventListener('toggle',function populate(){
        if (!detail.open) return;
        detail.removeEventListener('toggle',populate);
        const rows=register.ballots.filter(b=>candidateKey(c)===candidateKey(b.candidate));
        for(const b of rows){
          const line='Key '+b.voter.slice(2,14)+' · '+(b.support?'endorsed':'no endorsement')+' · trial '+b.trial;
          detail.append(el('p',line+(b.evidence?' · '+b.evidence:'')));
          for (const [phase,title] of phases) {
            if (b.participantGauge?.[phase]) showLens(detail,'Participant Gauge · '+title,b.participantGauge[phase]);
          }
          if (b.gauge){
            const score=globalThis.AxiomGauge.assess(b.gauge);
            const report=disclosure('Axiom Gauge · '+b.gauge.analyst+' · '+b.gauge.taskId);
            for(const [phase,lens] of [['Current',score.timely],['Future',score.timeless]])
              report.append(el('p',phase+' · '+(lens.mean==null?lens.state:lens.mean+' / 4')));
            report.append(el('pre',JSON.stringify(b.gauge,null,2)));detail.append(report);
          }
        }
        const form=disclosure('Record or revise a ballot');detail.append(form);
        const support=label(form,'Endorsed',input('checkbox'));
        const trial=label(form,'Usability trial',select([['unreported','No report'],['success','Succeeded'],['failure','Failed']]));
        const ref=label(form,'Trial evidence reference',input());
        ref.maxLength=512;
        const participant=participantForm(form,c);
        const advanced=disclosure('Attach a complete Axiom Gauge lifecycle assessment');form.append(advanced);
        const gauge=label(advanced,'Assessment input (JSON)',el('textarea'));
        let shownRevision=0;
        // Load the last submitted values before permitting a replacement.
        let loaded=false;
        form.addEventListener('toggle',async()=>{
          if (!form.open || loaded) return;
          try {
            const {local:prior}=await operations.review(c);
            if (prior){
              support.checked=prior.support;trial.value=prior.trial;ref.value=prior.evidence;
              gauge.value=prior.gauge?JSON.stringify(prior.gauge):'';participant.load(prior.participantGauge);shownRevision=prior.revision;
            }
            loaded=true;
          }catch(e){status.textContent=e.message;}
        });
        action(form,'Save signed ballot',async()=>{
          if (!loaded) throw Error('The previous ballot is still loading.');
          try {
            await operations.saveBallot(c,shownRevision,{support:support.checked,trial:trial.value,evidence:ref.value,
              gauge:gauge.value.trim()?JSON.parse(gauge.value):null,participantGauge:participant.read()});
          }
          catch(e){
            if(!(e instanceof BallotConflict))throw e;
            await refresh();status.textContent='Another tab revised this ballot. Reopen the candidate to review its latest ballot.';return;
          }
          await refresh();
          status.textContent='Signed ballot saved.';
        });
      });
    }
    if (!reports.childElementCount) reports.append(el('p','No candidates in this selection.'));
  }
  async function refresh(){
    const version=++sequence, data=await operations.read();
    if(version!==sequence)return;
    register=data;ready=true;paint();
  }
  filter.onchange=metric.onchange=count.oninput=paint;
  const exchange=disclosure('Exchange registers (.txt)');panel.append(exchange);
  const file=label(exchange,'Import a register',input('file'));file.accept='.txt,text/plain';
  file.onchange=async()=>{
    const f=file.files[0];if(!f)return;
    try {
      await operations.importRegister(f);
      await refresh();status.textContent='Register merged. Each signed ballot counts once per key and candidate version.';
    }catch(e){status.textContent=e.message;}finally{file.value='';}
  };
  action(exchange,'Export register',async()=>{
    downloadTextmeRegister(browser,await operations.exportRegister());
  });
  refresh().catch(e=>{status.textContent=e.message;});
  return panel;
}
