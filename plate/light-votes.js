const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const paletteSize=12,quadrantCount=4;

export function addLightVote(votes,ink){
  for(let q=0;q<quadrantCount;q++)votes[q*paletteSize+((ink>>(4*q))&15)]++;
}

export function lightInk(votes){
  let ink=0;
  for(let q=0;q<quadrantCount;q++){
    const start=q*paletteSize;
    let total=votes[start],winner=1;
    for(let color=1;color<paletteSize;color++){
      total+=votes[start+color];
      if(votes[start+color]>votes[start+winner])winner=color;
    }
    // The material deposits three marks per sixteen texels. Give that color
    // a quadrant when it covers at least that fraction of the measured rays.
    if(total && votes[start+winner]*16>=total*3)ink|=winner<<(4*q);
  }
  return ink;
}

// A 32-direction cycle halves the previous counts before adding new votes,
// so each bin fits six bits across all verification cycles.
export function encodeLightVotes(votes){
  let sparse='',dense='';
  for(let i=0;i<votes.length;i++){
    const n=votes[i];
    if(n)sparse+=alphabet[i]+alphabet[n];
    dense+=alphabet[n];
  }
  return sparse.length<dense.length?sparse:dense;
}

export function decodeLightVotes(encoded){
  const votes=new Uint8Array(paletteSize*quadrantCount);
  if(typeof encoded!=='string'||encoded.length>votes.length||encoded.length%2)return null;
  const dense=encoded.length===votes.length;
  for(let i=0;i<encoded.length;){
    const slot=dense?i:alphabet.indexOf(encoded[i++]);
    const count=alphabet.indexOf(encoded[i++]);
    if(slot<0||slot>=votes.length||count<0)return null;
    votes[slot]=count;
  }
  return votes;
}
