// Private local decoder receiving proof. No ADB, network, native calls, input
// injection, DOM panels, persistence or upload. Owner must deliver events from
// the separately consented native session and await accept() in wire order.
const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
const bounded=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
export function scanAnnexB(data){
  if(!(data instanceof Uint8Array))throw TypeError('Expected encoded bytes');
  let codec=null,pps=false,idr=false,last=-1;
  // Single pass, constant auxiliary memory even for malformed NAL floods.
  function nal(n,end){
    if(n<0||n>=end)return;
    const type=data[n]&31;
    if(type===7&&n+3<end){const suffix=[...data.subarray(n+1,n+4)].map(x=>x.toString(16).padStart(2,'0')).join('');codec='avc1.'+suffix;}
    if(type===8)pps=true;
    if(type===5)idr=true;
  }
  for(let i=0;i+2<data.length;){
    const size=data[i]===0&&data[i+1]===0?(data[i+2]===1?3:
      i+3<data.length&&data[i+2]===0&&data[i+3]===1?4:0):0;
    if(size){nal(last,i);last=i+size;i+=size;}else i++;
  }
  nal(last,data.length);
  return {codec,pps,idr};
}
export function createPhoneFrameView({sessionId,viewGranted,VideoDecoder=globalThis.VideoDecoder,
  EncodedVideoChunk=globalThis.EncodedVideoChunk,maxQueuedFrames,maxDimension,maxPacketBytes}={}){
  if(!validId(sessionId)||viewGranted!==true)throw Error('Explicit native view consent and opaque session required');
  if(!bounded(maxQueuedFrames,1,Number.MAX_SAFE_INTEGER)||!bounded(maxDimension,1,65535)||!bounded(maxPacketBytes,1,64*1024*1024))throw RangeError('Caller must specify measured receiver bounds');
  if(typeof VideoDecoder!=='function'||typeof VideoDecoder.isConfigSupported!=='function'||typeof EncodedVideoChunk!=='function')throw Error('Native WebCodecs decoder unavailable');
  let closed=false,visible=false,busy=false,codec,geometry,decoder,frame,ordinal=0,epoch=0,waitingKey=true;
  let status='hidden',configuredCodec;
  function release(){
    epoch++;waitingKey=true;configuredCodec=undefined;const old=decoder;decoder=undefined;
    if(old&&old.state!=='closed'){try{old.close();}catch{}}
    if(frame){try{frame.close();}finally{frame=undefined;}}
  }
  function setVisible(on){if(closed)return;const next=on===true;if(next===visible)return;visible=next;if(!visible){release();status='hidden';}else status='waiting-key';}
  function close(){if(closed)return;closed=true;visible=false;release();geometry=undefined;status='closed';}
  async function createForKey(packet,info){
    release();const current=epoch,w=geometry.width,h=geometry.height,revision=geometry.revision;
    const config={codec:info.codec,codedWidth:w,codedHeight:h,hardwareAcceleration:'no-preference',optimizeForLatency:true};
    let supported;
    try{supported=await VideoDecoder.isConfigSupported(config);}catch{if(epoch===current)status='decoder-unsupported';return false;}
    if(closed||!visible||epoch!==current||geometry?.revision!==revision)return false;
    if(!supported?.supported){status='decoder-unsupported';return false;}
    const next=new VideoDecoder({
      output(value){
        if(closed||!visible||epoch!==current||geometry?.revision!==revision||value.displayWidth!==w||value.displayHeight!==h){value.close();return;}
        if(frame)frame.close();frame=value;ordinal++;status='ready';
      },
      error(){if(epoch===current){release();status='decoder-error';}}
    });
    try{next.configure(config);decoder=next;waitingKey=false;status='decoding';return true;}
    catch{if(next.state!=='closed')next.close();waitingKey=true;status='decoder-error';return false;}
  }
  async function accept(event){
    if(closed)return false;
    if(busy)throw Error('Receiver must await events in wire order');
    if(event?.sessionId!==sessionId)throw Error('Event belongs to another phone session');
    busy=true;
    try {
      if(event.type==='disabled'){close();return false;}
      if(event.type==='codec'){if(codec||event.codec!=='h264'){close();return false;}codec=event.codec;return true;}
      if(event.type==='session'){
        if(codec!=='h264'||!bounded(event.revision,1,Number.MAX_SAFE_INTEGER)||event.revision<=(geometry?.revision??0)||!bounded(event.width,1,maxDimension)||!bounded(event.height,1,maxDimension))throw Error('Invalid/stale video session geometry');
        release();geometry={revision:event.revision,width:event.width,height:event.height};status=visible?'waiting-key':'hidden';return true;
      }
      if(event.type!=='packet'||event.codec!==codec||!geometry||event.revision!==geometry.revision)throw Error('Packet lacks current H264 session');
      if(!(event.data instanceof Uint8Array)||event.data.length===0||event.data.length>maxPacketBytes)throw RangeError('Encoded packet exceeds receiver bound');
      if(event.config)return true; // exact wire parser prepends config on keyframes
      if(typeof event.ptsUs!=='bigint'||event.ptsUs<0n||event.ptsUs>BigInt(Number.MAX_SAFE_INTEGER))throw RangeError('PTS cannot be represented exactly by WebCodecs');
      if(!visible)return false;
      if(decoder&&decoder.decodeQueueSize>=maxQueuedFrames){release();status='waiting-key';}
      if(waitingKey&&!event.keyFrame)return false;
      if(event.keyFrame){
        const info=scanAnnexB(event.data);
        if(!info.codec||!info.pps||!info.idr){release();status='waiting-key';return false;}
        // Reconfigure if first key or after backpressure, rotation or config
        // change. All decoder instances/outputs are scoped to an epoch.
        if(!decoder||configuredCodec!==info.codec){
          if(!await createForKey(event,info))return false;
          // Browser WebIDL instances need not permit expando properties.
          configuredCodec=info.codec;
        }
      }
      if(!decoder||closed||!visible)return false;
      try{decoder.decode(new EncodedVideoChunk({type:event.keyFrame?'key':'delta',timestamp:Number(event.ptsUs),data:event.data}));return true;}
      catch{release();status='decoder-error';return false;}
    }finally{busy=false;}
  }
  return {accept,setVisible,close,drawable(){return visible&&frame?{image:frame}:null;},revision(){return visible&&frame?[sessionId,geometry.revision,ordinal,geometry.width,geometry.height].join(','):'';},get status(){return status;}};
}
