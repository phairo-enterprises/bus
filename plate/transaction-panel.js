import {readNetworkReceipts} from './network-receipts.js';

const integer=new Intl.NumberFormat();
const when=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',second:'2-digit',month:'short',day:'numeric'});
function element(tag,text) {
  const node=document.createElement(tag);
  if(text!==undefined) node.textContent=text;
  return node;
}
function measure(value,suffix) {
  if(typeof value==='string' && /^\d+$/.test(value)) return integer.format(BigInt(value))+suffix;
  return typeof value==='number' && Number.isFinite(value) ? integer.format(value)+suffix : 'Unmeasured';
}
function price(quote) {
  const digits=quote.subunits.padStart(quote.decimals+1,'0'),places=quote.decimals;
  return (places?digits.slice(0,-places)+'.'+digits.slice(-places):digits)+' '+quote.unit;
}
function costTerms(row) {
  const rates=row.rates;
  const terms=[rates?rates.fixed:'base'];
  for(const [field,label] of [['requestBytes','send'],['responseBytes','receive'],['executionUs','CPU'],['energy','energy']]){
    if(rates?.[field]==='0') continue;
    const units=row[field]??('unmeasured '+label);
    terms.push(units+' × '+(rates?rates[field]:label+' rate'));
  }
  return terms.join(' + ');
}

export function transactionPanel(browser=window) {
  const root=element('section'), summary=element('p'), rows=element('ol');
  const nav=element('div'), newer=element('button','Newer'), older=element('button','Older');
  const refresh=element('button','Refresh');
  root.className='transaction-panel';
  summary.setAttribute('role','status');
  nav.className='transaction-nav';
  for(const control of [newer,older,refresh]) {control.type='button';nav.append(control);}
  root.append(summary,rows,nav);
  const pages=[undefined];
  let next, generation=0;
  async function load() {
    const owner=++generation;
    newer.disabled=older.disabled=refresh.disabled=true;
    summary.textContent='Reading network receipts…';
    try {
      const result=await readNetworkReceipts(browser,{before:pages.at(-1),limit:25});
      if(owner!==generation) return;
      rows.replaceChildren();
      for(const row of result.rows) {
        const entry=element('li'), heading=element('strong',row.operation+' · '+row.transport);
        const time=Number.isFinite(row.at)?when.format(new Date(row.at)):'';
        const outcome=[time,row.outcome,row.status].filter(v=>v!==null && v!==undefined && v!=='').join(' · ');
        entry.append(heading,element('small',outcome),
          element('span','Payload sent '+measure(row.requestBytes,' B')+' · received '+measure(row.responseBytes,' B')));
        if(row.executionUs!=null || row.energy!=null) entry.append(element('span',
          [row.executionUs!=null?'Execution '+measure(row.executionUs,' µs'):'',row.energy!=null?'Energy '+String(row.energy):''].filter(Boolean).join(' · ')));
        if(row.estimate) entry.append(element('span','Estimated cost '+price(row.estimate)+' · '+row.tariff));
        const detail=element('details');
        detail.append(element('summary','Cost calculation'),element('span',costTerms(row)),
          element('span',row.charge==null?'No settled charge recorded.':'Settled charge '+String(row.charge)));
        entry.append(detail);
        rows.append(entry);
      }
      summary.textContent=result.rows.length ? 'Network transactions recorded on this device.' : 'No network transactions recorded on this device yet.';
      if(result.evicted) summary.textContent+=' Older receipts have expired from local storage.';
      next=result.nextBefore;
    } catch {
      next=undefined;
      summary.textContent='The local receipt history could not be opened.';
    } finally {
      if(owner===generation){refresh.disabled=false;newer.disabled=pages.length<2;older.disabled=next==null;}
    }
  }
  newer.onclick=()=>{if(pages.length>1) pages.pop();void load();};
  older.onclick=()=>{if(next!=null) pages.push(next);void load();};
  refresh.onclick=()=>{pages.splice(1);void load();};
  void load();
  return root;
}
