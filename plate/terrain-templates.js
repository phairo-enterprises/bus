// Shared by the courtyard loader and the Workshop without starting a map stream.
export const templates=new Map(),savedTemplates=new Map();
export function terrainTemplate(id){return templates.get(id)??savedTemplates.get(id);}
