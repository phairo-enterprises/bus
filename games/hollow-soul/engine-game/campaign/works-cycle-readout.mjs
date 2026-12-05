/** Current causal state, not a new task, observation, timer or route. */
export function worksCycleReadout(r){
 const w=r.returnWorks,repair=r.returnRepair,who=r.bodies.avatar.id;
 const own=x=>x?.actorID===who;
 if(!own(w.request))return 'No Return Works observation requested by this actor. No T1 condition has been observed.';
 if(w.phase==='running')return `T1 test running: ${w.cycle.updates.length}/96 accepted navigation updates. Standing idle also advances the test while play is unpaused. No inspection is possible until return; the intact departure observation is not a returned result.`;
 if(!own(w.inspections.intact))return 'Davi reports a local check; that report is not firsthand inspection. Inspect the marked T1 edge at the receiving tray before starting its test.';
 if(w.phase==='initial')return 'T1 was inspected intact. Operate the separate control explicitly to send that same piece through the line.';
 if(!own(w.inspections.damaged))return 'T1 has returned. Inspect its marked edge explicitly; completing the cycle alone records no firsthand return observation.';
 if(!r.serviceRoute.feedHeld)return 'T1 was inspected damaged after returning. Hold the incoming feed explicitly before entering the service branch. This establishes when the damage appeared, not its precise cause.';
 if(repair.phase==='running')return `T2 manual test ${repair.cycles.length} running. Production feed remains held; the service barrier is closed during this test. Returning is not the same as inspecting the result.`;
 const observed=repair.inspections.returns.filter(own).length;
 const returned=repair.cycles.filter(c=>c.receipt).length;
 if(returned>observed)return `T2 has completed ${returned} manual test${returned===1?'':'s'}; ${observed} returned condition${observed===1?' is':'s are'} recorded firsthand. Inspect the same T2 at the tray before another test or release. T1 remains damaged, separately stored.`;
 if(r.finalRelease?.record)return 'Old Service Road has been explicitly released. The two observed T2 returns remain repair evidence, not renewed production: feed remains held. T1 remains damaged.';
 if(repair.phase==='verified')return 'The same T2 has been observed intact after both manual tests. Repair verification is not road release: the separate release control is still required. Production feed remains held.';
 return 'T1 remains damaged. A guide gap alone neither proves nor rules out the damage cause. Receiver-stop inspection, seating, and two explicitly observed T2 returns are separate operations; no part is repaired merely by entering the service room.';
}
