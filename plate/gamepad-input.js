// A visible game window can keep painting after another window takes focus.
export function createFocusedGamepadReader(doc, sample) {
  const focused = () => !doc.hidden && doc.hasFocus();
  const heldOnReturn = new Set();
  let needsBaseline = !focused();

  function read() {
    if (!focused()) {
      needsBaseline = true;
      return null;
    }
    const keys = sample();
    if (needsBaseline) {
      heldOnReturn.clear();
      for (const [action, down] of Object.entries(keys ?? {})) {
        if (down) heldOnReturn.add(action);
      }
      needsBaseline = false;
    }
    if (!keys) {
      heldOnReturn.clear();
      return null;
    }
    for (const action of heldOnReturn) {
      if (!keys[action]) heldOnReturn.delete(action);
      keys[action] = false;
    }
    return keys;
  }

  const suspend = () => { needsBaseline = true; };
  const resume = () => { if (needsBaseline && focused()) read(); };
  doc.defaultView.addEventListener('blur', suspend);
  doc.defaultView.addEventListener('focus', resume);
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) suspend(); else resume(); });
  return read;
}
