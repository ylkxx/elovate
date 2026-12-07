(async () => {
  const FZ = globalThis.FZ;
  const S = await FZ.getSettings();
  if (FZ.setLang) { FZ.setLang(S.lang); FZ.i18nWatch(document.body); }
  const t = S.themeEnabled ? S.theme : FZ.PRESET_THEMES.faceit;
  const st = document.body.style;
  st.setProperty('--a', t.accent);
  st.setProperty('--a2', t.accent2);
  st.setProperty('--bg', t.bg);
  st.setProperty('--t', t.text);
  document.getElementById('who').textContent = S.myNickname || 'открой faceit.com';
  document.getElementById('warn').hidden = !!(S.apiKey || FZ.BUILTIN_KEY);
  for (const el of document.querySelectorAll('[data-key]')) {
    el.checked = !!S[el.dataset.key];
    el.addEventListener('change', () => FZ.saveSettings({ [el.dataset.key]: el.checked }));
  }
  const master = document.getElementById('master');
  const opts = document.getElementById('opts');
  const paint = (on) => { opts.classList.toggle('off', !on); master.nextElementSibling.nextElementSibling.firstChild.textContent = on ? 'Elovate включён' : 'Elovate выключен'; };
  const { fzOff } = await FZ.ext.storage.local.get('fzOff');
  master.checked = !fzOff;
  paint(master.checked);
  master.addEventListener('change', () => {
    paint(master.checked);
    if (master.checked) FZ.ext.storage.local.remove('fzOff');
    else FZ.ext.storage.local.set({ fzOff: true });
  });
  document.getElementById('open').onclick = () => {
    FZ.ext.runtime.openOptionsPage();
    window.close();
  };
})();
