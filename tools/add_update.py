"""Добавляет новую версию в updates.json (для автообновления Firefox/Zen)."""
import json, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
version, link = sys.argv[1], sys.argv[2]
data = json.loads((ROOT / 'updates.json').read_text())
aid = json.loads((ROOT / 'src' / 'manifest.json').read_text())['browser_specific_settings']['gecko']['id']
ups = [u for u in data['addons'][aid]['updates'] if u['version'] != version]
ups.append({'version': version, 'update_link': link})
ups.sort(key=lambda u: [int(x) for x in u['version'].split('.')])
data['addons'][aid]['updates'] = ups[-10:]
(ROOT / 'updates.json').write_text(json.dumps(data, indent=2) + '\n')
print('updates.json ->', version)
