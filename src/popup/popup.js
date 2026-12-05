(async () => {
  const FZ = globalThis.FZ;
  const S = await FZ.getSettings();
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
  document.getElementById('open').onclick = () => {
    FZ.ext.runtime.openOptionsPage();
    window.close();
  };
})();
