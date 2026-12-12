import {createTraversal} from './vector-traversal.js';
import {createPhoneTraversalPanel} from './phone-traversal-panel.js';

const earthRadius = 6371008.8;
const radians = Math.PI / 180;
const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const namespaces = ['http://www.topografix.com/GPX/1/0', 'http://www.topografix.com/GPX/1/1'];
let currentImport;
let importGeneration = 0;

function children(parent, name) {
  return Array.from(parent.children).filter(node => node.localName === name && node.namespaceURI === parent.namespaceURI);
}

function coordinate(raw, min, max, label) {
  const value = raw?.trim();
  const n = Number(value);
  if (!value || !decimal.test(value) || !Number.isFinite(n) || n < min || n > max)
    throw new Error('Invalid ' + label + '.');
  return n;
}

function readPoint(node, label) {
  const lat = coordinate(node.getAttribute('lat'), -90, 90, label + ' latitude');
  const lon = coordinate(node.getAttribute('lon'), -180, 180, label + ' longitude');
  const elevation = children(node, 'ele')[0]?.textContent;
  const observed = children(node, 'time')[0]?.textContent.trim();
  const point = {lat, lon};
  // GPX dilution of precision is dimensionless. Only MAX's horizontal
  // accuracy extension carries a distance in metres.
  const accuracy = children(node,'extensions').flatMap(ext=>Array.from(ext.children))
    .filter(child=>child.localName==='accuracyMetres' && child.namespaceURI==='https://backupstrats.com/');
  // textContent also includes descendant measurements. Only a scalar is a horizontal fix.
  if(accuracy.length===1&&!accuracy[0].children.length){
    const raw=accuracy[0].textContent.trim();
    if(decimal.test(raw) && Number.isFinite(Number(raw)) && Number(raw)>=0)point.accuracyMetres=Number(raw);
  }
  if (elevation !== undefined) point.elevation = coordinate(elevation, -Infinity, Infinity, label + ' elevation');
  if (observed) {
    point.sourceTime = observed;
    // GPX permits zone-free timestamps. Keep their original text without
    // interpreting the device's current timezone as the recorder's timezone.
    const ms = /(?:Z|[+-]\d\d:\d\d)$/i.test(observed) ? Date.parse(observed) : NaN;
    if (Number.isFinite(ms)) point.time = ms;
  }
  return point;
}

function physicalPoint(point, useElevations) {
  const {lat, lon} = point;
  const radius = earthRadius + (useElevations ? point.elevation : 0);
  const equatorial = radius * Math.cos(lat * radians);
  return {...point, x: equatorial * Math.cos(lon * radians), y: radius * Math.sin(lat * radians),
    z: equatorial * Math.sin(lon * radians)};
}

// This is an estimate along the reference sphere between successive GPX
// samples. It does not fill in missing turns, interpolate gaps, or count climb.
function surfaceLeg(a, b) {
  const first = a.lat * radians, second = b.lat * radians, delta = (b.lon - a.lon) * radians;
  const east = Math.cos(second) * Math.sin(delta);
  const north = Math.cos(first) * Math.sin(second) - Math.sin(first) * Math.cos(second) * Math.cos(delta);
  const dot = Math.sin(first) * Math.sin(second) + Math.cos(first) * Math.cos(second) * Math.cos(delta);
  const direction = Math.hypot(east, north);
  return {metres: earthRadius * Math.atan2(direction, dot),
    bearing: direction < 1e-12 || Math.abs(a.lat) === 90 ? null : (Math.atan2(east, north) / radians + 360) % 360};
}

export function parseGpx(source, {mover, mode}) {
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  const root = doc.documentElement;
  if (Array.from(root.children).some(n => n.localName === 'parsererror') ||
      root.localName !== 'gpx' || ![null, ...namespaces].includes(root.namespaceURI))
    throw new Error('Choose a valid GPX track or route file.');
  const segments = [];
  let pointCount = 0, metres = 0;
  for (const item of root.children) {
    if (item.namespaceURI !== root.namespaceURI || !['trk', 'rte'].includes(item.localName)) continue;
    const track = item.localName === 'trk';
    const name = children(item, 'name')[0]?.textContent.trim() || (track ? 'Track' : 'Route');
    const parts = track ? children(item, 'trkseg') : [item];
    for (const [index, part] of parts.entries()) {
      const label = track ? name + ' · segment ' + (index + 1) : name;
      const originals = children(part, track ? 'trkpt' : 'rtept').map((node, i) => readPoint(node, label + ', point ' + (i + 1)));
      if (!originals.length) continue;
      // Mixing measured altitudes and a zero default would create
      // fictitious climbs. Mixed segments keep every reported altitude as
      // metadata while their common Cartesian frame uses the reference sphere.
      const elevated = originals.every(p => p.elevation !== undefined);
      const route = createTraversal({space: 'physical', mover, mode, points: originals.map(p => physicalPoint(p, elevated)),
        frame: 'earth-centered-spherical', unit: 'm'});
      const surface = originals.slice(1).map((point, i) => surfaceLeg(originals[i], point));
      const length = surface.reduce((sum, leg) => sum + leg.metres, 0);
      segments.push({label, kind: track ? 'Track' : 'Planned route', elevated, route, surface, length});
      metres += length;
      pointCount += originals.length;
    }
  }
  if (!pointCount) throw new Error('The file has no GPX track or route points.');
  return {source, segments, pointCount, metres, mover, mode};
}

