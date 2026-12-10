import { bankFromDrag, eyeHeading, turnEye } from '../plate/avatar-eye.js';
import { BASIS_SCALE, MAX_GRAVY_EVENTS } from './gravy-core.js';

export function createFoundationInput(canvas, scene, canPlay, mouseTurn) {
  const holds = new Map(), contacts = new Map();
  let events = [], pinch = null;
  function hold(action, source, down) {
    const sources = holds.get(action) || new Set();
    const wasDown = sources.size > 0;
    if (down) sources.add(source);
    else sources.delete(source);
    if (sources.size) holds.set(action, sources);
    else holds.delete(action);
    if (wasDown !== (sources.size > 0)) events.push({action, down:sources.size > 0});
  }
  function analog(x, z) {
    const length = Math.hypot(x, z);
    const strength = Math.round(Math.min(1, length) * BASIS_SCALE);
    const stick = strength ? {x:Math.round(x * BASIS_SCALE / length),
      z:Math.round(z * BASIS_SCALE / length), strength} : null;
    // Many pointer samples may arrive between ticks. Only the last contiguous
    // stick sample reaches the vote; retain intervening button edges in order.
    if (events.at(-1)?.action === 'stick') events.pop();
    events.push({action:'stick', stick});
  }
  function clear() {
    for (const id of contacts.keys()) {
      if (canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
    }
    contacts.clear();
    pinch = null;
    holds.clear();
    events = [];
  }
  function packet(tick) {
    const heading = eyeHeading(scene.eye);
    const basis = {rightX:-Math.round(Math.cos(heading) * BASIS_SCALE),
      rightZ:Math.round(Math.sin(heading) * BASIS_SCALE), invertedPitch:Math.cos(scene.eye.lookPitch) < 0};
    return {tick, basis, events:events.splice(0, MAX_GRAVY_EVENTS)};
  }
  const span = () => {
    const [a, b] = contacts.values();
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  };
  function setPinch() {
    pinch = contacts.size >= 2 ? {span:span(), zoom:scene.lens.zoom} : null;
  }
  canvas.addEventListener('pointerdown', event => {
    if (!canPlay() || ![0, 2].includes(event.button) || contacts.has(event.pointerId)) return;
    const x = event.clientX, y = event.clientY;
    contacts.set(event.pointerId, {x, y, startX:x, startY:y, dragged:false});
    if (contacts.size >= 2) {
      for (const contact of contacts.values()) contact.dragged = true;
      setPinch();
    }
    canvas.focus({preventScroll:true});
    try { canvas.setPointerCapture(event.pointerId); } catch { /* Shell-relayed pointer. */ }
  });
  canvas.addEventListener('pointermove', event => {
    const contact = contacts.get(event.pointerId);
    if (!contact || !canPlay()) return;
    let dx = event.clientX - contact.x, dy = event.clientY - contact.y;
    contact.x = event.clientX; contact.y = event.clientY;
    if (pinch) {
      scene.lens.setZoom(pinch.zoom * span() / pinch.span);
      return;
    }
    if (!contact.dragged) {
      dx = contact.x - contact.startX; dy = contact.y - contact.startY;
      if (Math.hypot(dx, dy) < 6) return;
      contact.dragged = true;
    }
    if (event.shiftKey) {
      turnEye(scene.eye, 0, 0, bankFromDrag(canvas, scene.anchor(), contact.x, contact.y, dx, dy));
    } else {
      turnEye(scene.eye, dx * (event.pointerType === 'mouse' ? mouseTurn() : 1), dy);
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => { if (contacts.delete(event.pointerId)) setPinch(); });
  }
  canvas.addEventListener('contextmenu', event => { if (canPlay()) event.preventDefault(); });
  canvas.addEventListener('wheel', event => {
    if (!canPlay()) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
    scene.lens.setZoom(scene.lens.zoom * Math.exp(Math.max(-2, Math.min(2, -event.deltaY * unit * .0018))));
  }, {passive:false});
  return {hold, analog, clear, packet};
}
