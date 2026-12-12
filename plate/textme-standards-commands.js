import {
  downloadTextmeRegister, textmeParticipantLens, textmePhases, textmeStandards, textmeStandings
} from './textme-standards.js';

const key=(id,label,run)=>({id,label,run});
const identity=c=>[c.kind,c.id,c.version,c.name].join(' · ');
const gauge=globalThis.AxiomGauge;
const dimension=id=>gauge.policy.dimensions[id];
const rating=c=>c.state==='scored'?c.value+' / 4':c.state==='na'?'Not applicable':'Unknown';
const criterionLine=c=>[dimension(c.id),rating(c),c.rationale,...c.evidence].filter(Boolean).join(' · ');
const trialLine=b=>'Usability trial · '+b.trial+(b.trial!=='unreported'&&b.evidence?' · '+b.evidence:'');
const endorsement=b=>b.support?'Endorsed':'No endorsement';

function assessmentLines(reports) {
  const lines=[];
  for(const [phase,title] of textmePhases){
    const lens=reports?.[phase];
    if(!lens)continue;
    const score=gauge.lens(lens);
    lines.push(title+' · '+(score.mean==null?score.state:score.mean+' / 4'),
      'Objective · '+lens.objective,'Assumptions · '+lens.assumptions,...lens.criteria.map(criterionLine));
  }
  return lines;
}

