import {locusReading} from './locus-canvas.js';
import {bonusRoute} from './bonus-route.js';
import {compilationMaps} from './bonus-map-catalog.js';
import {DEV_SPIRAL_LEVELS} from './dev-spiral-path.js';
import {unitsPerMetre} from './community-geometry.js';
import {court} from './arcade-court.js';
import {plateToWorld} from './world-coordinates.js';
import {galleryLanding as landing,bonusEntrance} from './bonus-gallery.js';

export function galleryPose() {
  const chapter = bonusRoute.chapters[0];
  const start = bonusEntrance;
  return {x:start.x, y:court.floor - start.y + chapter.heightMetres * unitsPerMetre, z:start.z, turn:0};
}

export function addGalleryFloor(workshop) {
  const pose = galleryPose();
  const doc = workshop.document;
  const items = new Set(doc.items.filter(item => item.name === landing.name &&
    JSON.stringify(item.parts) === JSON.stringify(landing.parts)).map(item => item.id));
  if (doc.placements.some(p => items.has(p.item) && Object.keys(pose).every(k => p[k] === pose[k]))) return;
  workshop.place(landing, pose);
}

export function routeEras(chapters) {
  const groups = new Map();
  const rewind = chapters.findIndex((chapter,index)=>index>0 && Number(chapter.year)<Number(chapters[index-1].year));
  for (const [index, chapter] of chapters.entries()) {
    const year = Number(chapter.year);
    const label = rewind>0 && index<rewind ? (rewind===2 ? 'Opening pair' : 'Opening stops') :
      chapter.era || (Number.isInteger(year) && year > 0 ? Math.floor(year/10)*10+'s' : 'Year unlisted');
    if (!groups.has(label)) groups.set(label, {label, chapters:[]});
    groups.get(label).chapters.push(chapter);
  }
  return [...groups.values()];
}

// The horizontal axis follows board sequence. The actual board elevation
// and the authored station height both contribute to the vertical position.
function elevation(tex, chapters, selected = null) {
  const canvas = tex('canvas', '');
  canvas.width = 720;
  canvas.height = 206;
  canvas.style.cssText = 'width:100%;height:auto;display:block;max-width:720px';
  canvas.setAttribute('role', 'img');
  const firstBoard = Math.min(...chapters.map(chapter=>chapter.board));
  const lastBoard = Math.max(...chapters.map(chapter=>chapter.board));
  canvas.setAttribute('aria-label', 'Elevation of '+chapters.length+' route stops between Dev Spiral boards '+firstBoard+' and '+lastBoard+
    (selected ? '. Selected stop: '+selected.game+', '+selected.heightMetres+' metres above board '+selected.board : ''));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const low = Math.max(1, firstBoard - 5);
  const high = Math.min(DEV_SPIRAL_LEVELS.length, lastBoard + 5);
  const points = DEV_SPIRAL_LEVELS.slice(low-1, high).map(level =>
    plateToWorld(level.start.x, level.start.y, level.start.z).y);
  const ceiling = Math.max(...points, ...chapters.map(c => points[c.board-low]+c.heightMetres));
  const bottom = Math.min(...points);
  const x = board => 45 + (board-low)*630/(high-low);
  const y = height => 151 - (height-bottom)*100/Math.max(1, ceiling-bottom);
  ctx.fillStyle = '#101b30';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#79899e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  points.forEach((value, i) => i ? ctx.lineTo(x(low+i), y(value)) : ctx.moveTo(x(low), y(value)));
  ctx.stroke();
  ctx.strokeStyle = '#8de4da';
  ctx.beginPath();
  chapters.forEach((c,i) => {
    const px = x(c.board), py = y(points[c.board-low]+c.heightMetres);
    if (i) ctx.lineTo(px,py); else ctx.moveTo(px,py);
  });
  ctx.stroke();
  for (const c of chapters) {
    const px = x(c.board), base = points[c.board-low], py = y(base+c.heightMetres);
    ctx.strokeStyle = '#52697c';
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, y(base)); ctx.stroke();
    ctx.fillStyle = c===selected ? '#fff2ab' : '#8de4da';
    ctx.beginPath(); ctx.arc(px,py,c===selected?7:3,0,2*Math.PI); ctx.fill();
  }
  ctx.font = '17px monospace'; ctx.fillStyle = '#f4f5ec';
  ctx.textAlign = 'left'; locusReading.fill(ctx,'Board '+low,x(low),180);
  ctx.textAlign = 'right'; locusReading.fill(ctx,'Board '+high,x(high),180);
  if (selected) {
    ctx.textAlign = 'center';
    locusReading.fill(ctx,selected.game,360,22,600);
  }
  return canvas;
}

