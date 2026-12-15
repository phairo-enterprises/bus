import {createHash} from 'node:crypto';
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

test('both entries recover the issued board before opening local data, without a second layout',async()=>{
  const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
  const ui=read('plate/plate-ui.js'), editor=read('plate/plate-touch.js');
  const load=ui.slice(ui.indexOf('async function requireCommandBoard()'),ui.indexOf('if(!program)await requireCommandBoard();'));
  assert.ok(load.length && ui.indexOf('if(!program)await requireCommandBoard();')<ui.indexOf('createLocalDemoSave(window)'));
  const retired=/max-(?:key-(?:menu|editor|layer|movement-modes)|game-(?:key|stick))|createTouchDeck|plate-touch\.css|pDeck\.create/;
  for(const source of [ui,editor,...['plate/locus-shell.css','plate/tesseract-shell.css','plate/shell-game.css',
    'plate/locus/game-type.css','plate/locus/keycaps.css','command-board.css'].map(read)])assert.doesNotMatch(source,retired);
  const origin='https://backupstrats.com';
  for(const file of ['index.html','plate/index.html']){
    const html=read(file);
    assert.doesNotMatch(html,retired);
    const paths=['/qwerty-presentation.js','/command-layout.js','/command-board.js','/plate/plate-touch.js'];
    const source=[...html.matchAll(/<script\b[^>]*src="([^"]+)"/g)].map(m=>new URL(m[1],origin)).filter(u=>paths.includes(u.pathname));
    assert.deepEqual(source.map(u=>u.pathname),paths);
    const board={MAXKeyboardLayout:{rows:[]},MAXControlLayout(){},MAXCommandBoard:{create(){}},MAXTouchDeck:{keyboard(){}}};
    for(const missing of [null,...Object.keys(board),'all','persistent']){
      const sent=[], win={...board};
      if(missing==='all')for(const key in win)delete win[key];
      else delete win[missing==='persistent'?'MAXCommandBoard':missing];
      const document={scripts:[{src:'https://example.org/command-board.js'},...source.map(u=>({src:u.href}))],
        createElement(tag){assert.equal(tag,'script');return {};},
        head:{append(node){
          sent.push(node.src);
          if(missing==='persistent'){node.onerror();return;}
          const key=Object.keys(board)[paths.indexOf(new URL(node.src).pathname)];
          win[key]=board[key];node.onload();
        }}};
      const start=new Script(load+'\nrequireCommandBoard()').runInNewContext({window:win,document,location:{origin},URL});
      if(missing==='persistent'){
        await assert.rejects(start,/Unavailable entry script/);
        assert.deepEqual(sent,[source[2].href]);
      }else{
        await start;
        assert.deepEqual(win,board);
        assert.deepEqual(sent,missing==='all'?source.map(u=>u.href):missing?[source[Object.keys(board).indexOf(missing)].href]:[]);
      }
    }
  }
});

