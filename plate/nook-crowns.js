// The original roof remains the walking surface. Inset enamel shoulders lead
// to its open lip. Beveled hanging brackets continue the same shape down its
// outer wall, including on a thin skybridge where the space below is visible.
const shoulderProfiles={
  prism:[[0,1],[.38,1.8],[.7,1.1],[1,.7]],
  foundry:[[0,1.25],[.25,1.25],[.31,1.75],[.61,1.75],[.66,.98],[1,.98]],
  signal:[[0,1],[.18,1.58],[.71,1.1],[.78,1.48],[1,.68]],
  garden:[[0,1.22],[.30,1.70],[.58,1.48],[.83,.88],[1,.54]],
  switchback:[[0,1.1],[.31,1.8],[.57,1.15],[.78,1.72],[1,.83]],
  ribbon:[[0,1.28],[.27,1.63],[.56,1.57],[.77,1.17],[1,.74]]
};
export function crownPanels(track,finish,quad){
  const {crown,from,to,width,style}=track;
  if(!crown)return;
  const dx=to[0]-from[0],dz=to[2]-from[2],length=Math.hypot(dx,dz);
  const ux=dx/length,uz=dz/length;
  const spanX=crown.maxX-crown.minX,spanZ=crown.maxZ-crown.minZ;
  const along=Math.abs(ux)*spanX+Math.abs(uz)*spanZ;
  const run=Math.min(width*4,along*.66);
  const breadth=Math.min(width*.8,(Math.abs(uz)*spanX+Math.abs(ux)*spanZ)*.29);
  if(run<30||breadth<10)return;
  const gx=crown.gradeX??crown.previewGradeX??0,gz=crown.gradeZ??crown.previewGradeZ??0;
  function vertex(inward,side,up,clip=true){
    let x=from[0]-ux*inward-uz*side,z=from[2]-uz*inward+ux*side;
    if(clip){
      x=Math.max(crown.minX,Math.min(crown.maxX,x));z=Math.max(crown.minZ,Math.min(crown.maxZ,z));
    }
    return [x,-crown.floor-gx*(x-crown.minX)/spanX-gz*(z-crown.minZ)/spanZ+up,z];
  }
  const shape=shoulderProfiles[style];
  const drop=Math.min(width*.86,Math.max(23,(crown.previewThickness??crown.thickness)*.8));
  function shoulder(sign){
    // Fold a single ribbon around a raised spine. The two returns meet
    // the host roof and the narrow highlight faces the run, not the sky.
    const profile=([t,v])=>[
      vertex(t*run,sign*v*breadth,0),
      vertex(t*run,sign*(v-.08)*breadth,.45),
      vertex(t*run,sign*(v-.19)*breadth,.45),
      vertex(t*run,sign*(v-.26)*breadth,0)
    ];
    let previous=profile(shape[0]);
    quad(...previous,finish.dark);
    for(let i=1;i<shape.length;i++){
      const next=profile(shape[i]);
      for(const [j,color] of [finish.dark,finish.enamel,finish.accent].entries())
        quad(previous[j],next[j],next[j+1],previous[j+1],color);
      previous=next;
    }
    quad(...previous,finish.dark);
  }
  for(const sign of [-1,1]){
    // The rear ramp keeps its structural brackets, but the long decorative
    // shoulders would run across the starting platform and its dividers.
    if(crown.id!=='backup-strats')shoulder(sign);
    // Two sloped facets form a projecting corbel. The bright outer fold and
    // dark return make the crown legible from the floor below.
    const inner=sign*width*.52,outer=sign*Math.max(width*.65,breadth*1.25);
    const a=vertex(2,inner,-2),b=vertex(2,outer,-2);
    const c=vertex(-width*.14,outer,-drop*.32,false),d=vertex(-width*.14,inner,-drop*.32,false);
    quad(a,b,c,d,finish.edge);
    quad(d,c,vertex(-2,outer,-drop,false),vertex(-2,inner,-drop,false),finish.enamel);
    quad(a,d,vertex(-2,inner,-drop,false),vertex(2,inner,-drop),finish.shadow);
  }
}
