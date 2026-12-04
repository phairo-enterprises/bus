const modes=[['selector','Prompt selector'],['government','Government'],['direct','Direct baseline']];
const formats=[
  ['free','Free response',''],
  ['economy.credits','Spendable wallet balance · <number> credits.',' credits.'],
  ['economy.locked','Locked wallet balance · <number> locked credits.',' locked credits.'],
  ['waitForMe.queue.position','Wait 4 Me queue position · <number>.','.']
];
const botName=i=>'B'+String(i+1).padStart(4,'0');
const humanName=i=>'H'+String(i+1).padStart(3,'0');
const companionLauncher='Close any running local World launcher, then start Play with Frankenstein GPT.cmd and open the arena in its browser window.';
const unavailableHere='The companion API is unavailable at this title. '+companionLauncher;

function element(tag,text=''){
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}
function button(label,run){
  const node=element('button',label);
  node.type='button';node.className='panel-option';node.onclick=run;
  return node;
}
function label(text,input){
  const node=element('label',text);
  node.className='field-label';node.append(input);return node;
}
async function request(path,body,signal){
  const options={credentials:'same-origin',cache:'no-store',signal};
  if(body)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  let response;
  try {response=await fetch('/api/fgpt/'+path,options);}
  catch(error){
    if(path!=='state' || signal.aborted)throw error;
    throw Error('The companion could not be reached. Reconnect and select Refresh arena. '+companionLauncher);
  }
  const audio=path==='speech' && response.ok;
  const type=response.headers.get('content-type')??'';
  if(audio && type.startsWith('audio/'))return response.blob();
  if(!type.includes('application/json') || (path==='state' && response.status===404))throw Error(unavailableHere);
  const data=await response.json();
  if(!response.ok || audio)throw Object.assign(Error(typeof data.error==='string'?data.error:'Companion request failed ('+response.status+').'),{status:response.status});
  return data;
}

