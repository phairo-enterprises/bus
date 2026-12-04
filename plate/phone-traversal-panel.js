import {lookupDriveAnchor, maxPhoneFileBytes, readPhoneTraversal} from './phone-traversal.js';
import {listTrailSegments,readTrailSamples} from './comma-trail-store.js';

let currentPhoneImport=null;

function el(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}
function field(title, input) {
  const node = el('label', title);
  node.className = 'field-label';
  node.append(input);
  return node;
}
function control(text) {
  const button = el('button', text);
  button.type = 'button';
  button.className = 'panel-option';
  return button;
}
const metres = mm => (mm / 1000).toLocaleString(undefined, {maximumFractionDigits: 2}) + ' m';

function drawCourse(legs, canvas) {
  const background = el('canvas');
  background.width = canvas.width;
  background.height = canvas.height;
  const g = background.getContext('2d');
  if (!g) return () => {};
  g.fillStyle = '#111927';
  g.fillRect(0, 0, background.width, background.height);
  let minX = 0, maxX = 0, minZ = 0, maxZ = 0;
  for (const leg of legs) {
    for (const [x,z] of [[leg.xMm,leg.zMm],[leg.xMm+(leg.dxMm??0),leg.zMm+(leg.dzMm??0)]]) {
      minX = Math.min(minX,x); maxX = Math.max(maxX,x);
      minZ = Math.min(minZ,z); maxZ = Math.max(maxZ,z);
    }
  }
  const scale = Math.min((canvas.width-24)/Math.max(1,maxX-minX), (canvas.height-24)/Math.max(1,maxZ-minZ));
  const px = x => canvas.width/2 + (x-(minX+maxX)/2)*scale;
  const pz = z => canvas.height/2 + (z-(minZ+maxZ)/2)*scale;
  g.lineWidth = 2;
  g.strokeStyle = '#71e1ca';
  g.beginPath();
  for (const leg of legs) {
    if (leg.skip) continue;
    g.moveTo(px(leg.xMm),pz(leg.zMm));
    g.lineTo(px(leg.xMm+leg.dxMm),pz(leg.zMm+leg.dzMm));
  }
  g.stroke();
  const ctx = canvas.getContext('2d');
  return (leg, elapsed) => {
    if (!ctx) return;
    ctx.drawImage(background,0,0);
    if (!leg || leg.skip) return;
    const fraction = Math.min(leg.ticks,Math.floor(elapsed*leg.ticks/(leg.end-leg.t)))/leg.ticks;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px(leg.xMm+leg.dxMm*fraction),pz(leg.zMm+leg.dzMm*fraction),4,0,2*Math.PI);
    ctx.fill();
  };
}

