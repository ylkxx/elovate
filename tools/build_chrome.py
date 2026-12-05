"""Собирает Chrome/Opera (Manifest V3) версию Elovate из исходников Firefox-версии."""
import json, shutil, os, sys
import pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = str(ROOT / 'src')
OUT = str(ROOT / 'dist' / 'chrome')
shutil.rmtree(OUT, ignore_errors=True)
shutil.copytree(SRC, OUT)
ff = json.load(open(f'{SRC}/manifest.json'))

# service worker: те же скрипты, что и background.scripts в Firefox
open(f'{OUT}/background-sw.js', 'w').write(
    '/* Elovate — service worker для Chrome/Opera (MV3) */\n'
    "importScripts('lib/config.js', 'lib/common.js', 'background.js');\n")

hosts = [p for p in ff['permissions'] if p.startswith('http')]
perms = [p for p in ff['permissions'] if not p.startswith('http')]
perms = ['contextMenus' if p == 'menus' else p for p in perms]

m = {
    'manifest_version': 3,
    'name': ff['name'],
    'short_name': ff.get('short_name', 'Elovate'),
    'version': ff['version'],
    'description': 'Статистика в матчруме FACEIT, Elo ±, пати, автобан и автоконнект, анимированные фоны, темы и свои иконки уровней.',
    'icons': ff['icons'],
    'permissions': perms,
    'host_permissions': hosts,
    'background': {'service_worker': 'background-sw.js'},
    'content_scripts': ff['content_scripts'],
    'options_ui': ff['options_ui'],
    'web_accessible_resources': [{'resources': ff.get('web_accessible_resources', []), 'matches': ['https://www.faceit.com/*']}],
    'action': {
        'default_popup': ff['browser_action']['default_popup'],
        'default_icon': ff['browser_action']['default_icon'],
        'default_title': ff['browser_action']['default_title'],
    },
    'minimum_chrome_version': '111',
}
assert len(m['description']) <= 132, len(m['description'])
json.dump(m, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=2)

open(f'{OUT}/README.md', 'w').write('''# Elovate для Chrome / Opera

## Установка (без магазина)
**Chrome:** распакуй архив в постоянную папку → `chrome://extensions` → включи «Режим разработчика» (справа сверху) → «Загрузить распакованное расширение» → выбери папку с `manifest.json`.

**Opera / Opera GX:** `opera://extensions` → «Режим разработчика» → «Загрузить распакованное расширение» → та же папка.

Не удаляй и не переименовывай папку после установки — браузер грузит расширение прямо из неё.
Обновление: замени файлы в папке новыми и нажми ⟳ на карточке расширения.

API-ключ уже встроен, ник определяется сам при заходе на faceit.com.
''')
print('built', m['version'])
