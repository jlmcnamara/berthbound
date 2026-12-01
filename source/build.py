#!/usr/bin/env python3
"""Assemble Berthbound from src/ into index.html (full site) and preview.html (claude.ai Artifact body).
Usage: python3 build.py"""
import pathlib, re
root = pathlib.Path(__file__).parent
src = root / 'src'
head = (src / 'head.html').read_text()
body = (src / 'body.html').read_text()
foot = (src / 'foot.html').read_text()
js = '\n'.join((src / f).read_text() for f in ('engine.js', 'playoff-engine.js', 'app.js'))

site_head = head.replace('<meta name="claude:viewport-fit-sides" content="cover">\n', '')
index = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
         '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
         + site_head + '</head>\n<body>\n' + body + '\n<script>\n' + js + '</script>\n\n' + foot + '</body>\n</html>\n')
(root / 'index.html').write_text(index)

# Artifact body: no doctype/html/head/body, no site links, no share links (artifact frames keep only a plain #name).
prev_head = '\n'.join(l for l in head.splitlines() if not re.search(r'rel="canonical"|property="og:|name="twitter:|<!-- (ANALYTICS|BETA)', l)) + '\n'
prev_foot = re.sub(r'<!--NAV-->.*?<!--/NAV-->\n?', '', foot, flags=re.S)
prev_js = js.replace('const PREVIEW=/*PREVIEW*/false;', 'const PREVIEW=/*PREVIEW*/true;')
assert prev_js != js, 'preview flag not found'
preview = prev_head + body + '\n<script>\n' + prev_js + '</script>\n\n' + prev_foot
(root / 'preview.html').write_text(preview)
print('index.html', len(index), 'bytes; preview.html', len(preview), 'bytes')

# Standalone GitHub Pages build: one self-contained file, no links to the unfinished about/privacy/terms pages.
PAGES_URL = 'https://jlmcnamara.github.io/berthbound/'
pages = re.sub(r'<!--NAV-->.*?<!--/NAV-->\n?', '', index, flags=re.S).replace('https://DOMAIN/', PAGES_URL)
pages = re.sub(r'<!-- (ANALYTICS|BETA):[^>]*-->\n?', '', pages)
assert 'DOMAIN' not in pages and 'CONTACT_EMAIL' not in pages and 'LAUNCH_DATE' not in pages
(root / 'dist').mkdir(exist_ok=True)
(root / 'dist' / 'index.html').write_text(pages)
(root / 'dist' / '.nojekyll').write_text('')
print('dist/index.html', len(pages), 'bytes')
