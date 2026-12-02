// Course tuples use positive-down map y. The rendered top joins the same
// authored endpoint heights as the continuous collision surface.
export function addCourseSlope(T,stage,own,[x,leftY,width,rightY],surface){
  const section=new T.Shape();
  section.moveTo(0,0);section.lineTo(width,leftY-rightY);
  section.lineTo(width,leftY-rightY-12);section.lineTo(0,-12);section.closePath();
  const mesh=new T.Mesh(own(new T.ExtrudeGeometry(section,{depth:48,bevelEnabled:false})),surface);
  mesh.position.set(x,-leftY,-24);mesh.userData.staticGround=true;stage.add(mesh);
  return mesh;
}