test('the cave and command captions keep the reading face while physical legends use the archived display stack',()=>{
  const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
  const game=read('plate/locus/game-type.css'),keys=read('plate/locus/keycaps.css');
  const stack='"Locus Bitmap", "Locus Text", ui-monospace, monospace';
  assert.match(read('style.css'),/#immersion-prompt\s*\{[^}]*font-family:\s*monospace\s*;/);
  assert.equal(game.match(/--immersion-reading:\s*([^;]+)/)?.[1],'"Locus Text", ui-monospace, monospace');
  assert.equal(game.match(/--locus-display:\s*([^;]+)/)?.[1],stack);
  assert.equal(keys.match(/--key-legend:\s*([^;]+)/)?.[1],stack);
  const routes=new Map();
  for(const [,list,face] of game.matchAll(/:where\(([^(){}]+)\)\s*\{\s*--game-face:\s*var\(([^)]+)\)/g)){
    for(const selector of list.split(','))routes.set(selector.trim(),face);
  }
  for(const selector of ['button','kbd','.world-name','.court-marquee','.cb-title','.slot-tag'])
    assert.equal(routes.get(selector),'--locus-display',selector);
  for(const selector of ['input','textarea','output','.cb-key-name','.cb-binding','.world-speech','#race'])
    assert.equal(routes.get(selector),'--immersion-reading',selector);
  assert.match(game,/\.command-board kbd::after\s*\{\s*font-family:\s*var\(--locus-display\) !important/);
  for(const title of ['index.html','plate/index.html']){
    const style=read(title).match(/<link\b[^>]*href="\/plate\/locus\/game-type\.css[^"]*"[^>]*>/)?.[0];
    assert.ok(style,title);
    assert.equal(style.includes('media="not all"'),title==='index.html');
  }
});

test('mounted captions, the bumper and baked labels share Locus with the keyboard',()=>{
  const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
  for(const path of ['command-board.css','plate/locus-shell.css','plate/shell-game.css','plate/plate.css',
    'plate/guest-cabinet.css','plate/spatial-chat.css','tutorial-panel.css','plate/locus/keycaps.css','plate/plate-pointer.js',
    'arcade-entry.css']){
    const css=read(path);
    const mounted=path==='arcade-entry.css'?css.slice(css.indexOf('#live-car-entry {')):css;
    const families=[...mounted.matchAll(/font(?:-family)?:\s*([^;{}]+)/g)].map(m=>m[1]);
    assert.ok(families.length,path);
    for(const family of families){
      assert.doesNotMatch(family,/Consolas|system-ui|IBM Plex|Arial/i,path);
      if(/monospace|sans-serif/.test(family))assert.match(family,/Locus (?:Bitmap|Text)/,path+' '+family);
    }
  }
  for(const path of ['android-atlas','android-world','bonus-map-panel','tutorial-movement','workshop-mesh-preview']){
    const src=read('plate/'+path+'.js');
    assert.match(src,/locus(?:Reading|Text)\.fill\(/,path);
    assert.doesNotMatch(src,/\.(?:fill|stroke)Text\(/,path);
  }
  const cave=read('cave-controls.js');
  assert.match(cave,/const painter = globalThis\.MAXLocusText/);
  assert.equal(cave.match(/paintControl\(context, labelText/g).length,2);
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

test('cold keyboard face imports use one content address per original font and preserve the archived binaries',()=>{
  const root=new URL('../',import.meta.url),read=name=>readFileSync(new URL(name,root));
  const manifest=JSON.parse(read('map-stream-manifest.json'));
  const styles=new Set();
  for(const entry of ['command-board.css','plate/locus/locus.css','plate/locus/game-type.css','plate/locus/keycaps.css']){
    const css=read(entry).toString('utf8');
    for(const [,path] of css.matchAll(/^@import\s+url\(['"]([^'"]+)['"]\);/gm)){
      const url=new URL(path,new URL(entry,root));
      const hash=createHash('sha256').update(readFileSync(url)).digest('hex');
      assert.equal(url.search,'?asset='+hash);
      styles.add(url.href);
    }
  }
  assert.equal(styles.size,3);
  for(const [name,sheet] of [['locus.woff','display-fonts.css'],['locus-text.woff','text-font.css']]){
    const css=read('plate/locus/'+sheet).toString('utf8');
    const primary=css.match(/src:\s*url\(['"]data:font\/woff;base64,([A-Za-z0-9+/=]+)['"]\)\s*format\(['"]woff['"]\),/);
    assert.ok(primary,name);
    assert.deepEqual(Buffer.from(primary[1],'base64'),read('plate/locus/'+name));
    assert.ok(css.includes("url('./"+name+"') format('woff');"));
    const file='plate/locus/'+name;
    assert.equal(manifest.files['/'+file].integrity,'sha256-'+createHash('sha256').update(read(file)).digest('base64'));
    assert.equal(manifest.startup.includes('/'+file),true);
  }
});
