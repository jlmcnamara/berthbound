#!/usr/bin/env python3
"""Assemble Berthbound from src/ into index.html (full site) and preview.html (claude.ai Artifact body).
Usage: python3 build.py"""
import json, pathlib, re, subprocess
from share_card import draw_share_card
root = pathlib.Path(__file__).parent
src = root / 'src'
head = (src / 'head.html').read_text(encoding='utf-8')
body = (src / 'body.html').read_text(encoding='utf-8')
foot = (src / 'foot.html').read_text(encoding='utf-8')
js = '\n'.join((src / f).read_text(encoding='utf-8') for f in ('engine.js', 'playoff-engine.js', 'cup-presentation.js', 'app.js'))

share = json.loads(subprocess.check_output(['node', str(root / 'share-data.cjs')], encoding='utf-8'))
js = 'const CUP_HISTORY=' + json.dumps(share['checkpoints'], separators=(',', ':')) + ';\n' + js

site_head = head.replace('<meta name="claude:viewport-fit-sides" content="cover">\n', '')
index = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
         '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
         + site_head + '</head>\n<body>\n' + body + '\n<script>\n' + js + '</script>\n\n' + foot + '</body>\n</html>\n')
(root / 'index.html').write_text(index, encoding='utf-8', newline='\n')

# Artifact body: no doctype/html/head/body, no site links, no share links (artifact frames keep only a plain #name).
prev_head = '\n'.join(l for l in head.splitlines() if not re.search(r'rel="canonical"|property="og:|name="twitter:|<!-- (ANALYTICS|BETA)', l)) + '\n'
prev_foot = re.sub(r'<!--NAV-->.*?<!--/NAV-->\n?', '', foot, flags=re.S)
prev_js = js.replace('const PREVIEW=/*PREVIEW*/false;', 'const PREVIEW=/*PREVIEW*/true;')
assert prev_js != js, 'preview flag not found'
preview = prev_head + body + '\n<script>\n' + prev_js + '</script>\n\n' + prev_foot
(root / 'preview.html').write_text(preview, encoding='utf-8', newline='\n')
print('index.html', len(index), 'bytes; preview.html', len(preview), 'bytes')

# Standalone GitHub Pages build: one self-contained file, no links to the unfinished about/privacy/terms pages.
PAGES_URL = 'https://jlmcnamara.github.io/berthbound/'
pages = re.sub(r'<!--NAV-->.*?<!--/NAV-->\n?', '', index, flags=re.S).replace('https://DOMAIN/', PAGES_URL)
pages = re.sub(r'<!-- (ANALYTICS|BETA):[^>]*-->\n?', '', pages)
assert 'DOMAIN' not in pages and 'CONTACT_EMAIL' not in pages and 'LAUNCH_DATE' not in pages
# Installable web app: manifest, icons and a network-first service worker live in src/pwa and ship beside index.html.
PWA_HEAD = ('<link rel="manifest" href="manifest.webmanifest">\n'
            '<meta name="theme-color" content="#F7F6F2" media="(prefers-color-scheme: light)">\n'
            '<meta name="theme-color" content="#15171A" media="(prefers-color-scheme: dark)">\n'
            '<meta name="mobile-web-app-capable" content="yes">\n'
            '<meta name="apple-mobile-web-app-capable" content="yes">\n'
            '<meta name="apple-mobile-web-app-title" content="Berthbound">\n'
            '<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png">\n'
            '<link rel="apple-touch-icon" href="apple-touch-icon.png">\n')
PWA_FOOT = ("<script>if('serviceWorker' in navigator&&location.protocol==='https:'){"
            "addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}))}</script>\n")
dist = root / 'dist'
dist.mkdir(exist_ok=True)
draw_share_card(dist / 'cup-odds.png', share)
share_alt = 'MLS Cup title odds: ' + ', '.join(row['name'] + ' ' + row['label'] for row in share['rows']) + '.'
from html import escape
PWA_HEAD += ('<meta property="og:image" content="' + PAGES_URL + 'cup-odds.png">\n'
             '<meta property="og:image:width" content="1200">\n'
             '<meta property="og:image:height" content="630">\n'
             '<meta property="og:image:alt" content="' + escape(share_alt, quote=True) + '">\n'
             '<meta name="twitter:image" content="' + PAGES_URL + 'cup-odds.png">\n'
             '<meta name="twitter:image:alt" content="' + escape(share_alt, quote=True) + '">\n')
assert pages.count('</head>') == 1 and pages.count('</body>') == 1
pages = pages.replace('</head>', PWA_HEAD + '</head>').replace('</body>', PWA_FOOT + '</body>')
(root / 'dist').mkdir(exist_ok=True)
(root / 'dist' / 'index.html').write_text(pages, encoding='utf-8', newline='\n')
(root / 'dist' / '.nojekyll').write_text('')
import shutil
for f in sorted((src / 'pwa').iterdir()):
    shutil.copyfile(f, root / 'dist' / f.name)
print('dist/index.html', len(pages), 'bytes, plus', 1 + len(list((src / 'pwa').iterdir())), 'app and share files')
