import {createVoidStars, dataVoid, starOutline, voidTints} from './world-stars.js';

// Columns are presentation ms, border width, height, ink, word tails,
// squeeze, glyph height, ink, stars, confirmation and centering. Integer
// percentages except for the single confirmation flag.
// No reads from the World clock and no writes to the simulation.
export const immersionFrames = Object.freeze([
  [  0, 100,100,100,100,  0,100,100,  0, 0,  0],
  [ 32,  98, 84,100, 72,  0,100,100, 24, 0,  0],
  [ 64,  91, 64,100, 41,  0,100,100, 52, 0,  0],
  [ 96,  82, 52, 86, 14,  0,100,100, 78, 0,  0],
  [128,  70, 34, 70,  0,  0,100,100,100, 0,  0],
  [160,  54, 13, 56,  0, 23, 84,100,100, 0,  6],
  [192,  35,  4, 85,  0, 53, 76,100,100, 0, 28],
  [224,  17,  5, 90,  0, 81, 88,100,100, 0, 61],
  [256,   8,  2,100,  0,101, 96,100,100, 0, 96],
  [288,  14,  6, 64,  0, 98,110,100,100, 0, 92],
  [320,   7,  2,  0,  0,100,100,100,100, 1,100],
  [352,   3,  1,  0,  0,100,100,100,100, 0,100],
  [384,   1,  1,  0,  0,100, 64, 70,100, 0,100],
  [416,   1,  1,  0,  0,100, 25, 36,100, 0,100],
  [448,   1,  1,  0,  0,100,  1,  0,100, 0,100]
].map(Object.freeze));

const duration = immersionFrames.at(-1)[0];
const sample = createVoidStars();

// A single, still sample of the existing sky. No second renderer or scene.
export function paintVoidStars(canvas,width=innerWidth,height=innerHeight) {
  const w = canvas.width = width, h = canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const ink = n => '#'+n.toString(16).padStart(6, '0');
  ctx.fillStyle = ink(dataVoid.exterior);
  ctx.fillRect(0, 0, w, h);
  for (const star of sample.sample({x:0,y:0,z:0}, null)) {
    if (star.z >= 0) continue;
    ctx.fillStyle = ink(voidTints[star.ink]);
    const radius = star.ink === 1 ? 1 : .5;
    const x = Math.round((1+star.x)*w/2)+radius, y = Math.round((1-star.y)*h/2)+radius;
    const outline = starOutline(star.ink);
    ctx.beginPath();
    ctx.moveTo(x+outline[0][0]*radius,y+outline[0][1]*radius);
    for (let i=1;i<outline.length;i++) ctx.lineTo(x+outline[i][0]*radius,y+outline[i][1]*radius);
    ctx.closePath();
    ctx.fill();
  }
}

// A single short, low-amplitude click at the two-letter flash. Never
// unlock audio on a restored navigation, automatic entry or reduced motion.
function confirmation() {
  if (!navigator.userActivation?.isActive || !window.AudioContext) return;
  let sound;
  const dispose = () => { if (sound?.state !== 'closed') sound?.close().catch(() => {}); };
  try {
    sound = new AudioContext();
    const tap = sound.createBufferSource();
    const pcm = sound.createBuffer(1, Math.round(sound.sampleRate*.009), sound.sampleRate);
    const data = pcm.getChannelData(0);
    for (let i=0; i<data.length; i++)
      data[i] = (i*1600%sound.sampleRate < sound.sampleRate/2 ? .035 : -.035)*(1-i/data.length);
    tap.buffer = pcm;
    tap.connect(sound.destination);
    tap.onended = dispose;
    tap.start(sound.currentTime + immersionFrames.find(row => row[9])[0]/1000);
    return dispose;
  } catch { dispose(); }
}

export function playImmersion(button) {
  const sky = document.getElementById('entry-sky');
  const signal = document.getElementById('entry-signal');
  if (!sky || !signal || !button || button.hasAttribute('data-entering')) return;
  const label = button.textContent;
  const animations = [];
  let closed = false, disconnect;
  function close() {
    closed = true;
    disconnect?.();
    for (const animation of animations) animation.cancel();
    button.textContent = label;
    button.removeAttribute('data-entering');
    button.removeAttribute('aria-busy');
    sky.hidden = signal.hidden = true;
    sky.width = sky.height = 0;
  }
  try {
    paintVoidStars(sky);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const middle = rect => rect.left + rect.width/2;
    const rect = button.getBoundingClientRect();
    const center = middle(rect);
    const ink = getComputedStyle(button).color;
    button.setAttribute('data-entering', reduced ? 'still' : 'moving');
    button.setAttribute('aria-busy','true');
    sky.hidden = false;
    if (reduced) {
      signal.hidden = false;
      return {close};
    }
    // Keep the original plain button until activation. A narrow screen
    // may wrap at the spaces, so align the two initials on both axes.
    button.innerHTML = '<span class="entry-frame" aria-hidden="true"></span>' +
      '<span class="entry-tail">//</span> ' +
      '<span class="entry-word"><span class="entry-initial">I</span><span class="entry-tail">NITIATE</span></span> ' +
      '<span class="entry-word"><span class="entry-initial">I</span><span class="entry-tail">MMERSION</span></span> ' +
      '<span class="entry-tail">//</span>';
    const initials = button.querySelectorAll('.entry-initial');
    function channel(element, value) {
      const frames = immersionFrames.map(frame => ({
        offset:frame[0]/duration, easing:'steps(1, end)', ...value(frame)
      }));
      const animation = element.animate(frames, {duration, fill:'both'});
      animations.push(animation);
    }
    channel(sky, f => ({opacity:f[8]/100}));
    channel(button.querySelector('.entry-frame'), f => ({
      transform:'scale('+f[1]/100+','+f[2]/100+')', opacity:f[3]/100
    }));
    for (const tail of button.querySelectorAll('.entry-tail')) {
      channel(tail, f => ({opacity:f[4]/100}));
    }
    // Close the gap about the midpoint of the two original capitals first.
    // Center the pair separately so both letters move even on a symmetric font.
    const boxes = Array.from(initials, glyph => glyph.getBoundingClientRect());
    const midpoint = (middle(boxes[0])+middle(boxes[1]))/2;
    const recenter = center-midpoint;
    initials.forEach((glyph, i) => {
      const travel = midpoint - middle(boxes[i]) + (i-.5)*boxes[i].width;
      const rise = rect.top + rect.height/2 - boxes[i].top - boxes[i].height/2;
      channel(glyph, f => ({
        transform:'translateX('+Math.round((travel*f[5]+recenter*f[10])/100)+'px) ' +
          'translateY('+Math.round(rise*f[5]/100)+'px) scaleY('+f[6]/100+')',
        opacity:f[7]/100, color:f[9] ? '#fff' : ink,
        textShadow:f[9] ? '0 0 5px #63fff9' : 'none'
      }));
    });
    disconnect = confirmation();
    // Web Animations steps keep the squeeze independent of a busy module
    // loader. A suspended document must never hold a completed mount open.
    const beat = Promise.race([
      animations[0].finished.catch(() => {}),
      new Promise(done => setTimeout(done, duration+48))
    ]).then(() => { if (!closed) signal.hidden = false; });
    return {beat,close};
  } catch {
    close();
  }
}
