#!/usr/bin/env node
// Merakit src/ menjadi satu file HTML mandiri: dist/AksaRaa_v5.html (+ dist/index.html untuk GitHub Pages).
// Pemakaian:  node build.mjs      (tanpa dependensi)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, 'src');
const read = (...p) => fs.readFileSync(path.join(src, ...p), 'utf8');

let html = read('index.template.html');
html = html.replace(/<!--@css ([\w.\-]+)(?: id=([\w\-]+))?-->/g,
  (_, file, id) => `<style${id ? ` id="${id}"` : ''}>\n${read('css', file)}</style>`);
const files = fs.readdirSync(path.join(src, 'js')).filter(f => f.endsWith('.js')).sort();
const js = files.map(f => read('js', f)).join('');
html = html.replace('<!--@js-->', () => `<script>\n${js}</script>`);

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'AksaRaa_v5.html'), html);
fs.writeFileSync(path.join(root, 'dist', 'index.html'), html);
console.log(`OK  dist/AksaRaa_v5.html  ${(html.length / 1024).toFixed(1)} KB  (${files.length} modul JS)`);
