import {readRunnerProfile,signRunnerProfile} from './runner-profile-share.js';

function element(tag,text){
  const node=document.createElement(tag);if(text!=null)node.textContent=text;return node;
}
function inputField(root,label,type='text'){
  const field=element('label',label),input=element('input');
  field.className='field-label';input.type=type;field.append(input);root.append(field);return input;
}
const seconds=us=>(us/1e6).toFixed(3)+' s';

export function createRunnerDesk({board,readName,saveName,feeds,capture,clock=()=>performance.now()}){
  let companion=null,selected='';
  function panel(){
    const root=element('section'),status=element('p'),body=element('div');
    const name=inputField(root,'Runner profile');
    name.value=readName();name.maxLength=20;status.setAttribute('role','status');
    root.append(status,body);let revision=0,busy=false;
    function action(parent,title,fn){
      const button=element('button',title);button.type='button';
      button.onclick=async()=>{
        if(busy)return;busy=true;
        try{const result=await fn();await refresh();status.textContent=result??'';}
        catch(error){await refresh().catch(()=>{});status.textContent=error.message;}
        finally{busy=false;}
      };
      parent.append(button);return button;
    }
    async function refresh(){
      const pass=++revision,runner=name.value.trim();
      let view=await board.view(runner,selected);
      if(!view.categories.some(c=>c.id===selected)){
        selected=view.categories[0]?.id??'';
        view=await board.view(runner,selected);
      }
      if(pass!==revision)return;
      saveName(view.profile.name);body.replaceChildren();
      body.append(element('p','Device standings · '+view.profile.credits+' board credits'));
      const label=element('label','Category'),select=element('select');
      label.className='field-label';label.append(select);body.append(label);
      for(const c of view.categories){
        const option=element('option',c.title+' · '+c.owner);option.value=c.id;select.append(option);
      }
      select.value=selected;select.onchange=()=>{selected=select.value;load();};
      const category=view.categories.find(c=>c.id===selected);
      if(category?.historicalOnly)body.append(element('p','Historical times on this device. Submissions are not community verified.'));
      if(category?.best)body.append(element('p',(category.historicalOnly?'Best submitted time':'Board record')+
        ' · '+category.best.name+' · '+seconds(category.best.microseconds)));
      const current=element('ol');body.append(current);
      for(const run of view.runs.slice(0,20)){
        const source=run.source==='historical'?'submitted time':run.source==='companion'?'stream hub timer':'in-game traversal';
        current.append(element('li',run.name+(run.bonus?' ★':'')+' · '+seconds(run.microseconds)+' · '+source));
      }
      const share=element('details');share.append(element('summary','Share signed profile'));body.append(share);
      const evidence=inputField(share,'Enrolled evidence file, if required','file');
      const transfer=element('textarea');transfer.readOnly=true;transfer.hidden=true;
      transfer.setAttribute('aria-label','Signed profile link');share.append(transfer);
      const publish=element('button','Create profile link');publish.type='button';share.append(publish);
      publish.onclick=async()=>{
        publish.disabled=true;
        try {
          const fragment=await signRunnerProfile(window,await board.snapshot(runner),evidence.files[0]);
          const url=new URL('/?open=runner-profile',location.origin);url.hash=fragment;
          transfer.hidden=false;transfer.value=url.href;transfer.select();
        }catch(error){status.textContent=error.message;}finally{publish.disabled=false;}
      };
      const custom=inputField(body,'New profile category');custom.maxLength=160;
      action(body,'Post category · 1 board credit',async()=>{selected=await board.postCategory(runner,custom.value);return 'Category posted.';});
      const time=inputField(body,'Historical time in seconds','number');time.min='0.000001';time.step='any';
      action(body,'Submit historical time',async()=>{
        await board.submit({id:crypto.randomUUID(),name:runner,category:selected,source:'historical',microseconds:Math.round(time.valueAsNumber*1e6)});
        return 'Historical time added.';
      });
      if(companion){
        body.append(element('p','Stream hub timer running · '+companion.name+' · '+companion.title));
        action(body,'Finish stream hub run',async()=>{
          if(!companion.result){
            if(feeds.liveCapture('')!==companion.capture){companion=null;throw Error('Capture ended before the finish. Start a fresh run.');}
            companion.result={id:companion.id,name:companion.name,category:companion.category,source:'companion',
              microseconds:Math.max(1,Math.round((clock()-companion.start)*1000))};
          }
          const run=await board.submit(companion.result);selected=companion.category;companion=null;
          return run.bonus?'New device record ★ · +1 board credit':'Stream hub time added.';
        });
        action(body,'Cancel stream hub run',()=>{companion=null;return 'Timer cancelled.';});
      }else if(category && !category.trial && !category.historicalOnly && capture){
        body.append(element('p','Share the native game window with the stream hub. Start and finish the timer from the runner profile.'));
        action(body,'Start stream hub run',async()=>{
          if(!feeds.liveCapture('') && !await feeds.attach('',capture()))throw Error('Window capture did not start.');
          const live=feeds.liveCapture('');
          if(live==null)throw Error('A live window capture is required.');
          companion={id:crypto.randomUUID(),name:runner,category:category.id,title:category.title,capture:live,start:clock()};
          return 'Timer running. Play the native game, then return to finish.';
        });
      }
    }
    function load(){body.replaceChildren();refresh().catch(error=>{status.textContent=error.message;});}
    name.onchange=load;load();return root;
  }
  return {panel};
}

export function sharedRunnerPanel(fragment){
  const root=element('section'),status=element('p','Checking profile signature…');root.append(status);
  readRunnerProfile(window,fragment).then(profile=>{
    status.textContent=profile.name+' · signed device standings';
    root.append(element('p','Signing fingerprint · '+profile.fingerprint));
    for(const c of profile.categories){
      root.append(element('h3',c.title),element('p','Posted by '+c.owner));
      const rows=element('ol');root.append(rows);
      for(const r of c.times)rows.append(element('li',profile.name+(r.bonus?' ★':'')+' · '+seconds(r.microseconds)+' · '+
        (r.source==='historical'?'submitted time':r.source==='companion'?'stream hub timer':'in-game traversal')));
    }
  }).catch(()=>{status.textContent='Profile signature or contents could not be verified.';});
  return root;
}
