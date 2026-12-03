import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeAudioEntry,spokenAudioEntry} from '../plate/chat-audio.js';

test('each transcribed word carries only its own recorded samples',()=>{
  const samples=new Float32Array(16000);
  function tone(start,end,hz){
    for(let i=start;i<end;i++)samples[i]=.4*Math.sin(2*Math.PI*hz*i/16000);
  }
  tone(1000,5500,220);tone(7300,13000,440);
  const entry=spokenAudioEntry(samples,'first second','en');
  assert.deepEqual(normalizeAudioEntry(entry),entry);
  assert.deepEqual(entry.words.map(w=>w.text),['first','second']);
  const tones=entry.words.map(word=>{
    const wav=Buffer.from(word.data,'base64');
    assert.equal(wav.toString('ascii',0,4),'RIFF');
    assert.equal(wav.readUInt32LE(40),wav.length-44);
    let crossings=0,active=0;
    for(let i=46;i<wav.length;i+=2){
      const p=wav.readInt16LE(i-2),v=wav.readInt16LE(i);
      if(p<=0 && v>0)crossings++;
      if(v || p)active++;
    }
    return crossings*16000/active;
  });
  assert.ok(Math.abs(tones[0]-220)<6);
  assert.ok(Math.abs(tones[1]-440)<6);
  assert.throws(()=>spokenAudioEntry(new Float32Array(5000),'silent','en'),/audible/);
  assert.equal(normalizeAudioEntry({...entry,text:'unrelated label'}),null);
  assert.equal(normalizeAudioEntry({...entry,words:[{text:'first',data:entry.words[0].data.replace(/^U/,'R')},entry.words[1]]}),null);
});

test('incoming attachments accept only bounded inline audio and named entries',()=>{
  const named={kind:'audio',text:'bell.wav',mime:'audio/wav',data:'AQI='};
  assert.deepEqual(normalizeAudioEntry({...named,url:'https://example.invalid'}),named);
  for(const invalid of [{data:'http://x'},{data:'AQ=E'},{data:'=AAA'},{data:''},
      {data:'A'.repeat(4*Math.ceil(512*1024/3))},{mime:'text/html'},{text:'  '},{words:[]}]){
    assert.equal(normalizeAudioEntry({...named,...invalid}),null);
  }
});
