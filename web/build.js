// web/src → web/index.html (인터넷 없이 더블클릭으로 열리는 한 파일). 실행: npm run build
const fs = require('fs'), path = require('path');
const r = require('esbuild').buildSync({ entryPoints: [path.join(__dirname, 'src/main.js')], bundle: true, minify: true, write: false, format: 'iife', loader: { '.glb': 'binary' }, legalComments: 'inline' });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
fs.writeFileSync(path.join(__dirname, 'index.html'), fs.readFileSync(path.join(__dirname, 'src/index.html'), 'utf8').replace('/*BUNDLE*/', () => js));
console.log('web/index.html', js.length);
