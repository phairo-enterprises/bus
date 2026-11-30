// The original arcade artifacts use unlit 10% faces and 50% wires. A shape
// outside the selection keeps half that opacity. Test against opaque scene
// depth, but let translucent surfaces behind one another retain their edges.
export function createPlateMaterials(T, own) {
  const palette = new Map();
  function material(color, role = 'face', selected = true) {
    const key = `${role}:${color}:${selected}`;
    if (!palette.has(key)) {
      const edge = role === 'line';
      const opacity = (edge ? .5 : .1) * (selected ? 1 : .5);
      const parameters = {color, transparent:true, opacity, depthTest:true, depthWrite:false};
      const value = edge ? new T.LineBasicMaterial(parameters) : new T.MeshBasicMaterial(parameters);
      palette.set(key, own(value));
    }
    return palette.get(key);
  }
  return material;
}
