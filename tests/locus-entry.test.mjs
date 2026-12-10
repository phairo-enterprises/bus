import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import test from 'node:test';

test('archived text consumers load after their painter and the new title loads only the command keyboard',()=>{
  const root=new URL('../',import.meta.url);
  for(const title of ['index.html','plate/index.html']){
    const html=readFileSync(new URL(title,root),'utf8');
    const scripts=[...html.matchAll(/<script\b([^>]+)>/g)]
      .map(match=>match[1]).filter(attrs=>!attrs.includes('type="module"'))
      .map(attrs=>attrs.match(/\bsrc="(\/[^"?#]+)/)?.[1]).filter(Boolean);
    const painter=scripts.indexOf('/plate/locus-paint.js');
    if(title==='plate/index.html'){
      assert.ok(painter>=0,title);
      for(const target of ['/plate/observation-map.js','/qwerty-presentation.js']){
        assert.ok(scripts.indexOf(target)>painter,title+' '+target);
      }
    }else{
      assert.equal(painter,-1);
      assert.ok(!scripts.includes('/plate/observation-map.js'));
      const keyboard=scripts.indexOf('/qwerty-presentation.js');
      assert.ok(keyboard>=0 && keyboard<scripts.indexOf('/command-board.js'));
    }
    for(const path of scripts){
      new Script(readFileSync(new URL(path.slice(1),root),'utf8'),{filename:path});
    }
  }
});