export function createFgptPanel(root,{world,sandbox,gauge,callGauge,gaugeScope,localCourt,scene}){
  const controller=new AbortController(),signal=controller.signal;
  const status=element('p'),form=element('form'),prompt=element('textarea'),mode=element('select'),format=element('select');
  const investigate=element('input'),bot=element('input'),target=label('Bot number (1–1000)',bot);
  const run=element('button','Run turn'),output=element('section'),stats=element('details');
  const origin=element('p'),controls=element('div');
  const history=element('select'),historyLabel=label('Recent turns',history);
  historyLabel.hidden=true;
  status.setAttribute('role','status');root.className='fgpt-panel menu-list';form.className=output.className='menu-list';
  prompt.maxLength=2000;prompt.required=true;prompt.rows=3;
  for(const [id,name] of modes)mode.add(new Option(name,id));
  for(const [id,name] of formats)format.add(new Option(name,id));
  investigate.type='checkbox';bot.type='number';bot.min='1';bot.max='1000';bot.step='1';
  const nearest=localCourt()?sandbox.population.counts().nearbyBots[0]:null;
  bot.value=String((nearest??0)+1);target.hidden=true;
  investigate.onchange=()=>{
    target.hidden=!investigate.checked;format.disabled=investigate.checked;
    if(investigate.checked)format.value='free';
  };
  format.onchange=()=>{investigate.disabled=format.value!=='free';};
  run.type='submit';run.className='panel-option';run.disabled=true;
  form.append(label('Prompt',prompt),label('Selection method',mode),label('Answer format',format),
    label('Investigate a Bot-Bot Mafia assignment',investigate),target,run);
  const refresh=button('Refresh arena',()=>void load());
  root.replaceChildren(status,origin,form,controls,historyLabel,output,stats,refresh);
  let latest=null,lastRequest=null,pending=null,outcomes=[],configured=false,hostSpeech=false,busy=false;
  let audio=null,audioUrl=null,utterance=null;
  function stopAudio(){
    if(audio){audio.pause();audio.removeAttribute('src');audio=null;}
    if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl=null;}
    if(utterance){window.speechSynthesis?.cancel();utterance=null;}
  }
  function close(){controller.abort();stopAudio();}
  function lock(value){
    busy=value;form.inert=value;controls.inert=value;output.inert=value;refresh.disabled=value;history.disabled=value;
    run.disabled=!configured || value || !!pending;
  }
  async function work(task){
    if(busy || signal.aborted)return;
    lock(true);
    try{await task();}
    catch(error){if(!signal.aborted)status.textContent=error.message;}
    finally{if(!signal.aborted)lock(false);}
  }
  function drawStats(rows){
    stats.replaceChildren(element('summary','Arena results by prompt'));
    if(!rows?.length){stats.append(element('p','No recorded turns.'));return;}
    const list=element('ul');
    for(const row of rows){
      const measured=row.callsWithTokenCounts?row.measuredTokens+' measured tokens across '+row.callsWithTokenCounts+' calls':'token usage unknown';
      const line=element('li',row.mode+' / '+row.promptId+' · '+row.accepted+' accepted, '+row.rejected+' rejected, '+row.failed+' failed, '+row.pending+' pending · '+row.calls+' calls · '+row.latencyMs+' ms · '+measured+' · '+row.useful+'/'+row.rated+' marked useful');
      if(row.adjudicated)line.append(element('p',row.confirmed+'/'+row.adjudicated+' assignments confirmed · '+row.spendableDelta+' spendable, +'+row.lockedDelta+' locked credits.'));
      list.append(line);
    }
    stats.append(list);
  }
  function engineContext(){
    const view=scene(),room=world.waitRooms.state(),scope=world.live()?'shared':'device';
    const queue=room.rooms?.find(candidate=>candidate.queuePosition>0);
    const context={scene:{map:String(view.map).slice(0,100),renderer:String(view.renderer).slice(0,120),gpuPreference:view.gpuPreference},
      waitForMe:{scope,room:!!room.currentId,canSpeak:room.canSpeak===true,
        admission:room.currentRoom?.admission??null,speechRule:room.currentRoom?.speech??null,
        queue:queue?{position:queue.queuePosition,length:queue.queueLength,admission:queue.admission,canEnter:queue.canEnter}:null}};
    if(localCourt()){
      const wallet=sandbox.population.economy();
      context.economy={scope:'device',credits:wallet.credits,locked:wallet.locked};
    }
    if(format.value!=='free'){
      const [field,,suffix]=formats.find(([id])=>id===format.value);
      if(field==='waitForMe.queue.position' && !queue)throw Error('Join a Wait 4 Me queue before requesting its exact position.');
      if(field.startsWith('economy.') && !context.economy)throw Error('Open the single-player courtyard to read this sandbox wallet.');
      context.answerContract={kind:'observed-integer',field,suffix};
    }
    if(investigate.checked){
      if(!localCourt())throw Error('Investigations use the single-player courtyard.');
      const ordinal=bot.valueAsNumber-1;
      if(!Number.isInteger(ordinal) || ordinal<0 || ordinal>=1000)throw Error('Choose a bot from 1 to 1000.');
      const {clue,trace,fee,owner}=sandbox.population.briefing(ordinal);
      if(owner)throw Error(botName(ordinal)+' already has a confirmed assignment.');
      context.investigation={bot:ordinal,clue,trace,fee};
    }
    return context;
  }
  function drawPending(){
    controls.replaceChildren();
    if(!pending)return;
    const retry=button('Retry this turn',()=>void submit(pending));
    retry.disabled=!configured;
    controls.append(element('p','Unfinished '+pending.mode+' turn · '+pending.prompt),
      retry);
  }
  function drawHistory(rows){
    history.replaceChildren();
    for(const row of rows)history.add(new Option(row.mode+' · '+row.status+' · '+row.prompt.slice(0,70),row.id));
    historyLabel.hidden=rows.length===0;
    if(latest)history.value=latest.id;
  }
  history.onchange=()=>void work(async()=>{
    const {turn}=await request('receipt?id='+encodeURIComponent(history.value),null,signal);
    latest=turn.receipt;lastRequest=turn.request;outcomes=turn.outcomes;
    drawResult();
    status.textContent=latest?'Showing saved turn.':'This turn is waiting for a response.';
  });
  async function submit(packet){
    if(!configured)return;
    await work(async()=>{
      pending=packet;drawPending();status.textContent='Running '+packet.mode+'…';
      let data;
      try{data=await request('turn',packet,signal);}
      catch(error){
        if(error.status>=400 && error.status<500){pending=null;drawPending();}
        throw error;
      }
      latest=data.receipt;lastRequest=data.request??packet;outcomes=data.outcomes??[];
      pending=latest.retryable?lastRequest:null;
      for(const option of Array.from(history.options))if(option.value===packet.id)option.remove();
      history.add(new Option(packet.mode+' · '+latest.status+' · '+packet.prompt.slice(0,70),packet.id),0);
      history.value=packet.id;historyLabel.hidden=false;
      drawPending();drawResult();drawStats(data.stats);status.textContent=latest.reason??'Turn recorded.';
    });
  }
  form.onsubmit=event=>{
    event.preventDefault();
    if(busy || pending || !configured)return;
    try{
      const text=prompt.value.trim();if(!text)throw Error('Enter a prompt for this turn.');
      void submit({id:crypto.randomUUID(),prompt:text,mode:mode.value,context:engineContext()});
    }catch(error){status.textContent=error.message;}
  };
  async function load(){
    await work(async()=>{
      status.textContent='Reading the arena…';
      configured=false;
      drawPending();
      const data=await request('state',null,signal);
      if(typeof data?.configured!=='boolean')throw Error(unavailableHere);
      configured=data.configured;hostSpeech=data.speech===true;
      latest=data.last;lastRequest=data.lastRequest;outcomes=data.outcomes??[];
      pending=data.pending??null;
      drawHistory(data.history??[]);
      origin.textContent='Renderer · '+scene().renderer+' · '+(data.provider||'No inference provider');
      status.textContent=configured?'Ready. Each turn uses its own prompt and response.':'The local World host has no inference provider configured. '+companionLauncher;
      drawPending();drawResult();drawStats(data.stats);
    });
  }
  async function settle(receipt,investigation){
    if(!localCourt() || !sandbox.housing.canAdvance)throw Error('Return to the active single-player courtyard to apply this proposal.');
    const proposal=receipt.proposal;
    const result=await sandbox.population.transact(proposal.bot,proposal.human,false,{id:receipt.id,fee:investigation.fee});
    if(typeof result==='string')throw Error(result);
    const outcome={kind:'observed',source:'bot-bot-mafia',id:'referee-'+result.n,action:'identify-owner',
      bot:proposal.bot,human:proposal.human,result:result.confirmed?'confirmed':'unconfirmed',sequence:result.n,
      credits:result.credits,locked:result.locked};
    status.textContent=outcomeLine(outcome)+' Recording the arena observation…';
    await recordOutcome(receipt,outcome);
    status.textContent='Referee receipt recorded.';
  }
  async function recordOutcome(receipt,outcome){
    const data=await request('outcome',{id:receipt.id,outcome},signal);
    outcomes=[...outcomes.filter(item=>item.id!==data.outcome.id),data.outcome];
    drawStats(data.stats);drawResult();
  }
  async function review(receipt){
    const scope=gaugeScope(),data=await callGauge({type:'summary',offset:0});
    if(signal.aborted || scope!==gaugeScope())return;
    const existing=output.querySelector('[data-review]');existing?.remove();
    const section=element('div');section.dataset.review='true';output.append(section);
    const select=element('select');
    for(const row of data.categories)select.add(new Option(row.title,row.id));
    if(!data.categories.length){
      section.append(element('p','Create an assessment category in the Gauge first.'),button('Open Axiom Gauge',()=>gauge.show()));
      return;
    }
    const open=button('Draft review',()=>{
      if(scope!==gaugeScope()){status.textContent='The Gauge changed. Read the categories again.';return;}
      const parent=data.categories.find(c=>c.id===select.value);
      if(!parent)return;
      const evidence=['Arena turn '+receipt.id,receipt.mode+' / '+(receipt.promptId??'pending selection')+' · '+receipt.status];
      if(Number.isSafeInteger(receipt.calls))evidence.push('Role calls · '+receipt.calls);
      if(Number.isSafeInteger(receipt.latencyMs))evidence.push('Provider time · '+receipt.latencyMs+' ms');
      if(typeof receipt.answerCheck?.matched==='boolean'){
        evidence.push('Latest exact-answer check · '+receipt.answerCheck.field+' · '+(receipt.answerCheck.matched?'passed':'failed'));
      }
      const rating=outcomes.find(o=>o.source==='player');
      if(rating)evidence.push('Player rating · '+rating.kind);
      const observed=outcomes.find(o=>o.source==='bot-bot-mafia');
      if(observed)evidence.push(outcomeLine(observed));
      gauge.editSubmission({parent,subject:'Frankenstein GPT',title:receipt.mode+' · arena turn '+receipt.id.slice(0,8),description:evidence.join('\n')});
    });
    section.append(label('Gauge comparison category',select),open);
  }
  function outcomeLine(r){
    return 'Device referee #'+r.sequence+' · '+botName(r.bot)+' / '+humanName(r.human)+' '+r.result+' · '+r.credits+' spendable, +'+r.locked+' locked credits.';
  }
  function evidence(receipt){
    const panel=element('details'),content=element('div');
    let loading=false,loaded=false;
    panel.append(element('summary','Turn evidence'),element('p','Turn '+receipt.id+' · '+receipt.calls+' calls · '+receipt.latencyMs+' ms'),content);
    panel.ontoggle=async()=>{
      if(!panel.open || loading || loaded)return;
      loading=true;content.textContent='Reading prompt pairs…';
      try{
        const {turn}=await request('receipt?id='+encodeURIComponent(receipt.id),null,signal);
        content.replaceChildren();
        if(receipt.presentation==='action-receipt-v1' && typeof turn.actionRationale==='string'){
          content.append(element('h4','Raw model rationale'),element('p',turn.actionRationale));
        }
        if(turn.selection)content.append(element('p','Selector · '+turn.selection.reason));
        if(turn.tally){
          content.append(element('p','Lead '+turn.tally.lead+' · challenger '+turn.tally.alternative));
          for(const vote of turn.ballots)content.append(element('p',vote.seat+' ('+vote.weight+') · '+(vote.choice??'abstained')+' · '+vote.reason));
          if(turn.dissent?.length)content.append(element('p','Dissent · '+turn.dissent.map(v=>v.seat).join(', ')));
        }
        for(const step of turn.pairs){
          const row=element('details');
          row.append(element('summary',step.role+' · '+step.attempts.length+' attempt(s)'),element('p',step.instruction),
            element('pre',JSON.stringify(step.input,null,2)),element('p',step.response??'No response recorded.'));
          for(const a of step.attempts)row.append(element('small',[a.provider,a.model,a.status,
            a.latencyMs==null?'':a.latencyMs+' ms',a.tokens==null?'':a.tokens+' tokens'].filter(Boolean).join(' · ')));
          content.append(row);
        }
        loaded=true;
      }catch(error){if(!signal.aborted)content.textContent=error.message;}
      finally{loading=false;}
    };
    return panel;
  }
  function drawResult(){
    output.replaceChildren();
    if(!latest)return;
    const r=latest,answer=typeof r.answer==='string'?r.answer:'';
    output.append(element('h3','Selected turn'),element('p',r.mode+' / '+(r.promptId??'pending selection')+' · '+r.status));
    if(lastRequest?.prompt)output.append(element('p',lastRequest.prompt));
    if(typeof r.answerCheck?.matched==='boolean'){
      const {matched,field,suffix}=r.answerCheck;
      output.append(element('p','Latest exact-answer check · '+(matched?'passed':'failed')+' · '+field+' with suffix '+JSON.stringify(suffix)));
    }
    if(r.presentation==='action-receipt-v1' && answer)output.append(element('h4','Game-rendered proposal'));
    if(answer)output.append(element('blockquote',answer));
    if(r.reason)output.append(element('p',r.reason));
    output.append(evidence(r),button('Review in Axiom Gauge',()=>void work(()=>review(r))));
    const observed=outcomes.find(o=>o.source==='bot-bot-mafia'),rating=outcomes.find(o=>o.source==='player');
    if(observed)output.append(element('p',outcomeLine(observed)));
    if(r.status!=='accepted' || !answer)return;
    if(rating)output.append(element('p','Your rating · '+rating.kind));
    else for(const kind of ['useful','unhelpful']){
      output.append(button('Mark '+kind,()=>void work(async()=>{
        await recordOutcome(r,{id:'rating-'+r.id,source:'player',kind});
        status.textContent='Rating recorded.';
      })));
    }
    const p=r.proposal,investigation=lastRequest?.context?.investigation;
    if(p?.kind==='identify-owner' && p.bot===investigation?.bot && Number.isInteger(p.bot) && p.bot>=0 && p.bot<1000 &&
       Number.isInteger(p.human) && p.human>=0 && p.human<100 && Number.isInteger(investigation?.fee) && !observed){
      const apply=button('Test '+botName(p.bot)+' → '+humanName(p.human)+' for '+investigation.fee+' sandbox credits',
        ()=>void work(()=>settle(r,investigation)));
      apply.disabled=!localCourt() || !sandbox.housing.canAdvance;
      output.append(apply);
    }else if(investigation && !p)output.append(element('p','Hold · no investigation fee.'));
    const line='Frankenstein GPT · '+answer;
    const share=button('Post reply to nearby Wait 4 Me',()=>void work(async()=>{
      const ok=await world.speak({kind:line.length<=500?'text':'script',text:line});
      status.textContent=ok?'Posted to nearby Wait 4 Me.':'The current room could not accept speech.';
    }));
    share.disabled=world.waitRooms.state().canSpeak===false || line.length>12000;
    output.append(share);
    if(window.speechSynthesis && window.SpeechSynthesisUtterance){
      output.append(button('Listen with browser voice',()=>{
        stopAudio();utterance=new SpeechSynthesisUtterance(answer);
        utterance.onend=()=>{utterance=null;};utterance.onerror=()=>{utterance=null;};
        window.speechSynthesis.speak(utterance);
      }));
    }
    if(hostSpeech)output.append(button('Listen with host voice',()=>void work(async()=>{
      stopAudio();
      const blob=await request('speech',{id:r.id},signal);
      if(signal.aborted)return;
      audioUrl=URL.createObjectURL(blob);audio=new Audio(audioUrl);audio.onended=stopAudio;
      await audio.play();
    })));
    if(hostSpeech || window.speechSynthesis)output.append(button('Stop audio',stopAudio));
  }
  void load();
  return {close};
}
