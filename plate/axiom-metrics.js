import {explainCustody} from '../axiom-gauge/custody.mjs';

export const kindLabels={
  'view':'View','subscriber':'Subscription','measured-view-cost':'Viewing cost',
  'view-cost-covered':'Viewing cost covered','donation':'Super subscription','redirected':'Redirected resources'
};
export function measured(value,summary){
  if(value==null)return 'Unknown';
  const decimals=summary.decimals??0,unit=summary.unit??'resource units';
  if(!Number.isInteger(decimals)||decimals<0||decimals>20||!/^\d+$/.test(String(value)))return 'Unknown';
  const digits=String(value).padStart(decimals+1,'0');
  return (decimals?digits.slice(0,-decimals)+'.'+digits.slice(-decimals):digits)+' '+unit;
}
export function metrics(entry,summary){
  const amount=value=>measured(value,summary);
  const rank=entry.rank==null?'Unselected':entry.selected?'Leading · rank 1':'Rank '+entry.rank;
  const list=[
    ['selection','Community selection',rank,'One subscription per audience member. Equal positive support shares a rank within the same comparison.'],
    ['support','Subscribers',entry.supporters,'Distinct viewers currently supporting this submission.'],
    ['views','Unsubscribed views',entry.unsubscribedViews,'Viewing without subscribing leaves these viewers’ measured resources available to direct elsewhere.'],
    ['cover','Covered viewing costs',amount(entry.viewingCostCovered),'The sum of viewing costs paid through ordinary and super subscriptions.'],
    ['donations','Super subscriptions',amount(entry.donations),'Additional resources donated above the cost of viewing.'],
    ['redirected','Redirected resources',amount(entry.redirected),'Resources directed here from the viewer’s unused allocations.'],
    ['unknown','Unpriced views',entry.unknownViewCosts,'A view whose cost is unknown cannot be counted as paid.']
  ];
  if(entry.type==='review'){
    list.unshift(['timely','Timely',entry.timely==null?'Unknown':entry.timely+' / 4',entry.description],
      ['timeless','Timeless',entry.timeless==null?'Unknown':entry.timeless+' / 4',entry.description]);
  }
  const custody=explainCustody({objectId:entry.id});
  list.push(['storage','Direct storage requirement','Unknown',custody.explanation]);
  return list;
}
