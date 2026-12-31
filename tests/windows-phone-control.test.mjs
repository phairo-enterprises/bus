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
    f.page.items[0].run();assert.equal(f.page.items[0].label,'View phone');
    assert.equal(f.page.items[1].label,'Connect and control');
    f.page.items[1].run();await settle();
    assert.deepEqual(calls,['devices','embed:'+id]);
    assert.equal(f.page.description,'Phone display opened.');
});
test('view, control and standalone choices retain distinct verbs without fullscreen-only labels',async()=>{
    const id='d'.repeat(32);
    for(const [choice,verb,state] of [['view','view','embedded'],['full','embed','embedded'],['external','external','external']]){
        const calls=[],f=fixture(async command=>{
            calls.push(command);
            return command==='devices'?{state:'ready',devices:[{id,label:'Galaxy'}]}:{state};
        });
        f.open();await settle();f.page.items[0].run();
        const action=f.page.items.find(item=>item.id===choice);
        assert.doesNotMatch(action.label,/full[ -]?screen/i);
        action.run();await settle();
        assert.deepEqual(calls,['devices',verb+':'+id]);
    }
});
test('native phone mirroring does not force fullscreen or alter host geometry on close',()=>{
    const native=readFileSync(new URL('../local-world/desktop/PhoneMirror.cs',import.meta.url),'utf8');
    // Embedded scrcpy is a child surface, not a borderless/maximized host.
    assert.doesNotMatch(native,/--fullscreen\b|owner\.(?:FormBorderStyle|WindowState|ClientSize|Size|Bounds|Location)\s*=/);
    assert.match(native,/useSurface\?" --window-borderless":""/);
    assert.match(native,/screen\.Resize\s*\+=\s*\(s,e\)\s*=>\s*Fit\(\)/);
    assert.match(native,/MoveWindow\(child,0,0,screen\.ClientSize\.Width,screen\.ClientSize\.Height,true\)/);
    assert.match(native,/interactive\?"":" --no-control"/);
    assert.match(native,/MessageBox\.Show\(owner,permission\+selected\.Label/);
    assert.match(native,/if\(embedded\)\{embedded=false;surface\.Visible=false;/);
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
        const window={chrome:{webview},dispatchEvent(){}};window.top=where==='frame'?{}:window;
        let seq=0;const crypto={getRandomValues:a=>a.fill(++seq)};
        runInNewContext(script,{window,crypto,CustomEvent:class {},location:{origin:where==='wrong-origin'?'https://other.example':'https://backupstrats.com',pathname:'/'},setTimeout,clearTimeout});
        if(where!=='right'){assert.equal(window.maxWindowsPhone,undefined);continue;}
        await assert.rejects(window.maxWindowsPhone.request('external:--shell'),/Unsupported/);
        const result=window.maxWindowsPhone.request('devices');const first='01'.repeat(16);
        assert.deepEqual(sent,['max-phone.v1:'+first+':devices']);
        listeners.message({data:{type:'max-phone.v1',requestId:first,result:{state:'no-device'}}});
        assert.equal((await result).state,'no-device');
        const old=window.maxWindowsPhone.request('devices');const oldId='02'.repeat(16);
        const cancelled=assert.rejects(old,/cancelled/);
        const stop=window.maxWindowsPhone.request('stop');const stopId='03'.repeat(16);
        await cancelled;
        listeners.message({data:{type:'max-phone.v1',requestId:oldId,result:{state:'ready'}}});
        listeners.message({data:{type:'max-phone.v1',requestId:stopId,result:{state:'stopped'}}});
        assert.equal((await stop).state,'stopped');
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

test('native phone parking handshake matches the active request and releases exactly that hold',async()=>{
    const script=readFileSync(new URL('../local-world/desktop/phone-bridge.js',import.meta.url),'utf8');
    const sent=[],events=[],listeners={};
    const webview={postMessage:v=>sent.push(v),addEventListener:(type,fn)=>listeners[type]=fn};
    const window={chrome:{webview},dispatchEvent:e=>events.push(e.detail)};window.top=window;
    const crypto={getRandomValues:a=>a.fill(5)};
    const CustomEvent=class{constructor(type,options){this.type=type;this.detail=options.detail;}};
    runInNewContext(script,{window,crypto,CustomEvent,location:{origin:'https://backupstrats.com',pathname:'/'},setTimeout,clearTimeout});
    const requestId='05'.repeat(16),device='a'.repeat(32);
    const answer=window.maxWindowsPhone.request('view:'+device);
    const event=(id,state)=>listeners.message({data:{type:'max-phone.v1',requestId:id,result:{state}}});
    event('06'.repeat(16),'prepare');assert.equal(events.length,0);
    event(requestId,'prepare');assert.equal(events[0].active,true);
    assert.equal(sent[1],'max-phone.v1:'+requestId+':parked');
    event(requestId,'embedded');assert.equal((await answer).state,'embedded');
    event('06'.repeat(16),'released');assert.equal(events.length,1);
    event(requestId,'released');assert.equal(events[1].active,false);
});
