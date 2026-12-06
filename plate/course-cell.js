export function moveCourseCell(course,from,x,z) {
  if(!Number.isInteger(x) || !Number.isInteger(z) || Math.abs(x)+Math.abs(z)>1)return null;
  const next={x:from.x+x*course.stepMm,z:from.z+z*course.stepMm};
  const {minX,maxX,minZ,maxZ}=course.bounds;
  return next.x<minX || next.x>maxX || next.z<minZ || next.z>maxZ?null:next;
}
