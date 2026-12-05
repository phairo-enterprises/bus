/** RECONSTRUCTED CANDIDATE, not recovered lost geometry or accepted gameplay.
 * Sources: Draft8 archive-and-final-scenes AF01–AF12; world location register
 * M08–M13. No numeric placement was recoverable. Null placements are deliberately
 * unavailable; a later reviewed geometry patch must bind each real control. */
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
const interaction=(id,label,source,requires=[],grants=[],facts=[],effects=[],credit=null)=>({id,label,source,objectId:null,anchor:null,anchorSpace:'room',requires,grants,facts,effects,credit});
export const CAMPAIGN_EXTENSION=freeze({
 schema:'reconstructed-campaign-extension.unplaced.v1',status:'unplaced-source-backed-candidate',objects:[],offsets:{},
 mechanisms:[{id:'archive-return',objectId:null,initial:'blocked'},{id:'reservoir-test',objectId:null,initial:'untested'},{id:'public-feed',objectId:null,initial:'connected'},{id:'test-floor-feed',objectId:null,initial:'connected'},{id:'shelter-feed',objectId:null,initial:'connected'},{id:'preserve-circuit',objectId:null,initial:'unverified'}],
 interactions:[
 interaction('READ_ARCHIVE_CANCELLATION','Read the canceled assignment','AF02',[],[],['READ_CANCELLATION']),
 interaction('SECURE_ARCHIVE_RETURN','Secure the blocked return','AF01',[],['ARCHIVE_RETURN_SECURED']),
 interaction('RELEASE_ARCHIVE_DISCHARGE','Open the downstream discharge','AF03',['ARCHIVE_RETURN_SECURED'],['RESERVOIR_APPROACH_OPEN'],[],[{mechanismId:'archive-return',state:'clear'}],'CREDIT_03'),
 interaction('SPEAK_NELL','Ask Nell about the relief notice','AF04',[],[],['MET_NELL','NELL_NO_LATER_NOTICE']),
 interaction('INSPECT_PUBLIC_INLET','Trace the separate public-water inlet','AF07',['RESERVOIR_APPROACH_OPEN'],[],['PUBLIC_INLET_TRACED']),
 interaction('TEST_SAFE_SAMPLE','Test the isolated sample fixture','AF07',['RESERVOIR_APPROACH_OPEN'],['RESERVOIR_READY'],['SAMPLE_LIMIT_SEEN'],[{mechanismId:'reservoir-test',state:'bounded-test-complete'}]),
 interaction('ISOLATE_PUBLIC_FEED','Isolate the powered public branch','AF08',['RESERVOIR_READY','PUBLIC_INLET_TRACED'],['PUBLIC_FEED_ISOLATED'],[],[{mechanismId:'public-feed',state:'isolated'}]),
 interaction('ISOLATE_TEST_FLOOR','Stop and settle the return sled','AF08',['RESERVOIR_READY'],['TEST_FLOOR_ISOLATED'],[],[{mechanismId:'test-floor-feed',state:'isolated'}]),
 interaction('SECURE_SHELTER_RETURN','Brace the shelter return','AF08',['RESERVOIR_READY'],['SHELTER_FEED_ISOLATED'],[],[{mechanismId:'shelter-feed',state:'isolated'}]),
 interaction('SPEAK_CORVIN','Ask Corvin about the canceled relief','AF09',[],[],['HEARD_CORVIN_ADMISSION']),
 interaction('VERIFY_PRESERVE_CIRCUIT','Check and secure the existing circuit','AF10/AF11A',['PUBLIC_FEED_ISOLATED','TEST_FLOOR_ISOLATED','SHELTER_FEED_ISOLATED'],['PRESERVE_VERIFIED'],[],[{mechanismId:'preserve-circuit',state:'verified'}]),
 interaction('COMMIT_PRESERVE','Release the verified existing circuit','AF11A',['PRESERVE_VERIFIED'],['FINAL_PRESERVE_COMMITTED','DRY_EXIT_OPEN'],[],[{mechanismId:'preserve-circuit',state:'holding'}],'CREDIT_04'),
 interaction('COMPLETE_PROVISIONAL_ROUTE','Return physically to Highfold','AF12',['FINAL_PRESERVE_COMMITTED'],[],['PROVISIONAL_ROUTE_COMPLETE']),
 interaction('OBSERVE_TOVAN_ON_DUTY','Observe Tovan at the Waterline rail','AF12 Waterline',['FINAL_PRESERVE_COMMITTED','PROVISIONAL_ROUTE_COMPLETE'],[],['SAW_TOVAN_ON_DUTY']),
 interaction('REPORT_TOVAN_ON_DUTY','Tell Nell what you saw at Waterline','AF12 Highfold',['SAW_TOVAN_ON_DUTY'],[],['REPORTED_TOVAN_ON_DUTY'])
 ]
});
export const CAMPAIGN_SOURCE_BOUNDARY=freeze({geometry:'unavailable',proof:'scene structure only; not proof of implemented topology',omitted:['Transfer','Sever','economic formulas','Tovan-loss operational variants','original-object transfer'],scope:'Preserve candidate only, no invented collateral ending claim'});
