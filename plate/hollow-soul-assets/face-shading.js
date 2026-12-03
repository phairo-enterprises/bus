/** Original object-local baked contrast, not dynamic world lighting or ISO shader recovery. */
export function shadeFaceNormals(normals,{direction=[-.4,.85,.3],ambient=.55,diffuse=.45}={}){
 if(!Array.isArray(normals)||normals.length%3||!normals.every(Number.isFinite)||!Array.isArray(direction)||direction.length!==3||!direction.every(Number.isFinite)||Math.hypot(...direction)<1e-8||![ambient,diffuse].every(v=>Number.isFinite(v)&&v>=0)||ambient+diffuse>1)throw Error('FACE_SHADE_INPUT');
 const d=Math.hypot(...direction),light=direction.map(v=>v/d),colors=[];
 for(let i=0;i<normals.length;i+=3){const n=normals.slice(i,i+3),l=Math.hypot(...n),dot=l>1e-8?n.reduce((sum,v,k)=>sum+v/l*light[k],0):0,c=ambient+diffuse*Math.max(0,Math.min(1,dot));colors.push(c,c,c);}return colors;
}
/** Never mutates the supplied geometry; caller owns returned clone when shaded. */
export function createFaceShadedGeometry(THREE,geometry,options){
 let clone;try{const n=geometry.getAttribute('normal');if(!n||n.itemSize!==3) return {geometry,shaded:false};const normals=[];for(let i=0;i<n.count;i++)normals.push(n.getX(i),n.getY(i),n.getZ(i));const colors=shadeFaceNormals(normals,options);clone=geometry.clone();clone.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));return {geometry:clone,shaded:true};}catch{clone?.dispose();return {geometry,shaded:false};}
}
