#!/usr/bin/env python3
"""Alternatif build.mjs tanpa Node:  python3 build.py"""
import os, re
root = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(root, 'src')
rd = lambda *p: open(os.path.join(src, *p), encoding='utf-8').read()
html = rd('index.template.html')
html = re.sub(r'<!--@css ([\w.\-]+)(?: id=([\w\-]+))?-->',
              lambda m: '<style%s>\n%s</style>' % (' id="%s"' % m.group(2) if m.group(2) else '', rd('css', m.group(1))), html)
files = sorted(f for f in os.listdir(os.path.join(src, 'js')) if f.endswith('.js'))
js = ''.join(rd('js', f) for f in files)
html = html.replace('<!--@js-->', '<script>\n' + js + '</script>')
os.makedirs(os.path.join(root, 'dist'), exist_ok=True)
for name in ('AksaRaa_v5.html', 'index.html'):
    open(os.path.join(root, 'dist', name), 'w', encoding='utf-8', newline='\n').write(html)
print('OK  dist/AksaRaa_v5.html  %.1f KB  (%d modul JS)' % (len(html) / 1024, len(files)))
