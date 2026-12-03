import {table,t} from 'spacetimedb/server';
export const portalPlayer=table({name:'portal_player'},{owner:t.string().primaryKey(),state:t.string()});
export const portalGate=table({name:'portal_gate'},{id:t.string().primaryKey(),cell:t.string().index(),owner:t.string().index(),state:t.string()});
export const portalLink=table({name:'portal_link'},{id:t.string().primaryKey(),owner:t.string().index(),state:t.string()});
export const portalVisitor=table({name:'portal_visitor'},{id:t.string().primaryKey()});
