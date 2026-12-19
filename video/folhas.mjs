// Folha de conferência: quadros do vídeo, pelos segundos da gravação original.
// Uso: node folhas.mjs saida/q/a 2.8 5 9 ...
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { readFileSync } from "node:fs";
import path from "node:path";
const [pre, ...ts] = process.argv.slice(2), { cortes } = JSON.parse(readFileSync("src/tempo.json", "utf8"));
const q = (s) => {
  let n = 0;
  for (const [a, b] of cortes) { const f = s * 30; if (f < a) return n; if (f < b) return Math.round(n + f - a); n += b - a; }
  return Math.round(n + s * 30 - cortes.at(-1)[1]);
};
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") }), b = await openBrowser("chrome");
const composition = await selectComposition({ serveUrl, id: "ZapDump", puppeteerInstance: b });
for (const [i, t] of ts.entries()) await renderStill({ serveUrl, composition, frame: q(+t), output: `${pre}-${String(i).padStart(2, "0")}.jpg`, imageFormat: "jpeg", scale: 0.5, puppeteerInstance: b });
await b.close({ silent: true });