export function createPhoneTraversalPanel() {
  const section = el('details'), file = el('input'), load = control('Open phone traversal'), status = el('p');
  const output = el('section');
  section.append(el('summary','Android walking and running'));
  status.setAttribute('role','status');
  file.type = 'file'; file.accept = '.json,application/json';
  const recorder = el('a','Download MAX Traversal for Android');
  recorder.href = 'https://github.com/phairo-enterprises/bus/releases/download/android-traversal-12b81a58341ea5f4ccee18d0f67fb78d37cb241d/MAX-Traversal.apk';
  section.append(recorder,field('Derived phone traversal', file),load,status,output);
  let cancelPlayback = () => {};

  function show(data) {
    const segment = el('input'), seek = el('input'), play = control('Play segment');
    const canvas = el('canvas'), summary = el('p'), sample = el('p');
    segment.type = 'number'; segment.min = '1'; segment.max = String(data.segments.length); segment.value = '1';
    seek.type = 'range'; seek.step = '1';
    canvas.width = 580; canvas.height = 240; canvas.style.width = '100%'; canvas.style.height = 'auto';
    canvas.setAttribute('aria-label','Local level-surface replay of Plate Runner inputs, north up');
    output.replaceChildren(field('Segment of '+data.segments.length,segment),summary,canvas,
      field('Playback time',seek),play,sample);
    let legs = [], render = () => {}, frame = 0;
    cancelPlayback = () => {cancelAnimationFrame(frame); frame = 0; play.textContent = 'Play segment';};
    function paint() {
      const t = seek.valueAsNumber;
      let start = 0, end = legs.length;
      while (start < end) {
        const mid = Math.floor((start+end)/2);
        if (legs[mid].end <= t) start = mid+1; else end = mid;
      }
      const row = legs[Math.min(start, legs.length-1)];
      render(row,t-(row?.t??0));
      if (!row) { sample.textContent = 'One observation. A second is needed for travel.'; return; }
      const detail = row.skip ?? ('Native input fit error '+metres(row.errorMm)+
        (row.breakAfter?' · movement exceeds Plate Runner speed':''));
      const quality = row.uncertaintyMm === null ? '' : ' · observation uncertainty '+metres(row.uncertaintyMm);
      sample.textContent = row.mode+' · '+((t-Number(seek.min))/1000).toFixed(1)+' s · '+
        (row.lengthMm/(row.end-row.t)).toFixed(2)+' m/s · '+detail+quality;
    }
    function select() {
      cancelPlayback();
      const index = segment.valueAsNumber-1;
      if (!Number.isInteger(index) || !data.segments[index]) return;
      const entry = data.segments[index];
      legs = entry.legs; render = drawCourse(legs,canvas);
      seek.min = String(entry.firstT); seek.max = String(entry.lastT); seek.value = seek.min;
      seek.disabled = play.disabled = !legs.length;
      summary.textContent = entry.count+' observations · local Plate Runner replay on level ground · maximum endpoint error '+metres(entry.maxError);
      paint();
    }
    segment.onchange = select;
    seek.oninput = () => {cancelPlayback();paint();};
    play.onclick = () => {
      if (frame) {cancelPlayback();return;}
      if (seek.valueAsNumber >= Number(seek.max)) seek.value = seek.min;
      const origin = performance.now()-seek.valueAsNumber;
      play.textContent = 'Pause';
      function advance(time) {
        if (!section.isConnected || !section.open || document.hidden) {cancelPlayback();return;}
        seek.value = String(Math.min(Number(seek.max),Math.round(time-origin)));
        paint();
        if (seek.value===seek.max) cancelPlayback(); else frame=requestAnimationFrame(advance);
      }
      frame=requestAnimationFrame(advance);
    };
    select();
    if (data.handoff) {
      const h=data.handoff, p=data.phoneAnchor;
      const readout=el('p'), check=control('Check local drive again');
      readout.setAttribute('role','status');
      output.append(el('h3','Drive to phone handoff'),
        el('p','Drive '+h.trip.slice(0,8)+' · segment '+h.segment+' · '+h.sampleMs+' ms'),readout,check);
      if (p) {
        const jump=control('Seek to phone handoff');
        jump.onclick=()=>{segment.value=String(p.segmentIndex+1);select();seek.value=String(p.t);paint();};
        output.append(el('p','Phone observation '+(p.index+1)+' in segment '+(p.segmentIndex+1)+
          ' at '+p.t+' ms · east '+metres(p.east)+' · south '+metres(p.south)+' · '+p.mode),jump);
      } else output.append(el('p','No unique phone observation matches '+h.phoneT+' ms on this page.'));
      check.onclick=async()=>{
        check.disabled=true;readout.textContent='Checking the local drive archive…';
        try {
          const result=await lookupDriveAnchor(h,listTrailSegments,readTrailSamples);
          if (result.state==='match') readout.textContent='Vehicle replay sample '+(result.index+1)+' of '+result.count+
            ' · forward '+metres(result.forward)+' · right '+metres(result.right)+' · up '+metres(result.up);
          else readout.textContent=result.state==='legacy'?
            'Reference only. Open this drive in Driving trails to upgrade it, then check again.':
            'Reference only. Import the matching archive in Driving trails, then check again.';
        } catch(error) {readout.textContent='Reference only. '+error.message;}
        finally {check.disabled=false;}
      };
      void check.onclick();
    }
    const forget=control('Clear traversal from tab');
    forget.onclick=()=>{cancelPlayback();currentPhoneImport=null;output.replaceChildren();status.textContent='Cleared.';};
    output.append(forget);
  }
  load.onclick = async () => {
    const selected = file.files[0];
    if (!selected || selected.size > maxPhoneFileBytes) {
      status.textContent = 'Choose a derived traversal JSON file up to 32 MiB.';return;
    }
    load.disabled = true;
    try {
      const data = readPhoneTraversal(JSON.parse(await selected.text()));
      cancelPlayback();
      currentPhoneImport=data;
      show(data);
      status.textContent = 'Open in this tab only.';
      file.value = '';
    } catch(error) {status.textContent = error.message;}
    finally {load.disabled = false;}
  };
  if (currentPhoneImport) {show(currentPhoneImport);status.textContent='Open in this tab only.';}
  return section;
}
