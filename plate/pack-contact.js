// Regular Rat Race bodies and their strawmen share this rule in millimetres.
export const PACK_BODY_WIDTH=300;
const height=600;
export function packClaimsContact(previous,next,remoteBefore,remoteAfter) {
  if(Math.abs(next.y-remoteAfter.y)>=height)return false;
  const before=(previous.x-remoteBefore.x)**2+(previous.z-remoteBefore.z)**2;
  const after=(next.x-remoteAfter.x)**2+(next.z-remoteAfter.z)**2;
  // Racers already overlapping may separate.
  return after<PACK_BODY_WIDTH**2 && (after<before || Math.abs(previous.y-remoteBefore.y)>=height);
}
