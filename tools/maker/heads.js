// Keep the original generator tables as the shared lookup. Fill each family once,
// before any of its head controls, meshes or hidden recordings can read it.
const HEAD_URLS = /*HEAD URLS*/{}/*END HEAD URLS*/;
const headTables = {kenku:KENKU_HEADS, bugfolk:BUG_HEADS, lizardfolk:LIZARD_HEADS, fishfolk:FISH_HEADS};
const headLoads = new Map();
function ensureHeads(id) {
  const url = HEAD_URLS[id];
  if (!url) return;
  if (!headLoads.has(id)) {
    const load = async () => {
      const response = await fetch(url);
      if (!response.ok) throw new Error('Missing head models for ' + id);
      const models = await response.json();
      if (!raceDef(id).heads.every(key => models[key]?.title)) throw new Error('Incomplete head models for ' + id);
      Object.assign(headTables[id], models);
      Object.assign(LIZARD_HEADS, models);
    };
    headLoads.set(id, load().catch(e => { headLoads.delete(id); throw e; }));
  }
  return headLoads.get(id);
}
