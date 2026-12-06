// A second expensive draw in the same scene starts a finite recovery run.
// Use measured paint cost here. Network receipts and idle frame gaps supply
// no evidence about the cost of drawing the scene.
export function createRenderPressureHistory() {
  let previous=null,pending=null;
  function note(now,cost) {
    if(!Number.isFinite(now) || !Number.isFinite(cost) || cost<50)return;
    if(previous && now>previous.time && now-previous.time<=10000){
      const worst=Math.max(previous.cost,cost);
      const total=worst>=500?20:worst>=200?10:5;
      pending={time:now,total:Math.max(total,pending && now-pending.time<=3000?pending.total:0)};
    }
    previous={time:now,cost};
  }
  function take(now) {
    const total=pending && now-pending.time<=3000?pending.total:0;
    if(total)previous=null;
    pending=null;
    return total;
  }
  return {note,take,reset(){previous=pending=null;}};
}

export function renderRecovery(total,index=1) {
  return {total,index,size:total===5?500:1000,planningMs:index===1?30000:1500};
}
