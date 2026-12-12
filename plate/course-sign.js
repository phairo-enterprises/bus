import {tesseractLook} from './arcade-palette.js';
import {locusText} from './locus-canvas.js';

export function courseSignMaterial(T,doc,own,text,checkpoint=false){
  const bitmap=doc.createElement('canvas');
  bitmap.width=384;bitmap.height=64;
  const ctx=bitmap.getContext('2d');
  ctx.fillStyle=tesseractLook?'#f0efff':'#dfede9';ctx.font='bold 36px monospace';
  ctx.textAlign='center';ctx.textBaseline='middle';
  locusText.fill(ctx,text,192,33,360);
  const texture=own(new T.CanvasTexture(bitmap));
  texture.magFilter=T.NearestFilter;
  const material=own(new T.MeshBasicMaterial({map:texture,transparent:true,alphaTest:1/255,depthWrite:false}));
  if(checkpoint){
    // Interpolating the transparent bitmap already weights RGB by coverage.
    // Accept that premultiplied sample directly. Multiplying by alpha again
    // would leave a half-covered stroke at one quarter of the authored ink.
    texture.premultiplyAlpha=true;
    material.blending=T.CustomBlending;
    material.blendSrc=T.OneFactor;
    material.blendDst=T.OneMinusSrcAlphaFactor;
  }
  return material;
}

export function checkpointFaces(T,doc,own){
  let panel;
  return (beam,label,reverse=false)=>{
    panel??=own(new T.PlaneGeometry(1,1));
    const face=new T.Mesh(panel,courseSignMaterial(T,doc,own,label,true));
    // Use the same face inset on the fallback beam, in beam coordinates.
    face.position.z=(reverse?-3.1:3.1)/6;
    if(reverse)face.rotation.y=Math.PI;
    face.scale.set(40/42,7/8,1);
    face.userData.checkpointLabel=true;
    beam.add(face);
  };
}
