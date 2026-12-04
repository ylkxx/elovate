/* Elovate — сборочные настройки.
   BUILTIN_KEY — Client-side API-ключ из FACEIT App Studio (developers.faceit.com → App → API keys → Client side).
   FACEIT прямо предусматривает такие ключи для кода, который раздаётся пользователям (расширения, виджеты).
   Если пользователь впишет свой ключ в настройках — используется он. */
(() => {
  const FZ = (globalThis.FZ = globalThis.FZ || {});
  FZ.BUILTIN_KEY = '3b176c8a-dcdf-4514-aa95-466add4547bb';
})();