export function openTextmeStandards(ctx,exit,browser=window) {
  const records=textmeStandards(browser);
  let kind='all',metric='popularity',count=3;
  function show(id,title,items,back,lines) {
    ctx.show({id:'textme-'+id,title,items,back,description:lines.filter(Boolean).join('\n')});
  }
  // Back and native file callbacks also run outside the keyboard's action guard.
  async function run(operation,done,current=ctx.currentVisit()) {
    try {
      const result=await operation();
      if(current())return await done(result);
    } catch(error) {if(current())ctx.toast(error.message);}
  }
  function field(obj,id,label,back) {
    return key(id,label,()=>ctx.edit(label,obj[id],value=>{obj[id]=value.trim();back();},back));
  }
  function importFile() {
    const current=ctx.currentVisit();
    const picker=browser.document.createElement('input');
    picker.type='file';picker.accept='.txt,text/plain';
    picker.onchange=()=>{
      const file=picker.files?.[0];
      if(current()&&file)return run(()=>records.importRegister(file),register=>
        home('Register merged · Candidates '+register.candidates.length+' · Signed ballots '+register.ballots.length),current);
    };
    picker.click();
  }
  function home(note) {
    show('competition','Standards & Axiom Gauge',[
      key('nominate','Nominate',nominate),
      key('candidates','Candidates & evidence',()=>browse(false)),
      key('standings','Standings',()=>browse(true)),
      key('import','Import register',importFile),
      key('export','Export register',()=>run(records.exportRegister,text=>downloadTextmeRegister(browser,text)))
    ],exit,[note,'Standings reflect registers collected on this device. Network consensus is unknown.',
      'A signing key identifies a browser profile or device. Human identity and uniqueness remain unverified.',
      'Register files contain public keys, nominations, signed ballots and evidence. Private keys stay on the device.']);
  }
  function nominate() {
    const form={kind:'software',id:'',version:'',name:'',proof:''};
    const fields=[['id','Standard ID'],['version','Version'],['name','Name'],['proof','Encyclopedia of Proofs reference']];
    function edit() {
      show('nominate','Nominate a standard',[
        ...['software','protocol'].map(type=>key(type,type==='software'?'Software':'Protocol',()=>{form.kind=type;edit();})),
        ...fields.map(([id,label])=>field(form,id,label,edit)),
        key('save','Save nomination',()=>run(()=>records.nominate(form),c=>candidate(c,home,'Nomination saved.')))
      ],home,['Kind · '+form.kind,...fields.map(([id,label])=>label+' · '+(form[id]||'—'))]);
    }
    edit();
  }
  function browse(ranked,start=0) {
    return run(records.read,register=>{
      function list(offset) {
        const rows=ranked?textmeStandings(register,metric,count,kind):
          register.candidates.filter(c=>kind==='all'||c.kind===kind).map(candidate=>({candidate}));
        const pageSize=10;
        offset=Math.min(offset,Math.max(0,Math.floor((rows.length-1)/pageSize)*pageSize));
        const items=[['all','All kinds'],['software','Software'],['protocol','Protocols']].map(([id,label])=>
          key(id,label,()=>{kind=id;list(0);}));
        const lines=['Kind · '+kind+' · Local register'];
        if(ranked){
          items.push(key('popularity','Endorsements',()=>{metric='popularity';list(0);}),
            key('usability','Usability',()=>{metric='usability';list(0);}),
            key('size','Shortlist size',()=>ctx.edit('Shortlist size',String(count),value=>{
              const size=Number(value);
              textmeStandings(register,metric,size,kind);
              count=size;list(0);
            },()=>list(offset))));
          lines.push((metric==='popularity'?'Endorsements':'Successful trials / reported trials')+
            ' · Top '+count+' including cutoff ties');
        }
        if(!rows.length)lines.push(ranked?'No observations for the selected comparison.':'No matching nominations.');
        const back=()=>browse(ranked,offset);
        rows.slice(offset,offset+pageSize).forEach(({candidate:c,support,success,trials},i)=>{
          const number=(offset+i+1)+'. ';
          lines.push(number+identity(c)+(ranked?' · Endorsements '+support+' · '+
            (trials?'Successful trials '+success+'/'+trials:'Trials unreported'):''));
          items.push(key('candidate-'+(offset+i),number+c.name+' · '+c.version,()=>candidate(c,back)));
        });
        if(offset)items.push(key('previous','Previous',()=>list(offset-pageSize)));
        if(offset+pageSize<rows.length)items.push(key('next','Next',()=>list(offset+pageSize)));
        show(ranked?'standings':'candidates',ranked?'Standings':'Candidates & evidence',items,home,lines);
      }
      list(start);
    });
  }
  function candidate(c,back,note) {
    return run(()=>records.review(c),({ballots,local})=>{
      const reopen=()=>candidate(c,back);
      function detail() {
        const lines=[note,identity(c),'Encyclopedia of Proofs · '+c.proof];
        const items=[key('ballot',local?'Revise signed ballot':'Record ballot',()=>editBallot(c,local,reopen,back)),
          key('refresh','Refresh',reopen)];
        if(!ballots.length)lines.push('No signed ballots in the local register.');
        ballots.forEach((b,i)=>{
          const label=(i+1)+'. '+(b===local?'Local key':'Key')+' · '+b.voter.slice(2,14);
          lines.push(label+' · Revision '+b.revision+' · '+endorsement(b)+' · '+trialLine(b));
          items.push(key('report-'+i,label,()=>show('report','Signed evidence',[],detail,[
            identity(c),'Public key · '+b.voter,'Revision '+b.revision+' · '+endorsement(b),trialLine(b),
            ...assessmentLines(b.participantGauge),b.gauge&&'Lifecycle assessment\n'+JSON.stringify(b.gauge,null,2)
          ])));
        });
        show('candidate','Candidate & evidence',items,back,lines);
      }
      detail();
    });
  }
  function editBallot(c,prior,back,afterSave) {
    const revision=prior?.revision??0;
    const draft={support:prior?.support??false,trial:prior?.trial??'unreported',evidence:prior?.evidence??'',gauge:prior?.gauge??null};
    const reports={...prior?.participantGauge};
    function edit() {
      const items=[
        key('support',draft.support?'Withdraw endorsement':'Endorse',()=>{draft.support=!draft.support;edit();}),
        key('trial','Usability trial',trial),
        ...textmePhases.map(([id,title])=>key(id,title+' Gauge',()=>phase(id,title))),
        key('sign','Sign & save',()=>run(()=>records.saveBallot(c,revision,{
          ...draft,participantGauge:Object.keys(reports).length?reports:null
        }),saved=>candidate(c,afterSave,'Signed ballot saved · Revision '+saved.revision)))
      ];
      show('ballot','Local ballot · Draft',items,back,[identity(c),'Based on revision '+revision,
        endorsement(draft),trialLine(draft),...assessmentLines(reports),
        draft.gauge&&'Attached lifecycle assessment · '+draft.gauge.taskId,
        'Sign & save records the displayed endorsement, trial and assessments together.']);
    }
    function trial() {
      const items=[['unreported','Unreported'],['success','Succeeded'],['failure','Failed']].map(([id,label])=>
        key(id,label,()=>{draft.trial=id;trial();}));
      if(draft.trial!=='unreported')items.push(field(draft,'evidence','Trial evidence',trial));
      items.push(key('done','Done',edit));
      show('trial','Usability trial',items,edit,[identity(c),trialLine(draft),
        'Success and failure require a trial evidence reference. Unreported trials stay outside the comparison.']);
    }
    function phase(id,title) {
      const report=reports[id]?structuredClone(reports[id]):{
        objective:'',assumptions:'',criteria:gauge.criteria.map(id=>({id,state:'unknown',value:null,rationale:'',evidence:[]}))
      };
      function editor() {
        const items=[field(report,'objective','Objective',editor),field(report,'assumptions','Assumptions',editor),
          ...report.criteria.map(row=>key(row.id,dimension(row.id),
            ()=>criterion(row,editor,title,identity(c),report.objective))),
          key('apply','Apply to ballot',()=>{reports[id]=textmeParticipantLens(c,id,report);edit();})];
        if(reports[id])items.push(key('remove','Remove phase',()=>{delete reports[id];edit();}));
        show('phase',title+' Gauge · Draft',items,edit,[identity(c),'Objective · '+(report.objective||'Required'),
          'Assumptions · '+(report.assumptions||'Optional'),...report.criteria.map(criterionLine),
          'Apply to ballot keeps the phase in the draft. Back cancels phase edits.']);
      }
      editor();
    }
    edit();
  }
  function criterion(c,back,phase,subject,objective) {
    function change(state,value=null) {
      if(c.state==='unknown'&&c.rationale==='No finding recorded.')c.rationale='';
      c.state=state;c.value=value;edit();
    }
    function edit() {
      const items=[key('unknown','Unknown',()=>change('unknown')),key('na','Not applicable',()=>change('na')),
        ...Object.keys(gauge.policy.anchors).map(n=>key('score-'+n,n+' / 4',()=>change('scored',Number(n)))),
        field(c,'rationale','Reason',edit),key('refs','Evidence',references),key('done','Done',back)];
      show('criterion',phase+' · '+dimension(c.id),items,back,[subject,objective,criterionLine(c),
        'Scores require a reason and evidence. Not applicable requires a reason.',
        ...Object.entries(gauge.policy.anchors).map(([n,text])=>n+' · '+text)]);
    }
    function references() {
      const editRef=i=>ctx.edit('Evidence reference',c.evidence[i]??'',value=>{
        if(!value.trim()||value.trim().length>512)throw Error('Enter a reference of 1–512 characters.');
        c.evidence[i]=value.trim();references();
      },references);
      const items=c.evidence.flatMap((ref,i)=>[
        key('edit-'+i,'Edit '+(i+1),()=>editRef(i)),
        key('remove-'+i,'Remove '+(i+1),()=>{c.evidence.splice(i,1);references();})
      ]);
      if(c.evidence.length<16)items.push(key('add','Add reference',()=>editRef(c.evidence.length)));
      items.push(key('done','Done',edit));
      show('references',phase+' · '+dimension(c.id)+' · Evidence',items,edit,[subject,c.evidence.length+' / 16 references',
        ...c.evidence.map((ref,i)=>(i+1)+'. '+ref)]);
    }
    edit();
  }
  home();
}
