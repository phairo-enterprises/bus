// Draft 8 AF10–12 and Quiet Station Player's optional Second Knock exchange.
// The script ID and the native interaction are distinct for the courier choices.
const shift=[
  ['NELL','Has someone taken the shift?'],
  ['HERO','No.'],
  ['NELL','Then that is what I need to know.']
];
const highfold=['campaign:highfold',160,240],rail=['node:J0',200,30],rack=['campaign:regulator',326,240];
function scene(label,anchor,lines,interactionId){
  return {label,anchor,lines:lines.map(([speaker,text])=>({speaker,text})),interactionId};
}
export const scenes={
  VERIFY_PRESERVE_CIRCUIT:scene('Check and secure the existing circuit',rack,[
    ['OBSERVATION','The powered public branch is isolated. The test-floor return sled is stopped. The shelter return is braced.'],
    ['HERO','Three returns secured. Now the existing circuit.'],
    ['OBSERVATION','The damaged section is checked and secured. Preparation is complete; the verified circuit has not yet been released by this inspection.'],
    ['HERO','The preparation holds. The release is still ahead.']
  ]),
  INSPECT_TRANSFER_EQUIPMENT:scene('Inspect the equipment at its rack',rack,[
    ['OWN ACTION','Inspected the ordinary assembly-specific equipment at its rack; it remains unowned.']
  ]),
  COMMIT_PRESERVE:scene('Release the verified existing circuit',['campaign:regulator',334,240],[
    ['HERO','The line is holding.'],['CORVIN','Yes.']
  ]),
  INSPECT_TRANSFER_RECEIVER:scene('Inspect the empty matching receiver',['campaign:dry-exit',330,220],[
    ['OWN ACTION','Inspected the empty matching receiver.']
  ]),
  COMPLETE_PROVISIONAL_ROUTE:scene('Return physically to Highfold',highfold,shift),
  OBSERVE_TOVAN_ON_DUTY:scene('Observe Tovan at the Waterline rail',rail,[
    ['HERO','I could not clear this line.'],['TOVAN','Then leave the path clear for the next cart.']
  ]),
  REPORT_TOVAN_ON_DUTY:scene('Tell Nell what you saw at Waterline',highfold,shift),
  'take-address':scene('Take Nell’s address to Tovan',highfold,[
    ['NELL','Tell him the salvage terrace. Blue door. If it’s open, come in.'],
    ['HERO','And if it’s shut?'],['NELL','He knows how to knock.']
  ],'COMPLETE_PROVISIONAL_ROUTE'),
  'deliver-address':scene('Give Nell’s directions to Tovan',rail,[
    ['HERO','Salvage terrace. Blue door. Nell said to come in if it’s open.'],
    ['TOVAN','Say the first bit again.'],['HERO','Salvage terrace.'],
    ['TOVAN','Good. I’ve been thinking of the wrong stairs.'],
    ['AT THE RAIL','Tovan taps the rail twice with his free hand. The cart takes the corner wide. His other hand stays on the pipe.']
  ],'OBSERVE_TOVAN_ON_DUTY'),
  'confirm-address':scene('Tell Nell what Tovan asked you to repeat',highfold,[
    ...shift,['NELL','Did he get the address this time?'],['HERO','He made me say it twice.']
  ],'REPORT_TOVAN_ON_DUTY')
};
