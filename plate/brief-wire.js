import {replayDigest} from './replay-digest.js';
// Keep the v1 editor schema identifier so existing portable files still open.
// It describes the allowed editor operations, independent of the live map.
const cleanTitle='81f422d73e2a';
const turnId=id=>typeof id==='string' && /^[a-f0-9]{32}$/.test(id);
export const briefBytes=2048;
export const questions=Object.freeze({
  trunk:{text:'How many blocks should the trunk hold?',choices:[[4,'4 blocks'],[5,'5 blocks'],[6,'6 blocks']]},
  priority:{text:'What must depart with the passenger?',choices:[
    ['relief','Food and water'],['repair','Wheel and tape']]}
});
export const goods=Object.freeze(['food','water','tape','wheel','battery','passenger']);
export const cells=Object.freeze(['W','E','N','NW','NE','SW','SE']);
// Keep the reply instructions stable for portable v1 files.
const editRules=[
  '["seconds",N] where N is 30, 45, 60 or 90 as requested, ["carry",4], ["trunk",ANSWER], ["seats",1],',
  '["priority",ANSWER], ["stride",32], ["park","south"], ["racks","near" or "far"].',
  'Each placement has form ["place",ID,BLOCKS,CELL]. Use exactly food, water, tape, wheel, battery, passenger once each.',
  'BLOCKS is an integer from 1 to 4. Tape is 1 and passenger is 4. Required goods must fit and all goods together must not fit.',
  'Use distinct cells W, E, N, NW, NE, SW, SE. Prefer the side requested for the supplies. Do not request credentials, tools, URLs or code.'
].join('\n');
const vocabulary=new Set(('a an and at around ask back battery bay blocks bring build carry choose collect countdown crates '+
  'each east family finite food for four from garage game give help in industrial into items keep limit load loading make me '+
  'one only or passenger passengers people person pick place put rack racks return room seat seats second seconds separate '+
  'shelf shelves slot slots start stow supplies tape the timed to tools trunk up van vehicle walk water west wheel with '+
  'workshop 1 4 30 45 60 90').split(' '));
const exact=(row,props)=>row && typeof row==='object' && !Array.isArray(row) &&
  Object.keys(row).length===props.length && props.every(key=>Object.hasOwn(row,key));
const bad=()=>{throw Error('This draft does not match the approved request.');};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=()=>{throw Error('Use a short game brief without private details or credentials.');};

export function projectBrief(value){
  if(typeof value!=='string'||value.length>420||/[\p{C}]/u.test(value)||
     /(?:api[ _-]?key|access[ _-]?token|auth|bearer|pass(?:word|code)|secret|credential|private[ _-]?key|sk[-_]|:\/\/|@|[a-z0-9_+-]{24,})/i.test(value))fail();
  const input=value.toLowerCase().trim().split(/[\s,.!?;:]+/).filter(Boolean);
  const allowed=input.filter(word=>vocabulary.has(word));
  const text=allowed.join(' ');
  if(allowed.length<4 || !/\b(load|loading|stow|trunk)\b/.test(text) || !/\b(van|vehicle|trunk)\b/.test(text))fail();
  return {text,omitted:input.length-allowed.length};
}

export function readBriefTurn(data){
  if(!exact(data,['format','version','turn','project','base','brief','answers']) ||
     data.format!=='max-studio-brief'||data.version!==1||data.base!==cleanTitle||
     !turnId(data.turn)||!turnId(data.project)||data.turn===data.project||
     projectBrief(data.brief).text!==data.brief||!Array.isArray(data.answers)||data.answers.length>2)bad();
  const answered=new Set();
  const answers=data.answers.map(pair=>{
    if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||!Object.hasOwn(questions,pair[0])||
      answered.has(pair[0])||!questions[pair[0]].choices.some(([choice])=>choice===pair[1]))bad();
    answered.add(pair[0]);return pair.slice();
  });
  return {format:'max-studio-brief',version:1,turn:data.turn,project:data.project,
    base:cleanTitle,brief:data.brief,answers};
}

