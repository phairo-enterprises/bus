const fields=new Map([
  ['economy.credits',context=>context.economy?.credits],
  ['economy.locked',context=>context.economy?.locked],
  ['waitForMe.queue.position',context=>context.waitForMe?.queue?.position]
]);

function invalid(message){
  throw Object.assign(new Error(message),{code:'INVALID_ANSWER_CONTRACT'});
}

// The judge freezes the same observation that the player submitted. Only
// instruction is a model input. expected is computed independently by the host.
export function prepareAnswerContract(context){
  const spec=context?.answerContract;
  if(spec==null)return null;
  if(typeof spec!=='object' || Array.isArray(spec) || spec.kind!=='observed-integer' ||
      Object.keys(spec).some(k=>!['kind','field','suffix'].includes(k)) || !fields.has(spec.field)){
    invalid('Choose a supported observed integer field for the answer contract.');
  }
  if(typeof spec.suffix!=='string' || spec.suffix.length>40 || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(spec.suffix)){
    invalid('Provide a single-line literal suffix of at most 40 characters.');
  }
  const value=fields.get(spec.field)(context);
  if(!Number.isSafeInteger(value) || value<0 || (spec.field==='waitForMe.queue.position' && value===0)){
    invalid('The selected answer format needs an observed integer in '+spec.field+'.');
  }
  const instruction='For the answer text, read observation.'+spec.field+'. Write the observed value as plain decimal digits, immediately followed by the literal suffix '+JSON.stringify(spec.suffix)+'. The quotation marks delimit the suffix. Preserve its exact spacing, spelling and punctuation. Include no other text or whitespace.';
  return {instruction,expected:String(value)+spec.suffix};
}

export function checkAnswer(answer,prepared){
  if(!prepared || answer===prepared.expected)return {ok:true,finding:''};
  return {ok:false,finding:'The answer did not exactly match the requested observed integer and literal suffix. '+prepared.instruction};
}
