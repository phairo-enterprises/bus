// The original Locus Focus / locus_render.c 5×7 masks, used by both game entry points.
// Canvas labels cache a single ink strip per line. The active scene still owns its Three textures.
(() => {
  if (globalThis.MAXLocusText) return;
  const masks = {
    "0": [14,17,19,21,25,17,14],
    "1": [4,12,4,4,4,4,14],
    "2": [14,17,1,2,4,8,31],
    "3": [30,1,1,14,1,1,30],
    "4": [2,6,10,18,31,2,2],
    "5": [31,16,16,30,1,1,30],
    "6": [14,16,16,30,17,17,14],
    "7": [31,1,2,4,8,8,8],
    "8": [14,17,17,14,17,17,14],
    "9": [14,17,17,15,1,1,14],
    " ": [0,0,0,0,0,0,0],
    "A": [14,17,17,31,17,17,17],
    "B": [30,17,17,30,17,17,30],
    "C": [15,16,16,16,16,16,15],
    "D": [30,17,17,17,17,17,30],
    "E": [31,16,16,30,16,16,31],
    "F": [31,16,16,30,16,16,16],
    "G": [15,16,16,23,17,17,15],
    "H": [17,17,17,31,17,17,17],
    "I": [31,4,4,4,4,4,31],
    "J": [7,2,2,2,18,18,12],
    "K": [17,18,20,24,20,18,17],
    "L": [16,16,16,16,16,16,31],
    "M": [17,27,21,21,17,17,17],
    "N": [17,25,21,19,17,17,17],
    "O": [14,17,17,17,17,17,14],
    "P": [30,17,17,30,16,16,16],
    "Q": [14,17,17,17,21,18,13],
    "R": [30,17,17,30,20,18,17],
    "S": [15,16,16,14,1,1,30],
    "T": [31,4,4,4,4,4,4],
    "U": [17,17,17,17,17,17,14],
    "V": [17,17,17,17,17,10,4],
    "W": [17,17,17,21,21,21,10],
    "X": [17,17,10,4,10,17,17],
    "Y": [17,17,10,4,4,4,4],
    "Z": [31,1,2,4,8,16,31],
    ":": [0,4,4,0,4,4,0],
    ".": [0,0,0,0,0,6,6],
    ",": [0,0,0,0,6,4,8],
    "-": [0,0,0,31,0,0,0],
    "_": [0,0,0,0,0,0,31],
    "/": [1,2,2,4,8,8,16],
    "\\": [16,8,8,4,2,2,1],
    "[": [14,8,8,8,8,8,14],
    "]": [14,2,2,2,2,2,14],
    "(": [2,4,8,8,8,4,2],
    ")": [8,4,2,2,2,4,8],
    "+": [0,4,4,31,4,4,0],
    "=": [0,31,0,31,0,0,0],
    ">": [16,8,4,2,4,8,16],
    "<": [1,2,4,8,4,2,1],
    "?": [14,17,1,2,4,0,4],
    "#": [10,31,10,10,31,10,0],
    "!": [4,4,4,4,4,0,4],
    "|": [4,4,4,4,4,4,4],
    "*": [0,21,14,31,14,21,0],
    "^": [4,10,17,0,0,0,0],
    "°": [4,10,4,0,0,0,0]
  };
  // Also consumed as JSON by the mixed-case Locus Text font builder.
  const readingMasks = {
    "a": [0,0,14,1,15,17,15],
    "b": [16,16,22,25,17,17,30],
    "c": [0,0,14,17,16,17,14],
    "d": [1,1,13,19,17,17,15],
    "e": [0,0,14,17,31,16,14],
    "f": [6,9,8,28,8,8,8],
    "g": [0,0,15,17,17,15,1,14],
    "h": [16,16,22,25,17,17,17],
    "i": [4,0,12,4,4,4,14],
    "j": [2,0,6,2,2,2,18,12],
    "k": [16,16,18,20,24,20,18],
    "l": [12,4,4,4,4,4,14],
    "m": [0,0,26,21,21,17,17],
    "n": [0,0,22,25,17,17,17],
    "o": [0,0,14,17,17,17,14],
    "p": [0,0,30,17,17,30,16,16],
    "q": [0,0,15,17,17,15,1,1],
    "r": [0,0,22,25,16,16,16],
    "s": [0,0,15,16,14,1,30],
    "t": [8,8,28,8,8,9,6],
    "u": [0,0,17,17,17,19,13],
    "v": [0,0,17,17,17,10,4],
    "w": [0,0,17,17,21,21,10],
    "x": [0,0,17,10,4,10,17],
    "y": [0,0,17,17,17,15,1,14],
    "z": [0,0,31,2,4,8,31],
    "@": [14,17,23,21,23,16,14],
    "#": [10,10,31,10,31,10,10],
    "$": [4,15,20,14,5,30,4],
    "%": [25,26,2,4,8,11,19],
    "&": [12,18,20,8,21,18,13],
    "*": [0,21,14,31,14,21,0],
    "\"": [10,10,0,0,0,0,0],
    "'": [4,4,0,0,0,0,0],
    ";": [0,0,4,0,0,4,8],
    "^": [4,10,17,0,0,0,0],
    "`": [8,4,0,0,0,0,0],
    "{": [3,4,4,8,4,4,3],
    "}": [24,4,4,2,4,4,24],
    "|": [4,4,4,4,4,4,4],
    "~": [0,0,9,22,0,0,0],
    "–": [0,0,0,14,0,0,0],
    "—": [0,0,0,31,0,0,0],
    "…": [0,0,0,0,0,0,21],
    "‘": [2,4,4,0,0,0,0],
    "’": [4,4,8,0,0,0,0],
    "“": [9,18,18,0,0,0,0],
    "”": [9,9,18,0,0,0,0],
    "·": [0,0,0,4,0,0,0],
    "×": [0,17,10,4,10,17,0],
    "−": [0,0,0,31,0,0,0],
    "←": [0,4,8,31,8,4,0],
    "→": [0,4,2,31,2,4,0],
    "↑": [0,4,14,21,4,4,0],
    "↓": [0,4,4,21,14,4,0]
  };
  const aliases = {'’':"'",'‘':"'",'“':'"','”':'"','\u00a0':' ','−':'-'};
  const cacheByDocument = new WeakMap();
  const labelCanvases = new WeakSet();
  const cacheLimit = 192;
  const advance = 6, height = 7;

  function rows(character,reading) {
    if(reading && readingMasks[character])return readingMasks[character];
    const key = aliases[character] ?? (character >= 'a' && character <= 'z' ? character.toUpperCase() : character);
    return masks[key] ?? readingMasks[character];
  }
  function supported(ctx,text) {
    // Shape entire complex-script lines with the host text shaper, including bidi and combining marks.
    return Boolean(ctx.canvas?.ownerDocument && ctx.drawImage && text.length <= 256 &&
      Array.from(text).every(character => rows(character)));
  }
  function scale(ctx) {
    const px = Number(/([\d.]+)px\b/.exec(ctx.font)?.[1] ?? 12);
    return Math.max(1,Math.round(px/9));
  }
  function width(ctx,value) {
    const text=String(value);
    return supported(ctx,text) ? text.length*advance*scale(ctx) : ctx.measureText(text).width;
  }
  function strip(doc,text,color,outline,reading) {
    let cache=cacheByDocument.get(doc);
    if (!cache) { cache=new Map();cacheByDocument.set(doc,cache); }
    const key=JSON.stringify([text,color,outline,reading]);
    if (cache.has(key)) {
      const hit=cache.get(key);cache.delete(key);cache.set(key,hit);return hit;
    }
    const pad=outline?1:0,canvas=doc.createElement('canvas');
    canvas.width=Math.max(1,text.length*advance+pad*2);canvas.height=height+(reading?1:0)+pad*2;
    const paint=canvas.getContext('2d');
    paint.fillStyle=color;
    for (let n=0;n<text.length;n++) {
      const glyph=rows(text[n],reading);
      for (let y=0;y<glyph.length;y++) {
        const bits=glyph[y];
        for (let x=0;x<5;x++)if(bits & (16 >> x))
          paint.fillRect(n*advance+x,y,1+pad*2,1+pad*2);
      }
    }
    if (cache.size>=cacheLimit) cache.delete(cache.keys().next().value);
    cache.set(key,canvas);return canvas;
  }
  function paint(ctx,value,x,y,maxWidth,outline,reading) {
    const text=String(value);
    if (!text || maxWidth<=0) return;
    const color=outline?ctx.strokeStyle:ctx.fillStyle;
    if (!supported(ctx,text) || typeof color!=='string') {
      const method=outline?'strokeText':'fillText';
      if(maxWidth===undefined)ctx[method](text,x,y);else ctx[method](text,x,y,maxWidth);
      return;
    }
    const zoom=scale(ctx),cells=text.length*advance;
    const sx=maxWidth===undefined?zoom:Math.min(zoom,maxWidth/cells);
    const w=cells*sx,align=ctx.textAlign,rtl=ctx.direction==='rtl';
    if (align==='center')x-=w/2;
    else if (align==='right'||(rtl?align==='start':align==='end'))x-=w;
    if (ctx.textBaseline==='middle')y-=height*zoom/2;
    else if (!['top','hanging'].includes(ctx.textBaseline))y-=height*zoom;
    const bitmap=strip(ctx.canvas.ownerDocument,text,color,outline,reading);
    labelCanvases.add(ctx.canvas);
    if(outline){x-=sx;y-=zoom;}
    const smoothing=ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(bitmap,Math.round(x),Math.round(y),bitmap.width*sx,bitmap.height*zoom);
    ctx.imageSmoothingEnabled=smoothing;
  }
  const painter=reading=>Object.freeze({width,fill:(ctx,text,x,y,limit)=>paint(ctx,text,x,y,limit,false,reading),
    stroke:(ctx,text,x,y,limit)=>paint(ctx,text,x,y,limit,true,reading)});
  globalThis.MAXLocusText=Object.freeze({...painter(false),reading:painter(true),isLabelCanvas:canvas=>labelCanvases.has(canvas)});
})();
