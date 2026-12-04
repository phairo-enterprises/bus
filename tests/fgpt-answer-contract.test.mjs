import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareAnswerContract,checkAnswer} from '../local-world/fgpt/answer-contract.mjs';

const balance=(amount,suffix=' credits.')=>({economy:{credits:amount,locked:91},
  answerContract:{kind:'observed-integer',field:'economy.credits',suffix}});

test('ordinary requests and old saved turns default to unrestricted speech',()=>{
  for(const context of [{}, {economy:{credits:19}}, {answerContract:null}]){
    assert.equal(prepareAnswerContract(context),null);
    assert.deepEqual(checkAnswer('I would wait.',null),{ok:true,finding:''});
  }
});
test('the judge compares the full unaltered answer to the frozen observation',()=>{
  for(const value of [0,1,19,6008,Number.MAX_SAFE_INTEGER]){
    const context=balance(value),rule=prepareAnswerContract(context);
    context.economy.credits++;
    const exact=String(value)+' credits.';
    assert.equal(checkAnswer(exact,rule).ok,true);
    for(const wrong of [exact+' ',exact+'\n',' '+exact,exact.toUpperCase(),exact.slice(0,-1),exact.replace(' ', '\u00a0'),'Balance: '+exact]){
      const finding=checkAnswer(wrong,rule);
      assert.equal(finding.ok,false);
      assert.equal(finding.finding.includes(exact),false);
    }
    assert.ok(rule.instruction.includes('observation.economy.credits'));
    assert.ok(!rule.instruction.includes(exact));
  }
});
test('locked funds and a player’s queue position are distinct named observations',()=>{
  const context=balance(4);
  context.answerContract.field='economy.locked';context.answerContract.suffix=' locked credits.';
  assert.equal(checkAnswer('91 locked credits.',prepareAnswerContract(context)).ok,true);
  const queue={waitForMe:{queue:{position:2,length:6}},answerContract:{kind:'observed-integer',field:'waitForMe.queue.position',suffix:''}};
  const rule=prepareAnswerContract(queue);
  assert.ok(checkAnswer('2',rule).ok);
  assert.ok(!checkAnswer('6',rule).ok);
});
test('malformed contracts, unavailable observations and a caller-supplied expected result are refused',()=>{
  const emptyQueue={waitForMe:{queue:null},answerContract:{kind:'observed-integer',field:'waitForMe.queue.position',suffix:'.'}};
  const spoof=balance(18);spoof.answerContract.expected='900 credits.';
  const unlisted=balance(18);unlisted.answerContract.field='secret.code';
  for(const context of [balance(null),balance('8'),balance(-1),balance(1.2),balance(2,'\r'),balance(2,'\n'),balance(2,'x'.repeat(41)),
    emptyQueue,spoof,unlisted,{answerContract:[]},{answerContract:{kind:'unknown'}}]){
    assert.throws(()=>prepareAnswerContract(context),{code:'INVALID_ANSWER_CONTRACT'});
  }
});
