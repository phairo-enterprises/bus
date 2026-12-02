// This client only samples published positions. It never creates a player seat.
export function createRaceViewer(present, readFeed, browser = globalThis) {
  let session = null;
  let timer = null;
  let pending = null;

  function cancel() {
    browser.clearTimeout(timer);
    timer = null;
    if (pending) pending.abort();
    pending = null;
  }

  function validFeed(feed) {
    const point = p => p && Number.isSafeInteger(p.x) && Number.isSafeInteger(p.z);
    return feed?.version === 1 && feed.room === 'rat' &&
      point(feed.landmarks?.start) && point(feed.landmarks?.finish) &&
      Number.isSafeInteger(feed.population) && feed.population >= 0 && feed.population <= 100 &&
      Array.isArray(feed.racers) && feed.racers.length === feed.population &&
      feed.racers.every((r, i) => point(r) && Number.isSafeInteger(r.y) &&
        typeof r.id === 'string' && typeof r.name === 'string' && r.name.length<=160 && r.rank === i + 1 &&
        Number.isInteger(r.gate) && r.gate>=0 && r.gate<=3 &&
        ['front','middle','back'].includes(r.band) && Number.isSafeInteger(r.sampledTick));
  }

  async function poll(view) {
    if (view !== session || browser.document.hidden || pending) return;
    const controller = new AbortController();
    pending = controller;
    const timeout = browser.setTimeout(() => controller.abort(), 5000);
    try {
      const feed = await readFeed(controller.signal);
      if (!validFeed(feed)) throw Error();
      if (session !== view || pending !== controller) return;
      view.frame = feed;
      view.status = 'ready';
      view.delay = Number.isSafeInteger(feed.pollAfterMs) ? Math.max(500, Math.min(30000,feed.pollAfterMs)) : 1000;
    } catch {
      if (session !== view || pending !== controller) return;
      view.frame = null;
      view.status = 'unavailable';
      view.delay = Math.min(30000,Math.max(2000,view.delay * 2));
    } finally {
      browser.clearTimeout(timeout);
      if (session === view && pending === controller) {
        pending = null;
        present(view);
        timer = browser.setTimeout(() => poll(view), view.delay);
      }
    }
  }

  return {
    get state() { return session; },
    start() {
      if (session) return;
      session = {camera:'start',frame:null,status:'loading',delay:500};
      present(session);
      void poll(session);
    },
    selectCamera(camera) {
      if (!session || !['start','finish'].includes(camera)) return;
      session.camera = camera;
      present(session);
    },
    visibilityChanged() {
      if (!session) return;
      cancel();
      if (browser.document.hidden) {
        session.frame = null;
        session.status = 'loading';
      } else {
        present(session);
        void poll(session);
      }
    },
    stop() {
      if (!session) return;
      session = null;
      cancel();
      present(null);
    }
  };
}
