import {textMeApp} from './textme-commands.js';
import {traversalApp} from './traversal-commands.js';
import {openQStarGroups} from './qstar-group-commands.js';
import {patrolCommands} from './patrol-drafts.js';
import {custodyArchive} from './custody-archive.js';
const item = (id, label, run) => ({id, label, run});
const titleFor = {pickup:'Q-Star', patrol:'Download Patrol', custody:'Dire Custody'};
const keywordsFor = {pickup:['pickup','q-star','task'], patrol:['patrol','observation','request'], custody:['custody','delivery','handoff']};

function workApp(ctx, category) {
  const title = titleFor[category];
  const send = packet => ctx.world.workRecord({...packet, category});
  let patrol, custody;
  const notebook = () => patrol ??= patrolCommands(ctx,{send,open,list});
  const archive = () => custody ??= custodyArchive(ctx,list);
  function retry(message, action, back) {
    ctx.show({id:category+'-retry', title, description:message,
      items:[item('retry','Retry', action)], back});
  }
  function currentSession(scope) {
    if (category === 'pickup' || (ctx.world.live() && scope === ctx.world.plateScope)) return true;
    ctx.toast('The shared World session changed. Reopen the record.');
    return false;
  }
  async function transition(packet, back, scope) {
    if (!currentSession(scope)) return;
    const active = ctx.currentVisit();
    try {
      const {record} = await send(packet);
      if (active() && currentSession(scope)) detail(record);
    } catch (error) {
      if (!active() || !currentSession(scope)) return;
      if (error.status === 409) retry(error.message, () => open(packet.id), back);
      else retry(error.message, () => transition(packet, back, scope), back);
    }
  }
  function create() {
    if (category === 'patrol') return notebook().begin('create');
    const id = crypto.randomUUID(), scope = ctx.world.plateScope;
    function name(value = '') {
      ctx.edit(category === 'custody' ? 'Person or payload for delivery' : category === 'pickup' ? 'Pickup task' : 'Requested observation or work', value,
        title => place(title.trim()), list);
    }
    function place(title) {
      if (!title || title.length > 120) { ctx.toast('Enter a request of 1–120 characters.'); return name(title); }
      ctx.edit(category === 'custody' ? 'Delivery destination' : 'Pickup or observation place', '', async location => {
        const packet={op:'create', id, title, location};
        if (category !== 'custody') return transition(packet,list);
        if (!currentSession(scope)) return;
        const active = ctx.currentVisit();
        const {contacts}=await send({op:'contacts'});
        if (!active() || !currentSession(scope)) return;
        ctx.show({id:'custody-recipients',title:'Receiving participant', description:contacts.length ? '' : 'The intended recipient must connect to the shared World.',
          items:contacts.map(person=>item(person.id,person.name,()=>transition({...packet,recipientSeat:person.id},list,scope))),
          back:()=>place(title)});
      }, () => name(title));
    }
    name();
  }
  async function open(id) {
    const active = ctx.currentVisit();
    try {
      const {record} = await send({op:'open', id});
      if (active()) detail(record);
    } catch (error) { if (active()) retry(error.message, () => open(id), list); }
  }
  function detail(record) {
    const actions = [];
    const pageId=category+'-record-'+record.id, scope=ctx.world.plateScope;
    const back = () => open(record.id);
    const change = (op, note = '') => transition({op, id:record.id, revision:record.revision,
      requestId:crypto.randomUUID(), note}, back, scope);
    if (category === 'custody') {
      if (record.status === 'open' && !record.creator && !record.recipient) actions.push(item('accept','Accept delivery obligation', () => change('accept')));
      if (record.status === 'accepted' && record.owner) actions.push(item('pickup','Confirm intact pickup',
        () => ctx.edit('Actual pickup evidence', '', note => change('pickup',note), back)));
      if (record.status === 'in transit' && record.recipient) actions.push(item('receive','Confirm intact delivery',
        () => ctx.edit('Actual receipt evidence', '', note => change('receive',note), back)));
      actions.push(archive().retain(record));
    } else if (record.status === 'open') actions.push(item('accept','Accept request', () => change('accept')));
    else if (category === 'patrol' && record.owner && record.status !== 'complete') {
      actions.push(item('progress','Draft progress report',() => notebook().begin('progress',record)),
        item('complete','Draft completion report',() => notebook().begin('complete',record)));
    }
    else if (record.owner && record.status !== 'complete') {
      actions.push(item('progress','Report progress', () => ctx.edit('Observed progress', '', note => change('progress', note), back)),
        item('complete', category === 'pickup' ? 'Confirm pickup result' : 'Submit evidence and complete',
          () => ctx.edit('Actual result or observed evidence', '', note => change('complete', note), back)));
    }
    actions.push(item('refresh','Refresh record', back));
    const lines = [record.location, 'Requested by ' + record.creatorName, 'Status · ' + record.status];
    if (record.ownerName) lines.push('Assigned to ' + record.ownerName);
    if (record.recipientName) lines.push('Recipient · ' + record.recipientName);
    for (const event of record.history) lines.push(new Date(event.at).toLocaleString() + ' · ' + event.name + ' · ' +
      (event.op === 'accept' ? 'Accepted' : event.op + ' · ' + event.note));
    let timer;
    function checkAgain(){
      timer=setTimeout(async()=>{
        if(!active())return;
        try {
          const next=(await send({op:'open',id:record.id})).record;
          if(!active())return;
          if(next.revision!==record.revision){detail(next);return;}
        }catch(error){
          if(!active())return;
          ctx.toast(error.message);
          return;
        }
        checkAgain();
      },5000);
    }
    ctx.show({id:pageId, title:record.title, description:lines.join('\n'), items:actions, back:list,onClose:()=>clearTimeout(timer)});
    const active = ctx.currentVisit();
    checkAgain();
  }
  async function list(after = null) {
    const local = [];
    if (category === 'patrol') local.push(item('new','Draft a request',create),
      item('drafts','Patrol drafts and submitted notes',() => notebook().drafts()));
    if (category === 'custody') local.push(item('archive','Saved handoffs',() => archive().browse()));
    function available(message) {
      const items = [...local,item('refresh','Refresh records',() => list(after))];
      if (ctx.openConnection) items.push(item('connect','Connect to shared World',() => ctx.openConnection(() => list())));
      ctx.show({id:category,title,description:message,items,back:ctx.back});
    }
    if (!ctx.world.live()) {
      if (!local.length && ctx.openConnection) return ctx.openConnection(()=>list(after));
      return available('Offline · shared records unavailable.');
    }
    if (local.length) available('Checking shared records…');
    const active = ctx.currentVisit();
    try {
      const page = await send({op:'list',after});
      if (active()) showRecords(page,after,category === 'patrol' ? local : [item('new','Create request',create),...local]);
    } catch (error) {
      if (!active()) return;
      if (local.length) available(error.message);
      else retry(error.message, () => list(after), ctx.back);
    }
  }
  function showRecords(page,after,local) {
    const actions = [...local, item('refresh','Refresh records', () => list(after))];
    for (const record of page.records) actions.push(item('record-'+record.id, record.title + ' · ' + record.status, () => open(record.id)));
    if (page.after) actions.push(item('more','Next records', () => list(page.after)));
    ctx.show({id:category, title, description:page.records.length ? '' : 'No records at this place.', items:actions, back:after ? () => list() : ctx.back});
  }
  return {...item(category, title, () => list()), keywords:keywordsFor[category]};
}

export function workRecordApps(ctx) {
  const pickup=workApp(ctx,'pickup');
  return [{...pickup,run:()=>openQStarGroups(ctx,pickup.run)},workApp(ctx,'patrol'),workApp(ctx,'custody'),traversalApp(ctx),textMeApp(ctx)];
}
