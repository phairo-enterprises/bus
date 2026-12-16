import {wardrobe} from './wardrobe.js';
import {isExhibition} from './missions.js';
import {goalPlan} from './goals.js';
const pad=n=>String(n).padStart(2,'0');
// Use the same keyboard page object as the World and cabinet actions.
// Back returns to the page that opened the current one.
export function desk(page,at,ctx,session){
 const {show,item,r,heat,book,model,resume,commit,selected,action,release,walk,slot,setSlot,openingSize,stake,setOpening,bites,setBites,canopyStake,setCanopy}=session;
 const {pace,rivalSeat,setPace,branch,relayRace,setRelay}=session;
 const state=book.state,cards=state.active,trying=book.trying;
 const playing=r?.phase==='running',away=!!book.road;
 const open=(name,title,description,items,back=()=>show())=>
  ctx.show({id:'rat-'+name,title,description,items,back});
 const opt=(k,s,cmd)=>item(k,s,()=>{if(action(cmd))resume();});
 const number=n=>pad(n)+' '+model.courses[n-1].title;
 const blank=!r||(!playing&&!away);
 if(page==='control'){
  const bits=[],plan=heat?.objectives.plan??goalPlan(model,selected);
  const note=heat&&r?heat.objectives.view(r).label:plan.description+
   (selected===92&&relayRace&&slot===10?' Three teammates will jump up the shaft. After the last exchange, choose the forge or leap to the spark.':'');
  if(playing){
   const monkey=r.tree?.view(heat.map.sharedJungle,r.body);
   if(monkey?.canUse&&(monkey.phase!=='owned'||!r.attempt&&r.mission.ball==='Gravy'))
    bits.push(opt('monkey',monkey.phase==='owned'?monkey.equipped?'Unequip Monkey Ball':'Equip Monkey Ball':
     monkey.phase==='return'?'Collect Monkey Ball':'Talk to the monkey','use'));
   if(r.kit)bits.push(item('powers','Ball controls   '+r.kit.paint.name,()=>show('powers')));
   if(r.level===87||r.level===89)bits.push(opt('cruise',r.fast?'Precision driving':'High speed on straights','cruise'));
   if(r.level===21)bits.push(opt('never','Neverbrake   '+(r.goal.active?'Turn off':'Activate'),'never'));
   if(r.portal){
    const pass=heat.objectives.scene.near(r);
    if(pass&&pass.op!=='shut')bits.push(opt('portal',pass.label,'portal'));
   }
   if(r.canopy&&heat.objectives.scene.use(r))bits.push(opt('garage','Return from the garage','garage'));
   if(r.food?.remaining){
    bits.push(opt('bite','Sandwich   One coin   '+r.food.remaining+' left','bite'));
    if(r.food.remaining>1)bits.push(opt('meal','Eat remaining bites','meal'));
   }
   if(r.food&&heat.objectives.scene.pad(r))bits.push(opt('launch','Launch   '+heat.objectives.scene.fare+' coins','launch'));
   if(r.level===15&&!r.goal.dial.solved&&heat.objectives.scene.near(r))bits.push(item('dial','Set the clock',()=>show('dial')));
   if(r.level===8){
    const flag=heat.objectives.field.flag;
    bits.push(opt('flag',!flag.carrier?'Take flag at the court':flag.carrier===r?'Carry to peak':'Unseat a nearby carrier','use'));
   }
   if(r.level===99)bits.push(opt('radar','Super radar   5 coins','radar'));
   if(r.attempt?.key==='sparkle')bits.push(opt('pair','Pair with '+r.attempt.target,'pair'));
   if(r.attempt?.key==='camera')bits.push(opt('film','Film this contact   '+book.film.count+' left','film'));
   if(r.attempt?.key==='crazy')bits.push(item('retry','Spend earned retry   '+(book.retrying?'On':'Off'),()=>{
    book.retry();show('control');
   }));
   bits.push(item('resume','Return to your racer',()=>commit('resume')));
   bits.push(item('end','Retire practice entry',()=>show('retire')));
  }else if(away){
   if(book.road.number)bits.push(item('arrive','Register at seat '+book.road.number,()=>commit('transfer')));
   else bits.push(item('walk','Continue to '+number(book.road.level),()=>commit('resume')));
   bits.push(item('ordinary','Close at the origin instead',()=>commit('origin')));
  }else{
   if(r?.level===15&&r.phase==='finished'&&!r.raidLost)bits.push(item('raid',r.raiding?'Continue the raid':'Dive for tower spoils',()=>commit('raid')));
   if(r)bits.push(item('again','Release this practice result',()=>{release();show();}));
   else{
    bits.push(item('seat','Starting position   '+slot,()=>show('seat-groups')));
    if(rivalSeat)bits.push(item('opponent',pace===2?'Rival via '+branch:pace?'Route rival   Seat '+rivalSeat:'Course only   Add a rival',
     ()=>show('opponent'),{short:pace?'Rival '+rivalSeat:'Rivals',pressed:!!pace}));
    if(plan.relaySize){
     const last=slot===plan.relaySize;
     bits.push(item('legs',last?'Rehearse all legs':'Take the last leg with '+(plan.relaySize-1)+' runners',
      ()=>{setSlot(last?1:plan.relaySize);show('control');},{short:last?'Solo':'Last leg',pressed:last}));
     if(last)bits.push(item('teams',relayRace?'Race the other team':'Add a second team of '+plan.relaySize,
      ()=>{setRelay(!relayRace);show('control');},{short:relayRace?'Two teams':'Teams',pressed:relayRace}));
    }
    if(selected===23)bits.push(item('canopy','Tree coins   '+canopyStake,()=>show('canopy')));
    if(selected===24)bits.push(item('reserve','Skyway saves   '+state.skyway.available+(state.skyway.active?'   Use':'   Keep'),()=>show('reserve')));
    if(selected===55||selected===60)bits.push(item('snack','Starting bites   '+bites,()=>show('snack')));
    if(selected===100)bits.push(item('duel','Opponents   '+(openingSize-1)+'    '+(slot===1?'Solo side':'Field side'),()=>show('duel')));
    if(selected===1)bits.push(item('opening','Field   '+openingSize+'     Carry   '+stake,()=>show('opening')));
    bits.push(item('ball','Practice ball   '+book.ball+(book.preview&&book.preview.id?'   Trial':''),()=>show('balls')));
    bits.push(item('enter','Begin practice',()=>commit('entry')));
   }
  }
  bits.push(item('opportunities','Missions and prizes',()=>show('missions')));
  bits.push(item('home','Houses and standings',()=>show('houses')));
  bits.push(item('archive','Practice history',()=>show('history')));
  return open('entry',number(r?.level??selected),[note,r?.attempt?.text,plan.notes,book.last].filter(Boolean).join('   '),bits);
 }
 if(page==='dial'&&r?.goal?.dial&&heat.objectives.scene.near(r)){
  return open('dial','Clock of Doom',r.goal.dial.question+' Choose the hour to open the face.',
   Array.from({length:12},(_,i)=>opt('hour-'+(i+1),String(i+1),'hour-'+(i+1))),()=>show('control'));
 }
 if(page==='retire')return open('retire','Retire this practice entry?',
  r?.attempt||r?.closing?'Retiring drops all mission stakes here.':'Retiring ends this run. Back keeps the same racer.',
  [item('stay','Continue this entry',()=>commit('resume')),item('retire','Retire',()=>{release(true);show();})],()=>show('control'));
 if(page==='canopy'&&blank&&selected===23)return open('canopy','Tree saves',
  'Practice only. Each automatic return costs five. If empty, descend and drive to the garage.',
  [0,5,10,25].map(k=>item('tree-'+k,k+' coins   '+k/5+' saves',()=>{setCanopy(k);show('control');},{pressed:k===canopyStake})),()=>show('control'));
 if(page==='reserve'&&blank&&selected===24)return open('reserve','Skyway saves',
  state.skyway.available+' available. A finish without spending a save banks one here. Unspent saves last in this cabinet session.',
  [false,true].map(v=>item('save-'+Number(v),v?'Use if needed':'Keep for later',()=>{state.skyway.active=v;show('control');},{pressed:state.skyway.active===v})),()=>show('control'));
 if(page==='snack'&&blank&&[55,60].includes(selected)){
  const limit=selected===55?1:10;
  return open('snack',selected===55?'Sandwich':'Coin Sandwich',selected===55?
   'One coin. Keep it for later or take it at the signal. Sneak past the lower guards if you start empty.':
   'Ten bites. One coin each. An empty start ends in the garage. Leave five plus a spare for the jade launch.',
   Array.from({length:limit+1},(_,i)=>item('bites-'+i,i+' now    '+(limit-i)+' left',()=>{setBites(i);show('control');},{pressed:bites===i})),
   ()=>show('control'));
 }
 if(page==='opponent'&&blank&&rivalSeat){
  const note=selected===8?'Use Actions to take the flag at the court.':selected===53?
   'Defend the open summit and eliminate the other racer.':'The rival drives with recorded controls and can finish before you.';
  const choice=(v,title,short)=>item('rival-'+v,title,()=>{setPace(v);show('control');},{short,pressed:pace===v});
  const choices=[choice(0,'Practice the course alone','Solo'),choice(1,'Race against seat '+rivalSeat,'Race')];
  if(branch)choices.push(choice(2,'Seat '+rivalSeat+' via '+branch,'Side route'));
  return open('opponent','Practice opponents',note+
   ' Your choice stays until you leave. A side route defaults to Race where unavailable.',choices,()=>show('control'));
 }
 if(page==='duel'&&blank&&selected===100){
  return open('duel','Chaos Spiral','Seat 1 rides alone. All other seats form one team. Pass either high wing and cross back in front of House 100.',
   [1,5,100].map((count,i)=>item('grid-'+count,['Course only','One against four','One against 99'][i],
    ()=>{setOpening(count,stake);show('duel');},{pressed:openingSize===count})),()=>show('control'));
 }
 if(page==='opening'&&blank&&selected===1){
  const sizes=[1,5,100],amounts=[0,25,50,75];
  const pick=(size,amount)=>{setOpening(size,amount);show('opening');};
  return open('opening','Jungle practice','The full grid runs 100 native bodies locally. Some rivals carry 75 practice coins. Your wallet stays unchanged.',
   sizes.map((count,i)=>item('grid-'+count,['Solo','Four rivals','All 100 starters'][i],
    ()=>pick(count,stake),{pressed:openingSize===count})).concat(amounts.map(v=>item('stake-'+v,'Bring '+v+' coins',
    ()=>pick(openingSize,v),{pressed:stake===v}))),()=>show('control'));
 }
 if(page==='seat-groups')return open('seat-groups','Starting positions','The selected seat is checked at the signal.',
  Array.from({length:10},(_,i)=>item('seats-'+i,(10*i+1)+'–'+(10*i+10),()=>show('seats',10*i))),()=>show('control'));
 if(page==='seats')return open('seats','Choose a seat','Position for the next practice start.',
  Array.from({length:10},(_,i)=>item('seat-'+(at+i+1),String(at+i+1),()=>{setSlot(at+i+1);show('control');},{pressed:slot===at+i+1})),
  ()=>show('seat-groups'));
 if(['balls','powers','wardrobe','shift','samples','specimen','forms'].includes(page))return wardrobe(page,at,session,open);
 if(page==='missions'){
  const offers=[];
  if(cards){
   for(const [i,c]of cards.offers.entries()){
    const state=cards.cleared.includes(c.id)?'Held':cards.finisher===c.id?'Finisher':'Open';
    const title={jungle:'Jungle',sparkle:'Pair',shadow:'Shadow',wooden:'Wood',tech:'Tech',
     neverbrake:'Rival',crazy:'Crazy',camera:'Film'}[c.key]??c.key;
    const flag=state==='Finisher'?'★':state==='Held'?'✓':'';
    const target=c.target===String(c.level)?'':'   '+c.target;
    const short=(i+1)+flag+' '+pad(c.level)+' '+title;
    offers.push(item('offer-'+i,state+'   '+pad(c.level)+'   '+c.reward+target,()=>show('offer',i),{short}));
   }
   if(cards.sealedBy&&blank){
    offers.push(item('pay','Cash out at '+number(cards.origin),()=>commit('origin')));
    if(r?.phase==='finished'&&cards.origin<100&&!cards.tunnel)
     offers.push(item('higher','Walk to a higher level',()=>show('higher-groups')));
   }
   if(trying&&blank)offers.push(item('free','Leave selection open',()=>{book.cancelSelection();show('missions');}));
  }
  offers.push(item('collection','Practice rewards',()=>show('rewards')));
  offers.push(item('race','Entry and controls',()=>show('control')));
  const status=cards?'★ Finisher    ✓ Held    Origin '+number(cards.origin)+'    Held '+cards.held.length+'    '+(cards.sealedBy?'Win again to collect.':'Complete the finisher and win.'):
   'Win a practice race with at least two earlier venues to see offers. Practice rewards stay in this cabinet session.';
  return open('missions','Secret missions',status+'   '+book.last,offers);
 }
 if(page==='offer'&&cards){
  const c=cards.offers[at],isFinal=cards.finisher===c.id,items=[];
  if(!cards.cleared.includes(c.id)&&blank){
   items.push(item('attempt','Take this mission',()=>commit('offer',c)));
  }
  items.push(item('other','All missions',()=>show('missions')));
  return open('offer-'+at,number(c.level)+' · '+c.reward,[c.method==='draft'?'Draft trial':'Manuscript condition',
    c.text,c.target!==String(c.level)?'Target   '+c.target:'',isFinal?'Win this same race.':'',!blank?'Finish or retire the active entry first.':''].filter(Boolean).join('   '),
    items,()=>show('missions'));
 }
 const higher=v=>v.number>cards.origin&&!isExhibition(v.number);
 if(page==='higher-groups'&&cards){
  const groups=Array.from({length:10},(_,i)=>i).filter(i=>10*i+10>cards.origin);
  const first=i=>model.courses.slice(10*i,10*i+10).find(higher).number;
  return open('higher-groups','Higher cash-out','Walk to a registered position. Taking a tunnel removes this option.',
   groups.map(i=>item('higher-'+i,first(i)+'–'+(10*i+10),()=>show('higher',10*i))),
   ()=>show('missions'));
 }
 if(page==='higher'&&cards)return open('destinations','Walk to a race','The map follows your existing racer.',
  model.courses.slice(at,at+10).filter(higher).map(v=>item('target-'+v.number,number(v.number),()=>walk(v.number))),
  ()=>show('higher-groups'));
 if(page==='rewards'){
  const recent=state.awards.flatMap(v=>v.items).slice(-10);
  return open('rewards','Local collection','Shadow wins '+state.streak.length+' / 100    Film '+book.film.count+
   ' / 30    Camera '+(state.cameraUnlocked?'unlocked':state.cameraFound?'found':'hidden')+'    Cash-outs '+state.awards.length,
   recent.length?recent.map((c,i)=>item('reward-'+i,c.reward+'   '+c.target,()=>show('missions'))):
    [item('unpaid','No paid prizes yet',()=>show('missions'))],()=>show('missions'));
 }
 if(page==='houses'){
  const n=r?.level??selected,board=book.league,home=board.at(n),self=board.summary(book.owner);
  const owner=home?.owner??'Open',placement=self.latest;
  const parts=['This visit only.',number(n),'Title   '+owner,'Last win   '+(board.winner(n)??'None')];
  if(home?.challenge)parts.push('Shared with '+home.residents[1]+'. Direct challenge or agreed trade required.');
  if(heat?.meeting&&!heat.meeting.defended)parts.push('No title change. Defender missing from seat 1.');
  parts.push('MAX! level   '+board.frontier,'Boss   '+(board.boss?.owner??'Open'));
  const here=self.title?number(self.title):self.loser===0?'The Jungle':self.loser?'Shared house '+self.loser:'No title';
  const items=[item('holder','My house   '+here,()=>show('control'))];
  if(self.away)items.push(item('return','On a mission',()=>show('missions')));
  if(placement)items.push(item('payday','Jungle   #'+placement.place+'   '+placement.coins+' coins'+
   (placement.pass?'   Level 2 pass':''),()=>show('rewards')));
  items.push(item('records','World’s Fastest   Practice',()=>show('history')));
  return open('houses','Rat Race · Practice standings',parts.join('   '),items,()=>show('control'));
 }
 if(page==='history'){
  const list=book.shared.records.slice().reverse(),records=list.slice(at,at+8);
  const items=records.map((h,i)=>item('record-'+i,pad(h.level)+'   '+h.owner+'   Seat '+h.number+'   #'+h.place+'   '+(h.ticks/h.hz).toFixed(2)+'s',()=>show('control')));
  if(at)items.push(item('prior','Newer',()=>show('history',at-8)));
  if(at+8<list.length)items.push(item('more','Older',()=>show('history',at+8)));
  if(!items.length)items.push(item('none','No finishes yet',()=>show('control')));
  return open('history','World’s Fastest · Practice','Isolated session. No public records or title changes.',items,()=>show('control'));
 }
 return false;
}
