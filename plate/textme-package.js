import {decodeTextMe,encodeTextMe,receiptLink} from './textme-records.js';
import {sha256} from './source-receipt.js';

export const MAX_TEXTME_PACKAGE_BYTES=8*1024*1024;
const schema='TextMe/linked-1';
const compare=(a,b)=>a<b?-1:a>b?1:0;
const guard=(ok,message)=>{if(!ok)throw Error(message);};
export const fingerprint=async record=>'sha256:'+await sha256(encodeTextMe(record));

function checkSize(text) {
  guard(typeof text==='string' && text.length<=MAX_TEXTME_PACKAGE_BYTES &&
    new TextEncoder().encode(text).length<=MAX_TEXTME_PACKAGE_BYTES,'TextMe package exceeds 8 MiB.');
}
function checkLength(list) {
  guard(Array.isArray(list)&&list.length>0&&list.length<=512,'Choose a package of 1–512 TextMe documents.');
}

// Share only the selected record and verified direct links. Neither a matching
// display name nor an invoice ID alone grants access to unrelated local records.
export async function linkedRecords(selected,rows) {
  const records=[selected];
  for(const {record} of rows) {
    const [invoice,receipt]=selected.kind==='invoice'?[selected,record]:[record,selected];
    if(invoice.kind==='invoice' && receipt.kind==='receipt' && receipt.invoiceId===invoice.id &&
        await receiptLink([invoice],receipt)==='linked')records.push(record);
  }
  return records;
}

export async function writeTextMePackage(records) {
  checkLength(records);
  const documents=[];
  for(const record of records){
    const markdown=encodeTextMe(record);
    documents.push({id:record.id,issuedAt:record.issuedAt,fingerprint:'sha256:'+await sha256(markdown),
      source:record.kind==='receipt'?{id:record.invoiceId,fingerprint:record.invoiceHash}:null,markdown});
  }
  documents.sort((a,b)=>compare(a.id,b.id)||compare(a.fingerprint,b.fingerprint));
  const result=JSON.stringify({schema,documents});
  checkSize(result);
  return result;
}

export async function readTextMePackage(text) {
  checkSize(text);
  const data=JSON.parse(text);
  guard(data?.schema===schema,'Unsupported TextMe package.');
  checkLength(data.documents);
  const records=[];
  for(const entry of data.documents){
    const record=decodeTextMe(entry?.markdown);
    guard(encodeTextMe(record)===entry.markdown && record.id===entry.id && record.issuedAt===entry.issuedAt &&
      'sha256:'+await sha256(entry.markdown)===entry.fingerprint,'TextMe package identity or fingerprint mismatch.');
    guard(record.kind==='invoice'?entry.source===null:
      entry.source?.id===record.invoiceId && entry.source?.fingerprint===record.invoiceHash,
      'TextMe package source reference mismatch.');
    records.push(record);
  }
  return records;
}

// Keep the original document in the legacy store. Count identical imports and
// retain other canonical texts separately, without replacing the first copy.
export function historyRows(record,evidence) {
  const variants=evidence?.variants??[];
  return [{record,copies:evidence?.copies??1},...variants]
    .map(row=>({...row,conflict:variants.length>0}))
    .sort((a,b)=>compare(encodeTextMe(a.record),encodeTextMe(b.record)));
}

export function documentHistory(db) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['documents','evidence'],'readonly');
    const documents=tx.objectStore('documents').getAll(),evidence=tx.objectStore('evidence').getAll();
    tx.oncomplete=()=>{
      try {
        const byId=new Map(evidence.result.map(row=>[row.id,row]));
        resolve(documents.result.flatMap(record=>historyRows(record,byId.get(record.id))));
      } catch(error){reject(error);}
    };
    tx.onabort=()=>reject(tx.error||Error('Unable to read TextMe history.'));
  });
}

export function importTextMeRecords(db,records) {
  checkLength(records);
  const groups=new Map();
  for(const record of records){
    const markdown=encodeTextMe(record);
    if(!groups.has(record.id))groups.set(record.id,[]);
    groups.get(record.id).push(markdown);
  }
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['documents','evidence'],'readwrite');
    const docs=tx.objectStore('documents'),evidence=tx.objectStore('evidence');
    const report={added:0,duplicates:0,conflicts:0};
    let failure;
    for(const [id,texts] of groups) {
      const doc=docs.get(id),prior=evidence.get(id);
      prior.onsuccess=()=>{
        try {
          const rows=doc.result?historyRows(doc.result,prior.result):[];
          const index=new Map(rows.map(row=>[encodeTextMe(row.record),row]));
          let original=doc.result?encodeTextMe(doc.result):null;
          for(const markdown of texts.sort()){
            const known=index.get(markdown);
            if(known){known.copies++;report.duplicates++;continue;}
            const record=decodeTextMe(markdown);
            if(!original){original=markdown;docs.add(record);report.added++;}
            else report.conflicts++;
            index.set(markdown,{record,copies:1});
          }
          const {copies}=index.get(original);
          index.delete(original);
          if(index.size||copies>1)evidence.put({id,copies,variants:[...index.values()].map(({record,copies})=>({record,copies}))});
        }catch(error){failure=error;tx.abort();}
      };
    }
    tx.oncomplete=()=>resolve(report);
    tx.onabort=()=>reject(failure||tx.error||Error('TextMe import rolled back.'));
  });
}
