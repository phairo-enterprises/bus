// Bounded JSON admission pass. Duplicate decoded member names reject before
// JSON.parse can erase them. No evaluation, imports, callbacks or revivers.
export function parseStrictJson(text,maxBytes=524288){
 const bad=()=>{throw new SyntaxError('Invalid, duplicate-member or over-depth JSON');};
 if(typeof text!=='string'||!Number.isSafeInteger(maxBytes)||maxBytes<1||new TextEncoder().encode(text).length>maxBytes)bad();
 let i=0;const ws=()=>{while(i<text.length&&/[\x20\t\n\r]/.test(text[i]))i++;};
 function string(){if(text[i]!== '"')bad();const start=i++;while(i<text.length){const c=text.charCodeAt(i++);if(c===34){try{return JSON.parse(text.slice(start,i));}catch{bad();}}if(c<32)bad();if(c===92){if(i>=text.length)bad();const e=text[i++];if(e==='u'){if(!/^[0-9a-fA-F]{4}$/.test(text.slice(i,i+4)))bad();i+=4;}else if(!'"\\/bfnrt'.includes(e))bad();}}bad();}
 function value(depth){if(depth>32)bad();ws();const c=text[i];if(c==='{'){i++;ws();const keys=new Set();if(text[i]==='}'){i++;return;}for(;;){ws();const key=string();if(keys.has(key))bad();keys.add(key);ws();if(text[i++]!==':')bad();value(depth+1);ws();const sep=text[i++];if(sep==='}')return;if(sep!==',')bad();}}
 if(c==='['){i++;ws();if(text[i]===']'){i++;return;}for(;;){value(depth+1);ws();const sep=text[i++];if(sep===']')return;if(sep!==',')bad();}}
 if(c==='"'){string();return;}for(const literal of ['true','false','null']){if(text.startsWith(literal,i)){i+=literal.length;return;}}
 const number=/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(i));if(number){i+=number[0].length;return;}bad();}
 value(0);ws();if(i!==text.length)bad();return JSON.parse(text);
}
