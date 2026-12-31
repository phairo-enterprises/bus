import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {setImmediate as settle} from 'node:timers/promises';

const source=readFileSync(new URL('../cave-controls.js',import.meta.url),'utf8');
const feature=source.slice(source.indexOf('let phoneVisit=0;'),source.indexOf('function entryActions()'));
function fixture(request){
    let page=null,active=true;
    const caveBoard={get pageId(){return page?.id;},openPage(next){page=next;},close(){page=null;},openField(){return true;}};
    const document={createElement:()=>({setAttribute(){}})};
    const open=runInNewContext(feature+'\nopenPhoneControl',{window:request?{maxWindowsPhone:{request}}:{},caveBoard,isActive:()=>active,Promise,document});
    return {open,get page(){return page;},close(){caveBoard.close();},inactive(){active=false;}};
}
test('same entry command explains Windows-only availability without a native bridge',()=>{
    assert.match(source,/id:'cave.phone-control',label:'Connect to Phone',run:openPhoneControl/);
    const f=fixture();f.open();
    assert.equal(f.page.description,'Only available on the Windows binary.');
    assert.equal(f.page.items.length,1);
});
test('native detection and explicit selection use opaque IDs, not arbitrary commands',async()=>{
    const calls=[],id='a'.repeat(32),device='Galaxy';
    const f=fixture(async command=>{calls.push(command);return command==='devices'?
        {state:'ready',devices:[{id,label:device},{id:'malicious --shell',label:'wrong'}]}:{state:'embedded'};});
    f.open();await settle();
    assert.deepEqual(calls,['devices']);
    assert.equal(f.page.items[0].label,device);
    assert.equal(f.page.items.length,4);
    f.page.items[0].run();assert.equal(f.page.items[0].label,'Connect full screen');
    f.page.items[0].run();await settle();
    assert.deepEqual(calls,['devices','embed:'+id]);
    assert.equal(f.page.description,'Phone display opened.');
});
test('no-device and unauthorized states remain inside the keyboard',async()=>{
    for(const [state,pattern] of [['no-device',/No Android phone/],['authorization-required',/Authorize USB debugging/]]){
        const f=fixture(async()=>({state}));f.open();await settle();assert.match(f.page.description,pattern);
        assert.equal(f.page.items[0].label,'Refresh phones');
    }
});
test('a detection result cannot reopen a dismissed page',async()=>{
    let release;
    const f=fixture(()=>new Promise(resolve=>{release=resolve;}));f.open();await settle();f.close();
    release({state:'ready',devices:[{id:'b'.repeat(32),label:'Galaxy'}]});await settle();
    assert.equal(f.page,null);
});
test('injected native bridge grants no capability to a child frame, untrusted origin or arbitrary command',async()=>{
    const script=readFileSync(new URL('../local-world/desktop/phone-bridge.js',import.meta.url),'utf8');
    for(const where of ['frame','wrong-origin','right']){
        const sent=[],listeners={};
        const webview={postMessage:v=>sent.push(v),addEventListener:(type,fn)=>listeners[type]=fn};
        const window={chrome:{webview}};window.top=where==='frame'?{}:window;
        runInNewContext(script,{window,location:{origin:where==='wrong-origin'?'https://other.example':'https://backupstrats.com',pathname:'/'},setTimeout,clearTimeout});
        if(where!=='right'){assert.equal(window.maxWindowsPhone,undefined);continue;}
        await assert.rejects(window.maxWindowsPhone.request('external:--shell'),/Unsupported/);
        const result=window.maxWindowsPhone.request('devices');assert.deepEqual(sent,['max-phone.v1:devices']);
        listeners.message({data:{type:'max-phone.v1',state:'no-device'}});
        assert.equal((await result).state,'no-device');
    }
});

test('MAX Console accepts only a selected phone number and named actions',async()=>{
    const calls=[],id='c'.repeat(32);
    const f=fixture(async command=>{calls.push(command);return command==='devices'?{state:'ready',devices:[{id,label:'Galaxy'}]}:{state:'external'};});
    f.open();await settle();
    f.page.items.find(item=>item.id==='console').run();
    f.page.field.value='phone --shell';
    f.page.items[0].run();assert.match(f.page.description,/Unknown/);
    assert.deepEqual(calls,['devices']);
    f.page.items.find(item=>item.id==='console').run();
    f.page.field.value='phone external 1';
    f.page.items[0].run();await settle();
    assert.deepEqual(calls,['devices','external:'+id]);
});
