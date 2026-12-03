// The guest campaign owns position, eligibility, dialogue and saves. The MAX
// scene reads its accepted projection and sends a single named input back.
const forecourt = 'starter:K0';
const approach = 'starter:K10';
const direction = new Map([
  ['north','north'], ['arrowup','north'], ['forward','north'], ['up','north'], ['w','north'],
  ['south','south'], ['arrowdown','south'], ['backward','south'], ['down','south'], ['s','south'],
  ['east','east'], ['arrowright','east'], ['right','east'], ['d','east'],
  ['west','west'], ['arrowleft','west'], ['left','west'], ['a','west']
]);
const point = value => value && Number.isFinite(value.x) && Number.isFinite(value.y);

function controls(view) {
  const actions = new Map();
  for (const [kind, items] of [['offer',view.offers],['guide',view.guides]]) {
    for (const option of items ?? []) {
      if (typeof option.action !== 'string' || typeof option.label !== 'string' || actions.has(option.action)) continue;
      actions.set(option.action,{action:option.action,label:option.label,kind});
    }
  }
  return [...actions.values()];
}

function primaryAction(view, actions) {
  const available = id => actions.some(option => option.action === id);
  if (view.room === approach) {
    return ['cross-starter:K10:from','walk-to-mill-verge','approach-starter:K10:from','cross-starter:K10:to']
      .find(available) ?? null;
  }
  // The native opening also offers the threshold behind the visitor. On a
  // fresh entry the useful first interaction is the notice in front of them.
  if (!view.boardRead) {
    if (available('board')) return 'board';
    if (available('walk-board')) return 'walk-board';
  }
  if (!view.metBrin) {
    if (available('brin')) return 'brin';
    if (available('walk-brin')) return 'walk-brin';
  }
  if (view.chooseByName) return null;
  return actions.find(option => option.kind === 'offer')?.action ?? null;
}

function dialogueLines(record) {
  return (record?.lines ?? []).filter(line => typeof line?.text === 'string')
    .map(line => ({speaker:line.speaker ?? '',text:line.text}));
}

const forecourtRecordTitles = new Map([
  ['READ_KILNREACH_BOARD','Kilnreach board'],
  ['ASK_BRIN','Brin']
]);
function forecourtJournal(view) {
  return (view.records ?? []).filter(record => forecourtRecordTitles.has(record.id))
    .map(record => ({
      id:record.id, title:record.label || record.title || forecourtRecordTitles.get(record.id),
      revision:record.revision, actorId:record.actorId, actionId:record.actionId,
      lines:dialogueLines(record)
    }));
}

export function projectHollowSoul(campaign) {
  const view = campaign?.campaign ?? campaign;
  const room = view?.room ?? null;
  const roomLabel = view?.roomLabel ?? 'Hollow Soul';
  const revision = view?.revision;
  const bounds = view?.bounds;
  const supported = (room === forecourt || room === approach) && Number.isSafeInteger(revision) && revision >= 0 &&
    point(view.avatar) && bounds && [bounds.minX,bounds.maxX,bounds.minY,bounds.maxY].every(Number.isFinite) &&
    bounds.maxX > bounds.minX && bounds.maxY > bounds.minY;
  if (!supported) return {supported:false,room,roomLabel,revision,avatar:null,landmarks:[],
    actions:[],primaryAction:null,description:room ? 'Continue in '+roomLabel+'.' : '',dialogue:[],journal:[]};

  const actions = controls(view);
  const scene = {
    supported:true, room, roomLabel, revision, actorId:view.actorId,
    avatar:{x:view.avatar.x,y:view.avatar.y,facing:view.avatar.facing},
    bounds:{minX:bounds.minX,maxX:bounds.maxX,minY:bounds.minY,maxY:bounds.maxY},
    landmarks:(view.landmarks ?? []).filter(point).map(({id,label,x,y}) => ({id,label,x,y})),
    actions, primaryAction:primaryAction(view,actions),
    boardRead:view.boardRead === true, metBrin:view.metBrin === true,
    dialogue:dialogueLines(view.conversation ?? view.records?.at(-1)),
    journal:forecourtJournal(view),
    description:view.nextChapter ?? view.chapter?.current ?? (room === approach ? 'Follow the approach to Mill Verge.' : !view.boardRead ? 'Read the work notice.' :
      !view.metBrin ? 'Speak to Brin by the packing yard.' : 'Brin has pointed you toward Measure Gate.')
  };
  return scene;
}

export function actionForInput(scene, input) {
  if (!scene?.supported || typeof input !== 'string') return null;
  const key = input.toLowerCase();
  if (direction.has(key)) return direction.get(key);
  if (key === 'interact' || key === 'enter' || key === 'use') return scene.primaryAction;
  return scene.actions.some(option => option.action === input) ? input : null;
}
