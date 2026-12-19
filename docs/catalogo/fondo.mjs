// Genera img/fondo.jpg (fondo del catálogo). Necesita @napi-rs/canvas: npx -p @napi-rs/canvas node fondo.mjs img/fondo.jpg
import { createCanvas } from '@napi-rs/canvas';
import fs from 'fs';
const k = 2, W = 816 * k, H = 1056 * k;
const c = createCanvas(W, H), g = c.getContext('2d');
g.fillStyle = '#fff6ea'; g.fillRect(0, 0, W, H);
// Manchas de color de la paleta
const mancha = (x, y, rx, ry, rgb, a) => {
  g.save(); g.translate(x * k, y * k); g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx * k);
  gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx * k, 0, Math.PI * 2); g.fill(); g.restore();
};
mancha(0, 1056, 460, 380, '127,211,247', .48);
mancha(816, 600, 400, 340, '255,111,174', .24);
mancha(720, 0, 400, 300, '255,194,58', .36);
mancha(0, 320, 360, 300, '45,184,102', .17);
// Puntitos
g.fillStyle = 'rgba(31,42,92,0.09)';
for (let y = 12; y < 1056; y += 24) for (let x = 12; x < 816; x += 24) { g.beginPath(); g.arc(x * k, y * k, 1.4 * k, 0, Math.PI * 2); g.fill(); }
fs.writeFileSync(process.argv[2], c.toBuffer('image/jpeg', 88));
