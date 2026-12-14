// Turns plain game screenshots into App Store images with a caption.
// Put screenshots in store/raw/1.png ... 8.png, then run: npm run store:shots
import sharp from 'sharp';
import { existsSync, mkdirSync } from 'node:fs';

const CAPTIONS = [
  'Build towers.\nStop the slimes!',
  'Upgrade and\nchoose your power',
  'Lead a brave\nhedgehog knight',
  'Beat giant\nbosses',
  '12 storybook\nmaps',
  'Earn stars,\nunlock upgrades',
  'A new challenge\nevery day',
  'No forced ads.\nPlays offline.',
];
const CAPTIONS_ES = [
  'Construye torres.\n¡Detén a los slimes!',
  'Mejora y elige\ntu poder',
  'Guía al erizo\ncaballero',
  'Vence a los\njefes gigantes',
  '12 mapas\nde cuento',
  'Gana estrellas,\ndesbloquea mejoras',
  'Un reto nuevo\ncada día',
  'Sin anuncios.\nJuega sin internet.',
];
const SIZES = { iphone: [1290, 2796], ipad: [2064, 2752] };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function background(w, h, caption) {
  const lines = caption.split('\n');
  const fs = Math.round(w * 0.085);
  const top = Math.round(h * 0.07);
  const text = lines.map((l, i) => `<text x="${w / 2}" y="${top + fs * (i + 1) * 1.08}" text-anchor="middle"
     font-family="Arial Black, Arial, Helvetica, sans-serif" font-weight="900" font-size="${fs}"
     fill="#ffffff" stroke="#1d4f8a" stroke-width="${fs * 0.16}" paint-order="stroke" stroke-linejoin="round">${esc(l)}</text>`).join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fdcff"/><stop offset="0.55" stop-color="#4fb0ee"/><stop offset="1" stop-color="#2a7fd4"/></linearGradient>
  <linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fe36a"/><stop offset="1" stop-color="#3f9e3a"/></linearGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/>
  <ellipse cx="${w * 0.2}" cy="${h * 1.02}" rx="${w * 0.7}" ry="${h * 0.12}" fill="url(#h)"/>
  <ellipse cx="${w * 0.85}" cy="${h * 1.04}" rx="${w * 0.6}" ry="${h * 0.11}" fill="#5cc24e"/>
  ${text}</svg>`);
}

async function frame(raw, w, h, caption) {
  const shotW = Math.round(w * 0.86);
  const maxH = Math.round(h * 0.72);
  const img = sharp(raw).resize({ width: shotW, height: maxH, fit: 'inside' });
  const { data, info } = await img.png().toBuffer({ resolveWithObject: true });
  const r = Math.round(w * 0.05);
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}"><rect width="${info.width}" height="${info.height}" rx="${r}" fill="#fff"/></svg>`);
  const rounded = await sharp(data).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const pad = Math.round(w * 0.012);
  const border = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width + pad * 2}" height="${info.height + pad * 2}"><rect width="${info.width + pad * 2}" height="${info.height + pad * 2}" rx="${r + pad}" fill="#ffffff"/></svg>`);
  const left = Math.round((w - info.width) / 2);
  const top = h - info.height - Math.round(h * 0.06);
  return sharp(background(w, h, caption))
    .composite([
      { input: border, left: left - pad, top: top - pad },
      { input: rounded, left, top },
    ])
    .removeAlpha()
    .png()
    .toBuffer();
}

const LANGS = [
  ['', CAPTIONS],
  ['es-MX/', CAPTIONS_ES],
];
let made = 0;
for (const [prefix, captions] of LANGS) {
  for (const [kind, [w, h]] of Object.entries(SIZES)) {
    const out = `store/screenshots/${prefix}${kind}`;
    mkdirSync(out, { recursive: true });
    for (let i = 0; i < captions.length; i++) {
      const raw = `store/raw/${i + 1}.png`;
      if (!existsSync(raw)) continue;
      await sharp(await frame(raw, w, h, captions[i])).toFile(`${out}/${i + 1}.png`);
      made++;
    }
  }
}
console.log(made ? `Made ${made} store images in store/screenshots/` : 'No screenshots found. Put them in store/raw/1.png ... 8.png');
