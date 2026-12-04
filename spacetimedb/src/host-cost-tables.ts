import {table, t} from 'spacetimedb/server';

export const hostCostEvent = table({name:'host_cost_event', public:false}, {
  id:t.string().primaryKey(), auditKey:t.string().unique(), body:t.string(),
});

export const hostCostMonth = table({name:'host_cost_month', public:false}, {
  key:t.string().primaryKey(), invoiceId:t.string(), firstRecordedAt:t.string(),
  count:t.u64(), unpricedCount:t.u64(), totalSubunits:t.string(),
});
