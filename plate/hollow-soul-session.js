const api = '/guest/api/hollow-soul/';
const admissionLock = 'hollow-soul:' + api + 'session';

export async function fetchGuestJournal(){
  const response=await fetch(api+'journal',{method:'POST',mode:'same-origin',credentials:'same-origin',
    cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:'{}'});
  if(!response.ok)throw Object.assign(Error(response.status===401?'Open your existing guest journal first.':
    'The installed guest library could not export this journal.'),{status:response.status,cabinetMessage:true});
  return response;
}

// The guest host owns the HTTP-only save cookie. Keep the transport in the
// arcade release so an unavailable guest host cannot strand a module import.
export function createHollowSoulSession({send = globalThis.fetch.bind(globalThis),
  requestId = () => crypto.randomUUID(), locks = globalThis.navigator?.locks} = {}) {
  let campaign = null, pending = null;

  async function post(path, body) {
    const response = await send(api + path, {
      method:'POST', mode:'same-origin', credentials:'same-origin', cache:'no-store', redirect:'error',
      headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
    });
    if (!response.ok) throw Object.assign(new Error('Campaign request failed'), {status:response.status});
    const {campaign:next} = await response.json();
    if (!Number.isSafeInteger(next?.revision) || !next.avatar) throw Error('Missing campaign view');
    campaign = next;
    pending = null;
    return campaign;
  }

  function open() {
    const read = () => post('session', {});
    // Two new tabs must finish admission in order so the second sends the
    // cookie assigned to the first. The standalone guest uses this lock too.
    return !campaign && locks ? locks.request(admissionLock, read) : read();
  }

  function input(action) {
    if (!campaign || pending) throw Error('Campaign is awaiting confirmation');
    pending = {action, revision:campaign.revision, requestId:requestId()};
    return post('input', pending);
  }

  return {open, input, retry:() => pending ? post('input', pending) : open()};
}
