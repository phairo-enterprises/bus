/** Read-only arithmetic on accepted task accounting; not an ending oracle. */
import {summarizeCoreTaskLedger} from '../../experiments/object-local-motion/core-task-ledger.mjs';
export function coreBalanceGuidance(ledger){
 const s=summarizeCoreTaskLedger(ledger,ledger.catalog),storyID=ledger.catalog.storyTaskID;
 const own=s.tasks.find(t=>t.taskID===storyID),rivals=s.tasks.filter(t=>t.taskID!==storyID),rivalMax=Math.max(0,...rivals.map(t=>t.count)),leading=s.currentCoreTask?.taskID===storyID;
 const needed=leading?0:Math.max(1,rivalMax-own.count);
 const remaining=s.story.unclaimedMilestoneIDs?.length??null;
 const reachable=remaining===null?null:leading||needed<=remaining;
 const scope='Counts only, assuming no further repeatable tasks and any needed unclaimed beats go to the hollow character. This does not predict an ending, bonus, access or soul completion.';
 const text=leading?`Story currently leads the hollow core. ${remaining??'Unknown'} unclaimed story beats remain.`:remaining===null?'Story credit total is unbound; no remaining-beat prediction.':reachable?`${needed} further hollow story beat${needed===1?'':'s'} would bring story into the lead (${remaining} unclaimed). The newest occurrence wins a tied highest count.`:`Story cannot regain the lead using the ${remaining} remaining beats alone; ${needed} further hollow story beat${needed===1?' is':'s are'} needed at current repeatable counts.`;
 return {storyTaskID:storyID,storyCount:own.count,rivalMaximum:rivalMax,storyLeading:leading,neededStoryBeats:needed,unclaimedStoryBeats:remaining,canLeadWithoutMoreRepeatables:reachable,text:text+' '+scope};
}