export function readEdits(turn,edits){
  // Each accepted row represents one editable setting or one placement.
  // Reserve ordering so the displayed diff is exactly the approved program.
  if(turn.answers.length!==2 || !Array.isArray(edits) || edits.length!==8+goods.length)bad();
  const answers=Object.fromEntries(turn.answers);
  const fields=[['seconds',[30,45,60,90]],['carry',[4]],['trunk',[answers.trunk]],['seats',[1]],
    ['priority',[answers.priority]],['stride',[32]],['park',['south']],['racks',['near','far']]];
  const plan={placements:[]},seen=new Set(),used=new Set();
  for(const [i,row] of edits.entries()){
    if(!Array.isArray(row))bad();
    if(i<fields.length){
      const [key,options]=fields[i];
      if(row.length!==2 || row[0]!==key || !options.includes(row[1]))bad();
      plan[key]=row[1];
      continue;
    }
    const [op,id,blocks,cell]=row;
    if(row.length!==4||op!=='place'||!goods.includes(id)||seen.has(id)||!cells.includes(cell)||used.has(cell)||
       !Number.isInteger(blocks)||blocks<1||blocks>4||id==='passenger'&&blocks!==4||id==='tape'&&blocks!==1)bad();
    plan.placements.push({id,blocks,cell});seen.add(id);used.add(cell);
  }
  const duration=turn.brief.match(/\b(30|45|60|90) seconds?\b/g)??[];
  if(duration.some(n=>parseInt(n,10)!==plan.seconds))bad();
  const wanted=plan.priority==='relief'?['food','water']:['wheel','tape'];
  const weight=items=>items.reduce((sum,item)=>sum+item.blocks,0);
  if(weight(plan.placements.filter(p=>wanted.includes(p.id)))>plan.trunk ||
     weight(plan.placements.filter(p=>p.id!=='passenger'))<=plan.trunk)bad();
  return {...plan,wanted};
}

export function readBriefReply(reply,turn){
  if(reply?.turn!==turn.turn)bad();
  if(!exact(reply,['turn','edits']))bad();
  readEdits(turn,reply.edits);
  return {turn:turn.turn,edits:reply.edits.map(row=>row.slice())};
}

// Files carry no live project or session identity. The public 128-bit digest
// pairs a draft with the same brief and choices across independent visits.
const replyRules='Return only {"turn":"<copy turn>","edits":[...]}. Use both answers. Relief requires food and water. '+
  'Repair requires wheel and tape. Include one passenger. Give these eight pairs in order, then six placements.\n'+editRules;
export function prepareBriefFile({brief,answers},project){
  const spec={format:'max-studio-brief-file',version:1,base:cleanTitle,brief,answers};
  const turn=replayDigest(JSON.stringify(spec)).slice(0,32);
  const request=readBriefTurn({...spec,format:'max-studio-brief',turn,project});
  if(request.answers.length!==2)bad();
  return {request,file:{...spec,turn,reply:replyRules}};
}
function fileData(text){
  if(typeof text!=='string'||text.length>briefBytes||new TextEncoder().encode(text).length>briefBytes)bad();
  const data=JSON.parse(text);
  // Both records are flat, with arrays for rows. One colon per member
  // outside quoted JSON strings also rejects duplicate or hidden fields.
  if(!data||typeof data!=='object'||Array.isArray(data)||
    text.replace(/"(?:\\.|[^"\\])*"/g,'').split(':').length!==Object.keys(data).length+1)bad();
  return data;
}
export function readBriefFile(text,project){
  const data=fileData(text),bound=prepareBriefFile(data,project);
  const keys=Object.keys(bound.file);
  if(!exact(data,keys)||keys.some(key=>!same(data[key],bound.file[key])))bad();
  return bound;
}
export function readDraftFile(text,turn){
  const data=fileData(text);
  if(!exact(data,['turn','edits']))bad();
  return readBriefReply(data,turn);
}

// The local layout uses the same validation and review as a returned file.
export function localDraft(turn){
  const {brief,answers}=turn;
  const {trunk,priority}=Object.fromEntries(answers);
  const seconds=Number(brief.match(/\b(30|45|60|90) seconds?\b/)?.[1]??60);
  const east=/\beast\b/.test(brief);
  const supplies=priority==='relief'?['food','water','wheel','tape']:['wheel','tape','food','water'];
  const objects=['passenger',...supplies,'battery'];
  const blocks={food:2,water:1,wheel:3,tape:1,battery:2,passenger:4};
  const cells=east?['W','E','N','NW','SW','NE']:['E','W','N','NE','SE','NW'];
  return readBriefReply({turn:turn.turn,edits:[['seconds',seconds],['carry',4],['trunk',trunk],['seats',1],['priority',priority],
    ['stride',32],['park','south'],['racks',east?'far':'near'],
    ...objects.map((id,i)=>['place',id,blocks[id],cells[i]])]},turn);
}
