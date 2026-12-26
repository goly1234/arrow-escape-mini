// 构建脚本：把 src/game.js 内联进 index.html，产出零依赖单文件
// 产物：arrow-game/index.html 与 www/index.html（Capacitor WebView 用）
// 用法：node build.js
// 关键点：replace 必须用函数形式，避免内联内容里的 $& 等被当成替换模式
'use strict';
const fs = require('fs');
const path = require('path');

const root = __dirname;
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const srcHtml = read('src/index.html');
const game = read('src/game.js');
const MARK = '/*__GAME__*/';
if (srcHtml.indexOf(MARK) < 0) {
  console.error('src/index.html 缺少占位注释 ' + MARK);
  process.exit(1);
}

const html = srcHtml.replace(MARK, function () { return game; });
const out = path.join(root, 'index.html');
fs.writeFileSync(out, html);
console.log('build ok ->', out, (html.length / 1024).toFixed(0) + ' KB');

const webDir = path.join(root, 'www');
fs.mkdirSync(webDir, { recursive: true });
fs.writeFileSync(path.join(webDir, 'index.html'), html);
console.log('build ok ->', path.join(webDir, 'index.html'));
