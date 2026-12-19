// Gera os PNGs do mascote a partir dos SVGs em assets/logo/vetor/ com resvg-js.
// 16 e 32 px usam mascote-pequeno.svg (traço grosso, legível); o resto usa mascote.svg.
// Uso: cd scripts && npm install && node build-icons.mjs [pasta-de-saída]
// Sem pasta, grava em assets/logo/vetor/png/ (prévia). Para trocar os ícones: node build-icons.mjs ../icons
import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = (n) => readFileSync(resolve(root, "assets/logo/vetor", n), "utf8");
const out = resolve(process.cwd(), process.argv[2] || resolve(root, "assets/logo/vetor/png"));
mkdirSync(out, { recursive: true });

const big = src("mascote.svg"), small = src("mascote-pequeno.svg");
const jobs = [[16, small], [32, small], [48, big], [128, big], [512, big]];
for (const [size, svg] of jobs) {
  const png = new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
  const name = size === 512 ? "logo-512.png" : `icon-${size}.png`;
  writeFileSync(resolve(out, name), png);
  console.log(`${name}  ${png.length} bytes`);
}
