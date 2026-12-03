const api = '/guest/api/hollow-soul/';
const sessionLock = 'hollow-soul:/guest/api/hollow-soul/session';

// Both the courtyard and the full cabinet open the same first-party guest seat.
// Load the cabinet transport only when a player enters Hollow Soul.
export function createHollowSoulGuestClient() {
  let transport;
  let active = null;
  let opening = null;

  function loadTransport() {
    if (!transport) {
      transport = import('/guest/plate/hollow-soul.js')
        .then(({createCampaignClient}) => createCampaignClient(
          globalThis.fetch.bind(globalThis), () => crypto.randomUUID(),
          () => ({api, headers: {}}), sessionLock
        ))
        .catch(error => {
          transport = null;
          throw error;
        });
    }
    return transport;
  }

  function open() {
    if (opening) return opening;
    // A request sent just before exit may have committed even if its response
    // was lost. Ask for the journal after that request succeeds or fails.
    const settled = active ? active.catch(() => {}) : Promise.resolve();
    opening = settled.then(loadTransport).then(client => client.open())
      .finally(() => { opening = null; });
    return opening;
  }

  function submit(method, ...args) {
    if (active || opening) return Promise.reject(new Error('A campaign request is already in progress.'));
    active = loadTransport().then(client => client[method](...args))
      .finally(() => { active = null; });
    return active;
  }

  return {
    // Each method resolves to the server's campaign projection itself.
    // Opening again reconciles a stale revision or returns to an existing seat.
    open,
    input(action) { return submit('input', action); },
    // A failed input keeps its original request ID and revision for this retry.
    retry() { return submit('retry'); }
  };
}
