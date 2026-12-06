#!/usr/bin/env python3
"""Сборка для подписи в AMO: копия src без исполнения кода обоев (SceneScript и веб-обои).
Без new Function / document.write подпись unlisted-версий выдаётся автоматически.
Использование: python3 tools/build_amo.py [путь.xpi]"""
import os, re, shutil, sys, zipfile, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'src'), os.path.join(ROOT, 'dist', 'amo')

shutil.rmtree(OUT, ignore_errors=True)
shutil.copytree(SRC, OUT, ignore=shutil.ignore_patterns('.*'))
we = os.path.join(OUT, 'content', 'we.js')
s = open(we, encoding='utf-8').read()
s, n = re.subn(r'/\* amo-strip:start \*/.*?/\* amo-strip:end \*/', 'function BOOT() {}\n  function SBOOT() {}', s, flags=re.S)
assert n == 1, 'маркеры amo-strip не найдены'
s = s.replace('/*amo-lite*/false', 'true', 1)
assert 'new Function' not in s and 'document.write' not in s
open(we, 'w', encoding='utf-8').write(s)

ver = json.load(open(os.path.join(OUT, 'manifest.json'), encoding='utf-8'))['version']
xpi = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist', f'elovate-{ver}-amo.xpi')
with zipfile.ZipFile(xpi, 'w', zipfile.ZIP_DEFLATED) as z:
    for d, _, fs in os.walk(OUT):
        for f in fs:
            p = os.path.join(d, f)
            z.write(p, os.path.relpath(p, OUT))
print('built', xpi)
