// A failed download must never turn a saved choice into "none". Mark the
// affected control until retry or another selection for that part succeeds.
const loading = new Map(), failed = new Map();
let syncSave = () => {};
function partStatus() {
  syncSave();
  const retry = document.getElementById('mk-retry');
  if (!retry) return;
  const [part, again] = failed.entries().next().value || [];
  retry.hidden = !again;
  retry.onclick = again || null;
  retry.textContent = part ? 'Retry ' + part : '';
  if (part) setStatus('Couldn’t load the ' + part + '.');
}
async function changing(part, action, again) {
  const token = {};
  loading.set(part, token); failed.delete(part); partStatus();
  try {
    await action(() => loading.get(part) === token);
  } catch (e) {
    if (loading.get(part) !== token) return;
    console.error(e);
    if (!window.__viewer) throw e;
    failed.set(part, again);
  } finally {
    if (loading.get(part) === token) {
      loading.delete(part); partStatus();
      if (!loading.size && !failed.size) setStatus('');
    }
  }
}
function loadError(e) {
  console.error(e);
  window.__makerFailure = e.message || 'Model unavailable';
  document.getElementById('info').textContent = '';
  setStatus('Couldn’t load the model.');
  const retry = document.getElementById('mk-retry');
  if (retry) { retry.textContent = 'Retry'; retry.hidden = false; retry.onclick = () => location.reload(); }
}
