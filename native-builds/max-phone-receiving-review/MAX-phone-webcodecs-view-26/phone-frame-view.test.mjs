import test from 'node:test';import assert from 'node:assert/strict';
import {createPhoneFrameView,scanAnnexB} from './phone-frame-view.mjs';
import {ScrcpyVideoParser} from '../MAX-scrcpy-v52-transport-24/scrcpy-v52-wire.mjs';
const A='a'.repeat(32),B='b'.repeat(32),KEY=Uint8Array.of(0,0,0,1,0x67,0x42,0xc0,0x1e,0x80,0,0,1,0x68,0x80,0,0,1,0x65,0x80),DELTA=Uint8Array.of(0,0,1,0x41,0x80);
class MockChunk{constructor(o){Object.assign(this,o);}}
const fakeFrame=(w=640,h=480)=>({displayWidth:w,displayHeight:h,closed:0,close(){this.closed++;}});
const decoders=[];
class MockDecoder{
 static supported=true;static supportWait=null;
 static async isConfigSupported(config){if(this.supportWait)await this.supportWait;return {supported:this.supported,config};}
 state='unconfigured';decodeQueueSize=0;chunks=[];
 constructor(callbacks){this.callbacks=callbacks;decoders.push(this);}
 configure(c){this.config=c;this.state='configured';}
 decode(c){assert.equal(this.state,'configured');this.chunks.push(c);}
 close(){this.state='closed';}
 output(w,h){const f=fakeFrame(w,h);this.callbacks.output(f);return f;}
}
const view=id=>createPhoneFrameView({sessionId:id,viewGranted:true,VideoDecoder:MockDecoder,EncodedVideoChunk:MockChunk,maxQueuedFrames:2,maxDimension:1920,maxPacketBytes:1048576});
const packet=(id=A,rev=1,key=true,pts=1n,data=key?KEY:DELTA)=>({type:'packet',sessionId:id,codec:'h264',revision:rev,keyFrame:key,config:false,ptsUs:pts,data});
async function begin(v,id=A,w=640,h=480,rev=1){await v.accept({type:'codec',sessionId:id,codec:'h264'});await v.accept({type:'session',sessionId:id,revision:rev,width:w,height:h});v.setVisible(true);}
test('derive actual Annex B SPS profile and confirm PPS and IDR, reject incomplete key',()=>{
 assert.deepEqual(scanAnnexB(KEY),{codec:'avc1.42c01e',pps:true,idr:true});assert.deepEqual(scanAnnexB(DELTA),{codec:null,pps:false,idr:false});
 assert.deepEqual(scanAnnexB(Uint8Array.of(0,0,1,0x67,0x42,0,0,1,0x65)),{codec:null,pps:false,idr:true});
});
test('separate explicit native consent and caller resource bounds required',()=>{assert.throws(()=>createPhoneFrameView({sessionId:A,viewGranted:false}),/consent/);assert.throws(()=>createPhoneFrameView({sessionId:A,viewGranted:true,VideoDecoder:MockDecoder,EncodedVideoChunk:MockChunk}),/bounds/)});
test('two mocked decoder output callbacks are independently drawable; no invented frame before callback',async()=>{
 const a=view(A),b=view(B);await begin(a,A);await begin(b,B,320,240);assert.equal(a.drawable(),null);assert.equal(await a.accept(packet(A)),true);const da=decoders.at(-1);assert.equal(await b.accept(packet(B)),true);const db=decoders.at(-1);assert.equal(a.drawable(),null);assert.equal(b.drawable(),null);assert.equal(da.config.codec,'avc1.42c01e');assert.equal(da.config.description,undefined);assert.equal(da.chunks[0].timestamp,1);const fa=da.output(),fb=db.output(320,240);assert.equal(a.drawable().image,fa);assert.equal(b.drawable().image,fb);const newer=da.output();assert.equal(fa.closed,1);assert.equal(a.drawable().image,newer);a.close();assert.equal(newer.closed,1);assert.equal(b.drawable().image,fb);b.close();assert.equal(fb.closed,1);});
test('stale/cross-session input rejects and wrong geometry output closes',async()=>{const a=view(A);await begin(a);await assert.rejects(a.accept(packet(B)),/another/);await assert.rejects(a.accept(packet(A,2)),/current/);await assert.rejects(a.accept(packet(A,1,true,1n<<60n)),/PTS/);await a.accept(packet());const d=decoders.at(-1),bad=d.output(480,640);assert.equal(bad.closed,1);assert.equal(a.drawable(),null);a.close();});
test('hidden/revoked decoder outputs release resources; next visible input requires a keyframe',async()=>{const a=view(A);await begin(a);await a.accept(packet());const d=decoders.at(-1),f=d.output();a.setVisible(false);assert.equal(f.closed,1);assert.equal(d.state,'closed');assert.equal(a.drawable(),null);assert.equal(d.output().closed,1);assert.equal(await a.accept(packet(A,1,false)),false);a.setVisible(true);assert.equal(await a.accept(packet(A,1,false)),false);assert.equal(await a.accept(packet()),true);a.close();});
test('bounded backlog closes old decoder and waits for a complete parameter-set keyframe',async()=>{const a=view(A);await begin(a);await a.accept(packet());const d=decoders.at(-1);d.decodeQueueSize=2;assert.equal(await a.accept(packet(A,1,false)),false);assert.equal(d.state,'closed');assert.equal(await a.accept(packet(A,1,true,2n,DELTA)),false);assert.equal(await a.accept(packet(A,1,true,3n)),true);a.close()});
test('rotation owns new revision and closes old output; no timestamp or old frame reuse',async()=>{const a=view(A);await begin(a);await a.accept(packet());const d=decoders.at(-1),f=d.output();await a.accept({type:'session',sessionId:A,revision:2,width:480,height:640});assert.equal(f.closed,1);assert.equal(a.revision(),'');assert.equal(d.output().closed,1);await assert.rejects(a.accept(packet()),/current/);await a.accept(packet(A,2));const n=decoders.at(-1);assert.equal(n.config.codedWidth,480);assert.equal(n.output(480,640).closed,0);assert.match(a.revision(),/^a+,2,/);a.close()});
test('async support check must not resurrect a closed or hidden source',async()=>{const a=view(A);await begin(a);let release;MockDecoder.supportWait=new Promise(r=>release=r);const pending=a.accept(packet());a.close();release();assert.equal(await pending,false);assert.equal(a.drawable(),null);MockDecoder.supportWait=null;});
test('actual wire parser config packet prepends SPS+PPS to key for the receiving adapter',async()=>{
 const parser=new ScrcpyVideoParser({sessionId:A,maxPacketBytes:1024});const v=view(A);v.setVisible(true);const config=KEY.slice(0,KEY.length-5),idr=KEY.slice(KEY.length-5);const header=(flags,n)=>{const b=new Uint8Array(12),d=new DataView(b.buffer);d.setBigUint64(0,flags);d.setUint32(8,n);return b};const session=new Uint8Array(12);const d=new DataView(session.buffer);d.setUint32(0,0x80000000);d.setUint32(4,640);d.setUint32(8,480);const parts=[Uint8Array.of(0x68,0x32,0x36,0x34),session,header(1n<<62n,config.length),config,header((1n<<61n)|9n,idr.length),idr];const events=[];for(const p of parts)parser.feed(p,e=>events.push(e));for(const e of events)await v.accept(e);const dc=decoders.at(-1);assert.deepEqual(dc.chunks[0].data,KEY);assert.equal(dc.chunks[0].timestamp,9);assert.equal(v.drawable(),null);v.close();});
