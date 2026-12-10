import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import test from 'node:test';

test('the entrance and standalone plate load the raised keyboard faces before immersion',()=>{
  const root=new URL('../',import.meta.url);
  for(const title of ['index.html','plate/index.html']){
    const html=readFileSync(new URL(title,root),'utf8');
    const link=html.match(/<link\b[^>]*href="(\/command-board\.css)(?:[?#][^"]*)?"[^>]*>/);
    assert.ok(link,title);
    assert.doesNotMatch(link[0],/\b(?:media|disabled|data-game-theme)\b/);
    const board=new URL(link[1].slice(1),root);
    const css=readFileSync(board,'utf8');
    const shared=css.match(/^@import\s+url\(['"]([^'"]+)['"]\);/);
    assert.ok(shared,title+' uses the common keyface stylesheet');
    const stylesheet=new URL(shared[1],board);
    const faces=readFileSync(stylesheet,'utf8');
    for(const profile of ['letter','modifier','space']){
      const artwork=faces.match(new RegExp('--cap-'+profile+':\\s*url\\([\'"]([^\'"]+)[\'"]\\)'));
      assert.ok(artwork,profile);
      assert.match(readFileSync(new URL(artwork[1],stylesheet),'utf8'),/<svg\b/);
    }
    assert.match(faces,/\.wire-cap\s*\{[^}]*border-image:\s*var\(--cap-image\)/);
    assert.doesNotMatch(css,/\.wire-cap\s*\{[^}]*display:\s*none/);
    const imports=[...faces.matchAll(/^@import\s+url\(['"]([^'"]+)['"]\);/gm)];
    const fonts=imports.flatMap(([,url])=>{
      const sheet=new URL(url,stylesheet);
      const definitions=readFileSync(sheet,'utf8');
      return [...definitions.matchAll(/url\(['"]([^'"]+\.woff)['"]\)/g)].map(([,file])=>new URL(file,sheet));
    });
    assert.equal(fonts.length,2);
    for(const font of fonts)assert.equal(readFileSync(font).toString('ascii',0,4),'wOFF');
    assert.match(faces,/font:\s*400 16px\/1 var\(--key-legend\)/);
  }
});

test('both game titles load the bitmap painter before classic text consumers',()=>{
  const root=new URL('../',import.meta.url);
  for(const title of ['index.html','plate/index.html']){
    const html=readFileSync(new URL(title,root),'utf8');
    const scripts=[...html.matchAll(/<script\b([^>]+)>/g)]
      .map(match=>match[1]).filter(attrs=>!attrs.includes('type="module"'))
      .map(attrs=>attrs.match(/\bsrc="(\/[^"?#]+)/)?.[1]).filter(Boolean);
    const painter=scripts.indexOf('/plate/locus-paint.js');
    assert.ok(painter>=0,title);
    for(const target of ['/plate/observation-map.js','/qwerty-presentation.js']){
      assert.ok(scripts.indexOf(target)>painter,title+' '+target);
    }
    for(const path of scripts){
      new Script(readFileSync(new URL(path.slice(1),root),'utf8'),{filename:path});
    }
  }
});
