/** Candidate physical topology, not recovered Evergrace data or final authority.
 * Gravity source -> public outlet is independent of powered return. No reserve.
 * Coordinates are provisional within the existing reservoir room. */
export const INLET_FIXTURES=Object.freeze({junction:Object.freeze({objectId:'campaign:reservoir',u:216,v:280}),outlet:Object.freeze({objectId:'campaign:reservoir',u:224,v:280})});
export const PUBLIC_CIRCUIT_EDGES=Object.freeze([Object.freeze(['gravity-source','cistern','gravity']),Object.freeze(['cistern','public-outlet','open']),Object.freeze(['powered-source','return-pump','powered']),Object.freeze(['return-pump','return-outlet','open'])]);
export function publicCircuitFlow({gravityOpen,poweredReturnOn}){const reachable=new Set(['gravity-source','powered-source']);for(let i=0;i<PUBLIC_CIRCUIT_EDGES.length;i++)for(const [a,b,gate] of PUBLIC_CIRCUIT_EDGES)if(reachable.has(a)&&(gate==='open'||gate==='gravity'&&gravityOpen===true||gate==='powered'&&poweredReturnOn===true))reachable.add(b);return {publicOutlet:reachable.has('public-outlet'),poweredReturn:reachable.has('return-outlet')};}
