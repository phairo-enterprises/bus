// Orders clear when a diner actually reaches the counter. Rendering a resident
// is optional; the same route clock runs the off-screen trade.
export const platePrice=18;
const openingBalance=10;

export function createResidentMarket(seed,mix,saved={},oldBalances={}){
  const balances={...(saved.balances??oldBalances)};
  let reserve=saved.reserve??0,trades=saved.trades??0,purchases=saved.purchases??0,last=saved.last??null;
  let plots=saved.plots??[],services=new Map(),arrivals=new Map();
  const balance=id=>balances[id]??openingBalance;
  function transfer(buyer,seller){
    if(buyer===seller || balance(buyer)<1)return false;
    balances[buyer]=balance(buyer)-1;balances[seller]=balance(seller)+1;return true;
  }
  function queue(t,entry){
    if(!arrivals.has(t))arrivals.set(t,[]);
    arrivals.get(t).push(entry);
  }
  function routes(entries,clock){
    services=new Map();arrivals=new Map();
    for(const e of entries){
      if(e.isHuman || !e.dining)continue;
      const d=e.dining,id=d.section.id;
      if(!services.has(id))services.set(id,[]);
      services.get(id).push(e);
      const phase=(clock+d.offset)%d.period;
      const remaining=(d.duty+d.travel-phase+d.period)%d.period;
      queue(clock+(remaining||d.period),e);
    }
  }
  function serve(t,buyer,available){
    const d=buyer.dining,candidates=services.get(d.section.id);
    if(candidates.length<2 || !available(buyer))return;
    // A rotating local supplier receives the payment. A completed meal also
    // pays one unit of existing construction funds back to the delivery route.
    const start=mix(seed^buyer.ordinal^mix(t))%candidates.length;
    let seller;
    for(let n=0;n<candidates.length;n++){
      const e=candidates[(start+n)%candidates.length];
      if(e!==buyer && available(e)){seller=e;break;}
    }
    if(!seller || !transfer(buyer.ordinal,seller.ordinal))return;
    trades++;
    if(reserve>0 && balance(buyer.ordinal)<openingBalance){reserve--;balances[buyer.ordinal]++;}
    if(balance(seller.ordinal)<platePrice)return;
    // Each service district develops a single delivery pad. The next funded
    // supplier can reorganize that pad without adding another body or mesh.
    const district=d.section.id,home=seller.home,point=seller.dining.base;
    const previous=plots.find(p=>p.district===district);
    if(previous?.owner===seller.ordinal)return;
    const revision=(previous?.revision??0)+1,site=previous?.site??home.id;
    const width=revision%2?28:18,depth=revision%2?18:28;
    const plot={site,district,id:'market-'+district,owner:seller.ordinal,revision,width,depth,
      offsetX:previous?.offsetX??Math.round(point.x-home.minX),offsetZ:previous?.offsetZ??Math.round(point.z-home.minZ)};
    balances[seller.ordinal]-=platePrice;reserve+=platePrice;purchases++;
    plots=[...plots.filter(p=>p!==previous),plot];
    last={site,owner:seller.ordinal,revision,tick:t};
  }
  function advance(from,to,available){
    for(let t=from+1;t<=to;t++){
      const due=arrivals.get(t);if(!due)continue;
      arrivals.delete(t);
      for(const buyer of due){
        serve(t,buyer,available);
        queue(t+buyer.dining.period,buyer);
      }
    }
  }
  const summary=()=>({trades,purchases,sites:plots.length,reserve,last});
  return {routes,advance,transfer,summary,balance,get plots(){return plots;},
    snapshot:()=>({...summary(),balances,plots})};
}
