import {tesseractLook} from './arcade-palette.js';

// The original arcade artifacts use unlit 10% faces and 50% wires. A shape
// outside the selection keeps half that opacity. Test against opaque scene
// depth, but let translucent surfaces behind one another retain their edges.
export function createPlateMaterials(T, own) {
  const palette = new Map();
  function material(color, role = 'face', selected = true) {
    const key = `${role}:${color}:${selected}`;
    if (!palette.has(key)) {
      const edge = role === 'line';
      const solid = tesseractLook && role === 'platform';
      const opacity = (edge ? .5 : tesseractLook ? .23 : .1) * (selected ? 1 : .5);
      const parameters = {color, transparent:true, opacity, depthTest:true, depthWrite:false};
      const value = solid ? new T.MeshLambertMaterial({color,flatShading:true}) :
        edge ? new T.LineBasicMaterial(parameters) : new T.MeshBasicMaterial(parameters);
      palette.set(key, own(value));
    }
    return palette.get(key);
  }
  return material;
}
