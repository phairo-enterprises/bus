export function formatOpenClawRole(instruction, input) {
  return instruction + '\nDo not use tools. Input data (JSON)\n' + JSON.stringify(input);
}
