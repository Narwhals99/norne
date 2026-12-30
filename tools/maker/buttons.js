{
  const back = document.getElementById('mk-back'), save = document.getElementById('mk-save');
  let arm = 0;
  window.__makerCanLeave = () => {
    if (!LOOK_IN || !window.__viewer || !lookDirty() || arm > Date.now()) return true;
    arm = Date.now() + 4000; back.textContent = 'Leave without saving?';
    setTimeout(() => { if (arm <= Date.now()) back.textContent = 'Back'; }, 4100);
    return false;
  };
  if (LOOK_IN?.cid && LOOK_IN.launchId) {
    save.hidden = false;
    const sync = () => {
      const dirty = !window.__viewer || lookDirty();
      save.disabled = !window.__viewer || submitting || loading.size > 0 || failed.size > 0;
      save.textContent = submitting ? 'Saving…' : dirty ? 'Save' : 'Saved';
      save.setAttribute('aria-pressed', String(dirty));
      save.setAttribute('aria-label', (dirty ? 'Save as ' : 'Saved as ') + (LOOK_IN.name || 'your character'));
    };
    save.addEventListener('click', () => { lookSave(); sync(); });
    window.addEventListener('message', e => {
      if (e.origin !== location.origin || e.source !== parent || e.data?.maker !== 'error' || e.data.launchId !== LOOK_IN.launchId) return;
      submitting = false; setStatus(e.data.message); sync();
    });
    syncSave = sync;
    setInterval(sync, 400); sync();
  }
}
