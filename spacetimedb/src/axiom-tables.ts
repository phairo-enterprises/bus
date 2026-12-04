import {table,t} from 'spacetimedb/server';

// All tables are private. The procedure exposes anonymous entry totals and
// contribution receipts, and returns account history only to its own sender.
export const axiomCatalog=table({name:'axiom_catalog'},{id:t.u8().primaryKey(),count:t.u32(),decimals:t.i8(),networkFees:t.string()});
export const axiomEntry=table({name:'axiom_entry'},{id:t.string().primaryKey(),ordinal:t.u32().unique(),owner:t.string(),body:t.string(),parts:t.u32()});
export const axiomRank=table({name:'axiom_rank'},{id:t.string().primaryKey(),group:t.string().index(),supporters:t.u32(),entries:t.u32()});
export const axiomViewer=table({name:'axiom_viewer'},{owner:t.string().primaryKey(),body:t.string(),change:t.string(),count:t.u32(),head:t.string()});
export const axiomVisit=table({name:'axiom_visit'},{id:t.string().primaryKey(),body:t.string()});
export const axiomPart=table({name:'axiom_part'},{id:t.string().primaryKey(),body:t.string()});
export const axiomRequest=table({name:'axiom_request'},{id:t.string().primaryKey(),owner:t.string(),instruction:t.string(),receipt:t.string()});
export const axiomHistory=table({name:'axiom_history'},{id:t.string().primaryKey(),record:t.string()});
export const axiomEvidenceGroup=table({name:'axiom_evidence_group'},{id:t.string().primaryKey(),count:t.u32()});
export const axiomEvidenceMember=table({name:'axiom_evidence_member'},{id:t.string().primaryKey(),entry:t.string()});
export const cityAttention=table({name:'city_attention'},{id:t.string().primaryKey(),subscribers:t.u64(),usage:t.u64()});
export const citySubscriber=table({name:'city_subscriber'},{id:t.string().primaryKey()});
