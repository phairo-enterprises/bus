import {CAR_LIMITS} from '../spacetimedb/src/world/car-movement.mjs';

// Estimate the two fixed road parameters from original observations. With
// signed distance s in metres and elevation h in millimetres, the unsaturated
// road satisfies h = gradePermille*s + gradeChangePer100m*s²/200.
// 'last' places station zero at the final observation of a preceding capture.
// The exact game tick, including grade saturation, still has to fit the path.
export function estimateCarRoadProfile(points, {anchor='first',curved=true}={}) {
  if (anchor!=='first' && anchor!=='last') throw new RangeError('Unknown road profile anchor.');
  if (!Array.isArray(points) || points.length<(curved?3:2) || points.length>60001) return null;
  const step=anchor==='first' ? 1 : -1;
  const start=step===1 ? 0 : points.length-1;
  let station=0, xx=0, xq=0, qq=0, xh=0, qh=0;
  for (let i=start; i>=0 && i<points.length; i+=step) {
    const p=points[i];
    if (!p || !Number.isSafeInteger(p.xMm) || !Number.isSafeInteger(p.yMm) ||
        !Number.isSafeInteger(p.zMm) || !Number.isSafeInteger(p.yawMrad)) return null;
    if (i===start) continue;
    const prev=points[i-step];
    const angle=(p.yawMrad-prev.yawMrad)/1000;
    const halfTurn=(angle-2*Math.PI*Math.round(angle/(2*Math.PI)))/2;
    const heading=prev.yawMrad/1000+halfTurn;
    const chord=(p.xMm-prev.xMm)*Math.cos(heading)+(p.yMm-prev.yMm)*Math.sin(heading);
    // Signed chord projected onto the middle heading; undo shortening on a turn.
    station+=chord/1000*(Math.abs(halfTurn)<1e-6 ? 1 : halfTurn/Math.sin(halfTurn));
    const q=station*station/200, height=p.zMm-points[start].zMm;
    xx+=station*station; xq+=station*q; qq+=q*q;
    xh+=station*height; qh+=q*height;
  }
  // Coincident points or the same one reachable station repeatedly do not
  // identify a curve. Solve the constant-grade case independently on request.
  if (xx<1e-6 || (curved && (qq===0 || 1-xq*xq/(xx*qq)<1e-10))) return null;
  const maxGrade=CAR_LIMITS.maxGradePermille;
  const maxCurve=curved ? CAR_LIMITS.maxGradeChangePer100m : 0;
  let best=null, bestCost=Infinity;
  // For each legal integer curvature the continuous least-squares grade is
  // linear. Rounding and clamping finds its closest legal integer directly.
  for (let c=-maxCurve; c<=maxCurve; c++) {
    const g=Math.max(-maxGrade,Math.min(maxGrade,Math.round((xh-c*xq)/xx))) || 0;
    const cost=g*g*xx+2*g*c*xq+c*c*qq-2*(g*xh+c*qh);
    if (cost<bestCost || (cost===bestCost && Math.abs(c)<Math.abs(best.gradeChangePer100m))) {
      best={gradePermille:g,gradeChangePer100m:c||0};
      bestCost=cost;
    }
  }
  return best;
}
