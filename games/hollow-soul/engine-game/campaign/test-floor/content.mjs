// Feed isolation and the later stop command have distinct receipts.
export function testFloorContent(content, interactionId) {
  if (!content || interactionId !== 'ISOLATE_TEST_FLOOR') return content;
  return { ...content, label:'Isolate power to the return sled', lines:[
    {speaker:'OBSERVATION', text:'Power to the return sled is isolated.'}
  ] };
}
