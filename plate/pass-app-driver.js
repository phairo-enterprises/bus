// A bounded baseline personality fitted to the current driver's recent inputs.
// Reverse and gear transitions start a new control regime.
export const recentDriver={
  id:'max.driver.recent-controls.v1',
  propose(inputs,horizonMs){
    if(!inputs.length)return null;
    const current=inputs.at(-1),gear=current[1];
    const sums=[0,0,0,0];
    let weight=0;
    for(let i=inputs.length-1;i>=Math.max(0,inputs.length-4);i--){
      const row=inputs[i];
      if(row[1]!==gear)break;
      const importance=(4-(inputs.length-1-i))*row[0];
      for(let k=0;k<sums.length;k++)sums[k]+=row[k+2]*importance;
      weight+=importance;
    }
    return [horizonMs,gear,...sums.map(sum=>Math.round(sum/weight)||0)];
  }
};