export function openBonusMap({openDialog, tex, button, list, back, editor, workshop, mounted,
  visit, spiral, outside, compilations, inspectCompilation, notify, play, playChapter, playable}) {
  const p = value => tex('p', value);
  const h = value => tex('h3', value);
  const chapters = bonusRoute.chapters;
  const eras = routeEras(chapters);
  const eraFor = chapter => eras.find(era=>era.chapters.includes(chapter));
  const chapterButton = chapter => button((chapters.indexOf(chapter)+1)+' · '+chapter.game+' · '+chapter.title,()=>station(chapter));
  const goBack = () => button('Map index', index);
  function page(title, ...elements) {
    openDialog('community-maps', title, list(...elements));
  }
  function index() {
    page('Community maps', button('Subgame Zero Bonus · '+bonusRoute.title, route),
      button('Dev Spiral boards', spiral), button('Game supercuts', cuts),
      button('Community plates', community), button('Axiom Gauge · outside works', outside),
      button('Back to Creator area', back));
  }
  function route() {
    const opening = eras[0];
    const rewind = opening.label==='Opening pair' ? chapters[opening.chapters.length] : null;
    const mountedChapters = playable ? chapters.filter(chapter=>playable(chapter.id)) : null;
    page(bonusRoute.title, p('Subgame Zero Bonus · 3D parody route'),
      elevation(tex, chapters), p(bonusRoute.traveler), p(bonusRoute.premise),
      p('Free technology showcase. The portals follow a time-travel path above the Dev Spiral.'),
      p(chapters.length+' chapter stops · '+chapters.reduce((total,c)=>total+c.beats.length,0)+' story beats'),
      ...(mountedChapters ? [p(mountedChapters.length+' of '+chapters.length+' scenarios mounted in this build.')] : []),
      ...(play && mountedChapters?.includes(chapters[0]) ? [button('Play as AiAi',play)] : []),
      ...(rewind ? [p('After the opening pair, the path rewinds to '+rewind.game+' ('+rewind.year+') and follows the games forward in release order.')] : []),
      button('First stop · '+chapters[0].game,()=>station(chapters[0])),
      ...eras.map(era => button(era.label+' · '+era.chapters.length+' stops',()=>eraPage(era))),
      goBack());
  }
  function eraPage(era) {
    const years = [...new Set(era.chapters.map(chapter => chapter.year).filter(Boolean))];
    page(era.label, elevation(tex,era.chapters),
      ...years.map(year=>button(String(year)+' · '+era.chapters.filter(c=>c.year===year).length+' stops',()=>yearPage(era,year))),
      ...era.chapters.filter(c=>!c.year).map(chapterButton), button('Time-travel route',route));
  }
  function yearPage(era, year) {
    const group = era.chapters.filter(c=>c.year===year);
    page(String(year), elevation(tex,group), ...group.map(chapterButton), button(era.label,()=>eraPage(era)), button('Time-travel route',route));
  }
  function station(chapter) {
    const i = chapters.indexOf(chapter), era = eraFor(chapter);
    page(chapter.title, p('Stop '+(i+1)+' of '+chapters.length+' · '+chapter.game+(chapter.year?' · '+chapter.year:'')+' · '+chapter.edition),
      p(chapter.heightMetres+' m above Dev Spiral board '+chapter.board),
      ...(playable ? [p(playable(chapter.id) ? 'Scenario mounted in this build.' : 'Planned scenario.')] : []),
      ...(playChapter && playable?.(chapter.id) ? [button('Play this chapter',()=>playChapter(chapter.id))] : []),
      elevation(tex,era.chapters,chapter),
      ...chapter.beats.flatMap(beat => [h(beat.title), p(beat.action), p(beat.result)]),
      p(chapter.handoff),
      ...(i>0 ? [button('Previous stop · '+chapters[i-1].game,()=>station(chapters[i-1]))] : []),
      ...(i+1<chapters.length ? [button('Next stop · '+chapters[i+1].game,()=>station(chapters[i+1]))] : []),
      button(era.label,()=>eraPage(era)), button('Time-travel route', route));
  }
  function cuts() {
    page('Game supercuts', ...compilationMaps().flatMap(game => game.visits.length
      ? [h(game.title), ...game.visits.map(v => button(v.label, () => visit(v.id)))]
      : [p(game.title+' · excerpt pending')]),
      button('City compilations', cities), goBack());
  }
  function cities() {
    const places = compilations();
    page('City compilations', ...(places.length ? places.map(place =>
      button(place.name + (place.exampleActive ? ' · active' : ' · inactive'), () => inspectCompilation(place,cities)))
      : [p('No city compilations in this view.')]), button('Game supercuts', cuts), goBack());
  }
  function community() {
    const games = mounted();
    page('Community plates', ...(games.length ? games.map(g => button(g.title, () => visit(g.destination)))
      : [p('No community plates mounted in this view.')]),
      button('Open tectonic plate editor', editor),
      p('The gallery starter adds a landing, a ramp and an upper floor above board '+bonusRoute.chapters[0].board+'. You can move or decompile the group in the editor.'),
      button('Add gallery starter to “'+workshop.document.name+'”', () => {
        try { addGalleryFloor(workshop); editor(true); } catch (error) { notify(error.message); }
      }), goBack());
  }
  index();
}
