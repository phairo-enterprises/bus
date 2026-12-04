/** Original provisional interlock candidate. Feed remains held; no production is modeled. */
export const FINAL_RELEASE_RULE_SCHEMA='experimental-object-local-final-release-authority.v1';
export const FINAL_RELEASE_PHASE='EXPERIMENTAL_LOCAL_FINAL_RELEASE';
export const FINAL_RELEASE_SCHEMA='experimental-local-final-release-state.v1';
export const FINAL_RELEASE_SITE_ID='return-works-service-road-control';
export const FINAL_RELEASE_MILESTONE='CREDIT_02';
export const FINAL_RELEASE_WORLD_TOKEN='RETURN_SERVICE_ROAD_RELEASED';
export const FINAL_RELEASE_INTERACTION_PAYLOADS=Object.freeze({RELEASE_SERVICE_ROAD:['siteId'],READ_ARCHIVE_NOTICE:['noticeId']});
export const FINAL_RELEASE_SCOPE=Object.freeze({status:'UNSELECTED original finite interlock candidate',dependency:'Two observed intact T2 returns permit the exterior service-road interlock release.',feed:'HOLD remains active. This action does not resume production.',credit:'Only the actual final action earns CREDIT_02; preparation and inspection earn none.',world:'One provisional exterior road gate; no cargo, economy, party transfer or full-game story total.'});
export const FINAL_RELEASE_LABEL='Release service-road interlock';
export const FINAL_RELEASE_CONTROL_LINES=Object.freeze([{speaker:'CONTROL',text:'Inspection hold: Old Service Road. Before release, record two intact returns of the same test piece with the stop seated. Road release leaves the production feed held.'}]);
