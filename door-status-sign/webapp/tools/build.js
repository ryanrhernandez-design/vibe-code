/* Packs the app into one self-contained HTML file (styles, scripts and the
 * typeface inlined), so it can be opened directly, emailed or hosted as a
 * single file.   Run: node tools/build.js   ->  dist/door-sign-setup.html */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = function (p) { return fs.readFileSync(path.join(root, p), 'utf8'); };

let html = read('index.html');
let css = read('css/app.css');
const font = fs.readFileSync(path.join(root, 'fonts/BarlowCondensed-Bold.woff2')).toString('base64');
const fontRef = 'url("../fonts/BarlowCondensed-Bold.woff2")';
if (css.indexOf(fontRef) < 0) throw new Error('font reference not found in app.css');
css = css.replace(fontRef, 'url("data:font/woff2;base64,' + font + '")');

const link = '<link rel="stylesheet" href="css/app.css">';
if (html.indexOf(link) < 0) throw new Error('stylesheet link not found');
html = html.replace(link, function () { return '<style>\n' + css + '</style>'; });

let count = 0;
html = html.replace(/<script src="(js\/[a-z]+\.js)"><\/script>/g, function (m, src) {
  count++;
  const js = read(src).replace(/<\/script/gi, '<\\/script');
  return '<script>\n/* ' + src + ' */\n' + js + '</script>';
});
if (count !== 8) throw new Error('expected 8 scripts, inlined ' + count);
if (/(src|href)="(js|css|fonts)\//.test(html)) throw new Error('an external reference is left');

const licence = '<!-- Door Sign Setup, single-file build. The embedded typeface is Barlow Condensed Bold,\n' +
  '     Copyright 2017 The Barlow Project Authors, SIL Open Font License 1.1 (see fonts/OFL.txt in the source). -->\n';
html = html.replace('<!DOCTYPE html>\n', function () { return '<!DOCTYPE html>\n' + licence; });

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', 'door-sign-setup.html');
fs.writeFileSync(out, html);
console.log('wrote ' + path.relative(root, out) + '  ' + (html.length / 1024).toFixed(0) + ' kB');