const metresText = m => m < 1000 ? m.toLocaleString(undefined, {maximumFractionDigits: 1}) + ' m'
  : (m / 1000).toLocaleString(undefined, {maximumFractionDigits: 3}) + ' km';

function pointText(point) {
  const details = [point.lat + '°, ' + point.lon + '°'];
  if (point.elevation !== undefined) details.push('elevation ' + point.elevation + ' m');
  if (point.sourceTime) details.push(point.sourceTime);
  return details.join(' · ');
}

export function createRouteImportPanel() {
  const element = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  function field(label, input) {
    const node = element('label', label);
    node.className = 'field-label';
    input.setAttribute('aria-label', label);
    node.append(input);
    return node;
  }
  function button(title) {
    const node = element('button', title);
    node.type = 'button';
    node.className = 'panel-option';
    return node;
  }
  const root = element('section'), form = element('details'), output = element('div');
  form.append(element('summary', 'Real-world GPX routes'));
  const mover = element('input'), mode = element('input'), file = element('input');
  mover.type = mode.type = 'text';
  mover.placeholder = 'Person, dog, cat, vehicle…';
  mode.placeholder = 'Walking, running, driving, flying…';
  mover.value = currentImport?.mover ?? '';
  mode.value = currentImport?.mode ?? '';
  file.type = 'file';
  file.accept = '.gpx,application/gpx+xml,application/xml,text/xml';
  const apply = button('Import selected GPX'), status = element('p');
  status.setAttribute('role', 'status');
  form.append(field('Mover', mover), field('Travel mode', mode), field('GPX file', file), apply, status, output);
  root.append(createPhoneTraversalPanel(),form);
  function display(data) {
    if (!data) return;
    const select = element('select'), leg = element('p'), segmentLength = element('p');
    const previous = button('Previous leg'), next = button('Next leg');
    for (const [index, segment] of data.segments.entries())
      select.add(new Option(segment.kind + ' · ' + segment.label, String(index)));
    let index = 0;
    function showLeg() {
      const segment = data.segments[Number(select.value)];
      const start = segment.route.points[index], end = segment.route.points[index + 1];
      segmentLength.textContent = segment.route.points.length + ' points · ' + metresText(segment.length) + ' surface distance';
      previous.disabled = index === 0;
      next.disabled = index + 1 >= segment.surface.length;
      if (!end) {
        leg.textContent = 'Single point · ' + pointText(start);
        return;
      }
      const {metres, bearing} = segment.surface[index];
      const terms = ['Leg ' + (index + 1) + '/' + segment.surface.length, metresText(metres)];
      if (bearing !== null) terms.push('initial bearing ' + (Math.round(bearing * 10) % 3600) / 10 + '°');
      if (start.elevation !== undefined && end.elevation !== undefined)
        terms.push('elevation change ' + (+(end.elevation - start.elevation).toFixed(2)) + ' m');
      leg.textContent = terms.join(' · ') + '. ' + pointText(start) + ' → ' + pointText(end);
    }
    select.onchange = () => { index = 0; showLeg(); };
    previous.onclick = () => { index--; showLeg(); };
    next.onclick = () => { index++; showLeg(); };
    output.replaceChildren(element('p', data.filename + ' · ' + data.mover + ' · ' + data.mode),
      element('p', data.segments.length + ' segments · ' + data.pointCount + ' points · ' +
        metresText(data.metres) + ' estimated surface distance'), field('Segment', select), segmentLength, leg, previous, next);
    showLeg();
  }
  apply.onclick = async () => {
    const selected = file.files[0], actor = mover.value.trim(), travel = mode.value.trim();
    if (!actor || !travel || !selected) {
      status.textContent = 'Enter a mover and travel mode, then choose a GPX file.';
      return;
    }
    const generation = ++importGeneration;
    apply.disabled = true;
    try {
      const imported = parseGpx(await selected.text(), {mover: actor, mode: travel});
      if (generation !== importGeneration) return;
      currentImport = {...imported, filename: selected.name};
      display(currentImport);
      status.textContent = 'Available in this browser tab until reload.';
    } catch (error) {
      status.textContent = error.message;
    } finally { apply.disabled = false; }
  };
  display(currentImport);
  return root;
}
