// Desenha os ícones da extensão a partir do SVG, no Chromium. Uso: node icones.mjs
// 128 px: arte em 96 px com 16 px de respiro, como a Chrome Web Store pede.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
const b = await chromium.launch({ executablePath: process.env.CHROMIUM });
const p = await b.newPage();
// Recorta o desenho (balão) da folha de 64, para o ícone ocupar bem o espaço.
const svg = (n) => readFileSync(join(root, "assets/logo/vetor", n), "utf8").replace(/viewBox="0 0 64 64" width="\d+" height="\d+"/, 'viewBox="7 3 55 57" style="display:block;width:100%;height:100%"');
for (const [size, art, name] of [[16, 16, "mascote-pequeno.svg"], [32, 31, "mascote-pequeno.svg"], [48, 46, "mascote.svg"], [128, 96, "mascote.svg"]]) {
  // No 16 e 32 os traços do rosto engrossam, senão somem.
  const s = size < 48 ? svg(name).replaceAll('stroke-width="3"', `stroke-width="${size === 16 ? 5 : 3.8}"`) : svg(name);
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center"><div style="width:${art}px;height:${art}px">${s}</div>`);
  await p.screenshot({ path: join(root, `icons/icon-${size}.png`), omitBackground: true });
}
await b.close();
