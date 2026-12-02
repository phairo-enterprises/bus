// Optional publisher-declared prices per observation, expressed in integer
// subunits. Each coefficient, including zero, must be explicit.
const fields=['fixed','requestBytes','responseBytes','executionUs','energy'];
const amount=s=>typeof s==='string'&&/^\d{1,20}$/.test(s);
export function networkTariff(value){
  if(!value||typeof value.id!=='string'||!/^[A-Za-z0-9._-]{1,64}$/.test(value.id)||
     typeof value.unit!=='string'||!/^[A-Za-z0-9._-]{1,24}$/.test(value.unit)||
     !Number.isSafeInteger(value.decimals)||value.decimals<0||value.decimals>18||!value.rates)return null;
  const rates={};
  for(const kind of ['spacetimedb','p2p','http']){
    const rate=value.rates[kind];
    if(rate===undefined)continue;
    if(!rate||!fields.every(k=>amount(rate[k])))return null;
    rates[kind]=Object.fromEntries(fields.map(k=>[k,rate[k]]));
  }
  return Object.keys(rates).length?{id:value.id,unit:value.unit,decimals:value.decimals,rates}:null;
}
export function quoteNetworkCost(row,policy){
  const rate=policy?.rates[row.transport];if(!rate)return null;
  let result=BigInt(rate.fixed);
  for(const field of fields.slice(1)){
    const coefficient=BigInt(rate[field]);if(coefficient===0n)continue;
    if(row[field]===null||row[field]===undefined)return null;
    result+=coefficient*BigInt(row[field]);
  }
  return {subunits:result.toString(),unit:policy.unit,decimals:policy.decimals};
}
