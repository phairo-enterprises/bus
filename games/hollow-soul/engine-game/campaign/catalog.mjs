/** Reconstructed finite-credit candidate. IDs are new explicit bindings, not
 * recovered old bytes. CREDIT01/02 retain canonical source catalog IDs. */
import {finalReleaseCatalog} from '../../experiments/object-local-motion/final-release-state.mjs';
import {createCoreTaskLedger} from '../../experiments/object-local-motion/core-task-ledger.mjs';
import {CAMPAIGN_EXTENSION} from './data/extension.mjs';
const need=(v,c)=>{if(!v)throw Error(c);};
export const CAMPAIGN_MILESTONES=Object.freeze({CREDIT_03:'UNSELECTED-archive-discharge',CREDIT_04:'UNSELECTED-final-preserve'});
export function campaignCatalog(role='hollow'){const base=structuredClone(finalReleaseCatalog(role));return createCoreTaskLedger({...base,storyMilestones:[...base.storyMilestones,...Object.values(CAMPAIGN_MILESTONES)]}).catalog;}
export function assertCampaignCatalog(c,role){need(JSON.stringify(c)===JSON.stringify(campaignCatalog(role)),'CAMPAIGN_CATALOG');return c;}
export function campaignOccurrence(record){const i=CAMPAIGN_EXTENSION.interactions.find(i=>i.id===record?.interactionId);need(i?.credit&&typeof record.actionID==='string'&&record.actionID.length>0&&Number.isSafeInteger(record.sequence)&&record.sequence>0&&['recovery-avatar','unplayed-counterpart'].includes(record.actorID),'CAMPAIGN_OCCURRENCE');return {type:'completed-occurrence',eventID:'campaign-occurrence:'+record.actionID,causeID:'campaign-action:'+record.actionID,sequence:record.sequence,actorID:record.actorID,taskID:'story',milestoneID:CAMPAIGN_MILESTONES[i.credit]};}
export function campaignWorldOccurrences(records){const seen=new Set(),out=[];for(const r of records){const i=CAMPAIGN_EXTENSION.interactions.find(i=>i.id===r.interactionId);if(!i?.credit)continue;need(!seen.has(i.credit),'CAMPAIGN_DUPLICATE_WORLD_CREDIT');seen.add(i.credit);out.push(campaignOccurrence(r));}return out;}
