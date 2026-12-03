function el(tag,text){
  const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;
}
function button(text,click){
  const n=el('button',text);n.type='button';n.addEventListener('click',click);return n;
}
function field(form,title,options={}){
  const label=el('label',title),input=el(options.values?'select':'input');
  label.className='field-label';input.required=true;
  if(options.values){
    for(const [id,title] of options.values){const o=el('option',title);o.value=id;input.append(o);}
  }else{
    input.type='text';input.maxLength=options.amount?20:80;
    if(options.amount){input.inputMode='numeric';input.pattern='[1-9][0-9]*';}
    input.value=options.initial??'';
  }
  label.append(input);form.append(label);return input;
}
export function creatorCurrencyPanel(call){
  const root=el('section'),status=el('p'),body=el('div');
  status.setAttribute('role','status');root.append(status,body);
  let offset=0,busy=false,request;
  async function load(){
    try{const view=await call({action:'view',offset});draw(view);}
    catch(error){status.textContent=error.message;}
  }
  async function submit(data){
    if(busy)return;busy=true;
    const key=JSON.stringify(data);
    if(request?.key!==key)request={key,uuid:crypto.randomUUID()};
    try{
      const result=await call({...data,request:request.uuid});
      request=null;status.textContent=result.mined?'Mined '+result.mined+' units.':'Recorded in World’s Fastest.';
      await load();
    }catch(error){status.textContent=error.message;}finally{busy=false;}
  }
  function form(title,action){
    const details=el('details'),f=el('form');f.className='menu-list';
    details.append(el('summary',title),f);body.append(details);
    f.onsubmit=e=>{e.preventDefault();void submit(action());};return f;
  }
  function finish(f,title){const b=el('button',title);b.type='submit';f.append(b);}
  function draw(v){
    body.replaceChildren();
    const names=new Map(v.balances.map(b=>[b.id,b.name]));
    for(const c of v.currencies)names.set(c.id,c.name);
    const label=id=>(names.get(id)??id)+(id.startsWith('creator-')?' · '+id.slice(-8):'');
    const choices=[...names.keys()].map(id=>[id,label(id)]);
    body.append(el('h3','Wallet'));
    for(const b of v.balances)body.append(el('div',label(b.id)+' · '+b.balance));
    body.append(el('p','World’s Fastest records objective progress. Walking and running count metres on shared city plates. Driving and custom objectives require a World verifier. Server donations carry no game credit.'));
    const create=form('Create currency',()=>({action:'create',name:name.value,objective:objective.value,
      required:required.value,reward:reward.value,units:reserve.value}));
    const name=field(create,'Currency name'),objective=field(create,'Objective identifier',{initial:'subgame-zero.all-globs'});
    const guide=el('datalist');guide.id='creator-objective-options';
    for(const value of ['subgame-zero.all-globs','walking','running','driving','portal.point.use','portal.link.use','portal.digital.use']){
      const o=el('option');o.value=value;guide.append(o);
    }
    objective.setAttribute('list',guide.id);create.append(guide);
    const required=field(create,'Objective units per award',{amount:true,initial:'1'}),
      reward=field(create,'Currency units per award',{amount:true,initial:'1'}),reserve=field(create,'Units to print in reserve',{amount:true});
    finish(create,'Print currency');
    if(v.globIssuer){
      const f=form('Print Gravy Globs',()=>({action:'printGlobs',units:units.value,reward:reward.value}));
      const units=field(f,'Units to print in reserve',{amount:true}),reward=field(f,'Units per verified set',{amount:true});
      finish(f,'Print Gravy Globs');
    }
    body.append(el('h3','Mining'));
    for(const c of v.currencies){
      const section=el('section');
      section.append(el('strong',label(c.id)),el('p',c.reserve+' in reserve of '+c.printed+' printed'));
      for(const rule of c.rules)section.append(el('p',rule.reward+' per '+rule.required+' '+rule.objective+' · '+rule.progress+' objective units available'),
        button('Mine with '+rule.objective,()=>submit({action:'mine',currency:c.id,objective:rule.objective})));
      body.append(section);
      if(c.mine){
        const f=form('Print more '+label(c.id),()=>({action:'print',currency:c.id,units:units.value}));
        const units=field(f,'Additional reserve',{amount:true});finish(f,'Print reserve');
        const add=form('Add an objective for '+label(c.id),()=>({action:'addObjective',currency:c.id,objective:id.value,required:needed.value,reward:pays.value}));
        const id=field(add,'Objective identifier'),needed=field(add,'Objective units per award',{amount:true,initial:'1'}),
          pays=field(add,'Currency units per award',{amount:true,initial:'1'});id.setAttribute('list',guide.id);finish(add,'Add objective');
      }
    }
    const trade=form('Offer an exchange',()=>({action:'offer',give:give.value,giveUnits:gUnits.value,take:take.value,takeUnits:tUnits.value}));
    const give=field(trade,'Offer currency',{values:choices}),gUnits=field(trade,'Offer units',{amount:true}),
      take=field(trade,'Receive currency',{values:choices}),tUnits=field(trade,'Receive units',{amount:true});
    finish(trade,'Place offer');
    for(const o of v.offers){
      const row=el('div');row.append(el('span','Offer '+o.giveUnits+' '+label(o.give)+' for '+o.takeUnits+' '+label(o.take)+' '),
        button(o.mine?'Cancel offer':'Accept exchange',()=>submit({action:o.mine?'cancel':'accept',offer:o.id})));body.append(row);
    }
    if(offset)body.append(button('Previous currencies and offers',()=>{offset-=24;void load();}));
    if(v.more)body.append(button('More currencies and offers',()=>{offset+=24;void load();}));
  }
  void load();return root;
}
