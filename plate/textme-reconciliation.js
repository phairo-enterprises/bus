import {receiptLink} from './textme-records.js';
import {fingerprint} from './textme-package.js';

// Inputs are decimal literals validated by the TextMe/1 codec. Preserve the
// greatest reported precision, even beyond the range of an IEEE-754 number.
function total(amounts) {
  if(!amounts.length)return null;
  const parts=amounts.map(amount=>amount.split('.'));
  const scale=parts.reduce((max,[,fraction=''])=>Math.max(max,fraction.length),0);
  let units=0n;
  for(const [whole,fraction=''] of parts)units+=BigInt(whole+fraction.padEnd(scale,'0'));
  const text=units.toString().padStart(scale+1,'0');
  return scale?text.slice(0,-scale)+'.'+text.slice(-scale):text;
}

export async function reconcileTextMe(selected,rows) {
  const id=selected.kind==='invoice'?selected.id:selected.invoiceId;
  const sources=[],receipts=[],wrongKind=[];
  for(const row of rows){
    const r=row.record;
    if(r.id===id){
      const candidate={...row,hash:await fingerprint(r),amounts:[]};
      if(r.kind==='invoice')sources.push(candidate);
      else wrongKind.push(candidate);
    }
    if(r.kind==='receipt'&&r.invoiceId===id)
      receipts.push({...row,hash:await fingerprint(r)});
  }
  const byHash=new Map(sources.map(s=>[s.hash,s]));
  for(const receipt of receipts){
    const r=receipt.record,source=byHash.get(r.invoiceHash);
    receipt.status=!sources.length&&!wrongKind.length?'Missing source':
      source && await receiptLink([source.record],r)==='linked'?'Verified source':'Source conflict';
    receipt.counted=receipt.status==='Verified source'&&!receipt.conflict;
    if(receipt.counted)source.amounts.push(r.amount);
  }
  for(const source of sources)source.total=total(source.amounts);
  return {id,sources,receipts,wrongKind};
}

export function reconciliationView(report) {
  const details=['Invoice ID · '+report.id,'Reported amounts only. Payment and settlement remain undetermined.'];
  const rows=[];
  function describe(row){
    const {record:r,hash,copies,conflict}=row;
    rows.push(row);
    details.push('',rows.length+'. '+[r.kind,r.id,r.issuedAt].join(' · '),
      r.issuer+' → '+r.recipient+' · '+r.amount+' '+r.unit,hash);
    if(copies>1)details.push(copies+' exact copies · one document');
    if(conflict)details.push('Conflicting ID · variants retained separately');
  }
  if(!report.sources.length)details.push('No matching invoice available.');
  for(const source of report.sources){
    describe(source);
    details.push(source.total===null?'No eligible receipt amounts.':
      'Verified receipt total by source fingerprint · '+source.total+' '+source.record.unit+' · '+source.amounts.length+' distinct receipts');
  }
  for(const row of report.wrongKind){
    describe(row);details.push('Source ID belongs to a receipt.');
  }
  for(const receipt of report.receipts){
    describe(receipt);
    details.push('Referenced invoice · '+receipt.record.invoiceHash,
      receipt.status+(receipt.counted?' · counted once':' · excluded from totals'));
  }
  if(!report.receipts.length)details.push('No receipts reference the invoice.');
  return {rows,description:details.join('\n')};
}
