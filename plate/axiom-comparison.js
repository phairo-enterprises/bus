import {reviewEvidenceRow,reviewEvidenceSummary} from '../axiom-gauge/community.mjs';

const normalized=value=>typeof value==='string'?value.normalize('NFKC').toLowerCase():null;
const text=value=>typeof value==='string'&&value.trim().length>0;
const validScore=value=>value===null||Number.isInteger(value)&&value>=0&&value<=4;

// The first page fixes the upper bound. Appended reviews belong to a new comparison.
export function extendComparison(previous,{categoryId,subject,id,scope},page){
  const offset=previous?.rows.length??0,total=previous?.total??page.total;
  const rows=previous?.rows.slice()??[],ids=new Set(rows.map(row=>row.id));
  const fail=()=>{throw Error('The evidence page differs from the selected review group. Reopen the comparison.');};
  if(previous&&(previous.origin!==id||previous.categoryId!==categoryId||previous.subject!==subject||previous.scope!==page.scope))fail();
  if(page.scope!==scope||page.categoryId!==categoryId||normalized(page.subject)!==normalized(subject)||
      !Number.isSafeInteger(total)||total<0||page.total!==total||!Array.isArray(page.reviews)||
      page.reviews.length>24||(!page.reviews.length&&offset<total))fail();
  for(const row of page.reviews){
    if(row?.type!=='review'||row.categoryId!==categoryId||normalized(row.subject)!==normalized(subject)||
      !text(row.id)||ids.has(row.id)||!validScore(row.timely)||!validScore(row.timeless)||
      (row.source!=null&&(!text(row.source.reference)||!text(row.source.outlet))))fail();
    rows.push(reviewEvidenceRow(row));ids.add(row.id);
  }
  if(rows.length>total||(rows.length===total?page.nextOffset!=null:page.nextOffset!==rows.length))fail();
  return {categoryId,subject,scope:page.scope,origin:id,total,rows,excluded:previous?.excluded??[]};
}

export function freezeComparison({categoryId,subject,scope,origin,total,rows,excluded}){
  const skip=new Set(excluded);
  const selected=rows.filter(row=>!skip.has(row.id));
  const report=reviewEvidenceSummary(selected,{categoryId,subject,complete:selected.length===total});
  return structuredClone({schema:1,scope,origin,categoryId,subject,total,loaded:rows.length,rows:selected,report});
}
