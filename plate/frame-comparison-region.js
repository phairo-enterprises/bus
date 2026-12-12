import {planeHash,validateComparison} from './frame-comparison-record.js';

// Region coordinates are integer pixel edges, left/top inclusive. Threshold
// applies to the largest absolute channel change in a pixel, never to alpha.
export function regionSelection(record,text) {
  const values=text.trim().split(/(?:\s*,\s*|\s+)/);
  if(values.length!==5 || !values.every(s=>/^\d+$/.test(s)))
    throw Error('Enter X Y width height and threshold as five whole numbers.');
  const [x,y,width,height,threshold]=values.map(Number);
  const selection={x,y,width,height,threshold};
  checkRegion(record,selection);
  return selection;
}

function checkRegion(record,{x,y,width,height,threshold}) {
  if(![x,y,width,height].every(Number.isSafeInteger) || x<0 || y<0 || width<1 || height<1 ||
      x+width>record.width || y+height>record.height)
    throw Error('Choose a nonempty rectangle inside the image. Top left is 0 0.');
  if(!Number.isInteger(threshold) || threshold<0 || threshold>255)
    throw Error('Enter an RGB threshold from 0 to 255.');
}

export async function measureRegion(record,region) {
  checkRegion(record,region);
  validateComparison(record);
  const {x,y,width,height,threshold}=region;
  const {difference}=record;
  const sums=[0,0,0],pixels=width*height;
  let changed=0,above=0,sumSquares=0,peak=0,peakAt=null;
  for(let row=y;row<y+height;row++){
    let index=(row*record.width+x)*4;
    for(let col=x;col<x+width;col++,index+=4){
      const r=difference[index],g=difference[index+1],b=difference[index+2];
      const largest=Math.max(r,g,b);
      if(largest>0)changed++;
      if(largest>threshold)above++;
      if(largest>peak){peak=largest;peakAt={x:col,y:row};}
      sums[0]+=r;sums[1]+=g;sums[2]+=b;
      sumSquares+=r*r+g*g+b*b;
    }
  }
  // Fingerprints cover complete original planes, even for a single pixel.
  const source={width:record.width,height:record.height,metadata:structuredClone(record.metadata)};
  const rectangle={x,y,width,height};
  const [fields,sphere]=await Promise.all([planeHash(record.fields),planeHash(record.sphere)]);
  return {format:'max.frame-region.v1',source:{...source,sha256:{fields,sphere}},
    pixelsEncoding:'Top-left row order · RGBA8 · opaque alpha 255 excluded · encoded RGB bytes without linearization',
    rectangle,threshold,criterion:'max(abs(Fields RGB − Outer sphere RGB)) > threshold',
    pixels,changed,above,peak,peakAt,absoluteSumRGB:sums,sumSquares,
    meanAbsoluteRGB:sums.map(value=>value/pixels),rms:Math.sqrt(sumSquares/(3*pixels))};
}
