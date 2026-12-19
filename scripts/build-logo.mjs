// Fonte única do mascote do Zap Dump. Gera os SVGs em assets/logo/vetor/ e a
// página de apresentação assets/logo/vetores.html (com os mesmos desenhos inline).
// Uso: node scripts/build-logo.mjs   (depois, PNGs: cd scripts && node build-icons.mjs)
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "assets/logo/vetor");
mkdirSync(outDir, { recursive: true });

/* ---------- geometria (viewBox 64) ---------- */
// Desenho "antes" com a pontinha triangular alinhada: bola (centro 34,30 r27) e
// pontinha num contorno só, com curvas suaves nas emendas e degradê contínuo.
const BUBBLE = "M27.47 56.2A27 27 0 1 0 9.15 40.55Q10.62 43.5 9.96 47L7.84 58.13Q7.6 59.4 8.9 59.05L20.31 55.99Q23.89 55.03 27.47 56.2Z";

const C = {
  top: "#1e8c78", mid: "#3cb27e", low: "#5bd884",   // degradê do ícone
  rim: "#0b4f45", ink: "#174f43", inkSmall: "#174f43", blush: "#f2909f",
  dark: "#111b21", light: "#ffffff", green: "#21c063",
};

// Rostos: o grande tem traço fino; o pequeno (16–32 px) tem traço grosso para não sumir.
const ONE = { w: 3, eyes: ["M21 28Q25.5 22.5 30 28", "M38 28Q42.5 22.5 47 28"], smile: "M27 36Q34 43.5 41 36", blush: [[19.5, 35, 3.3, 2], [48.5, 35, 3.3, 2]] };
const FACE = { big: ONE, small: ONE };

let n = 0;
const ids = (p) => { const k = `${p}${n++}`; return (s) => `${k}${s}`; };

/** Desenho do mascote (só o conteúdo, sem <svg>). mode: color | small | mono */
function mascot({ mode = "color", monoColor = C.dark, prefix = "zt" } = {}) {
  const id = ids(prefix);
  const f = mode === "small" ? FACE.small : FACE.big;
  const eyes = f.eyes.map((d) => `<path d="${d}"/>`).join("");
  if (mode === "mono") {
    // Uma cor só, com o rosto vazado (funciona em qualquer fundo, carimbo, favicon monocromático).
    const fm = FACE.small;
    return `<defs><mask id="${id("m")}" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
<path d="${BUBBLE}" fill="#fff"/><g fill="none" stroke="#000" stroke-width="${fm.w}" stroke-linecap="round">${fm.eyes.map((d) => `<path d="${d}"/>`).join("")}<path d="${fm.smile}"/></g></mask></defs>
<g class="wav-m-body"><rect width="64" height="64" fill="${monoColor}" mask="url(#${id("m")})"/></g>`;
  }
  const rimLight = false
    ? `<g clip-path="url(#${id("c")})"><path d="${BUBBLE}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2.2" filter="url(#${id("f")})"/></g>` : "";
  return `<defs>
<clipPath id="${id("c")}"><path d="${BUBBLE}"/></clipPath>
<linearGradient id="${id("g")}" x1="60" y1="4" x2="8" y2="60" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${C.top}"/><stop offset=".5" stop-color="${C.mid}"/><stop offset="1" stop-color="${C.low}"/></linearGradient>
<radialGradient id="${id("r")}" cx="32" cy="32" r="30" gradientUnits="userSpaceOnUse"><stop offset=".78" stop-color="${C.rim}" stop-opacity="0"/><stop offset="1" stop-color="${C.rim}" stop-opacity=".22"/></radialGradient>
<filter id="${id("f")}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".9"/></filter>
</defs>
<g class="wav-m-body">
<path d="${BUBBLE}" fill="url(#${id("g")})"/>
${f.blush.map(([cx, cy, rx, ry]) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${C.blush}" opacity=".9"/>`).join("")}
<g class="wav-m-eyes" fill="none" stroke="${mode === "small" ? C.inkSmall : C.ink}" stroke-width="${f.w}" stroke-linecap="round">${eyes}</g>
<path class="wav-m-smile" d="${f.smile}" fill="none" stroke="${mode === "small" ? C.inkSmall : C.ink}" stroke-width="${f.w}" stroke-linecap="round"/>
</g>`;
}

const FONT = `font-family="'Segoe UI', system-ui, -apple-system, Helvetica, Arial, sans-serif" font-weight="700"`;
const wordmark = (x, y, size, zap, texto, anchor = "start") =>
  `<text x="${x}" y="${y}" ${FONT} font-size="${size}" letter-spacing="-0.02em" text-anchor="${anchor}"><tspan fill="${zap}">Zap</tspan><tspan fill="${texto}" dx="0.22em">Dump</tspan></text>`;

const a11y = (title) => `<title>${title}</title>`;
const svg = (vb, body, title, extra = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${extra} role="img">${a11y(title)}${body}</svg>`;

/* ---------- arquivos ---------- */
const files = {
  "mascote.svg": () => svg("0 0 64 64", mascot(), "Zap Dump", ' width="512" height="512"'),
  "mascote-pequeno.svg": () => svg("0 0 64 64", mascot({ mode: "small" }), "Zap Dump", ' width="64" height="64"'),
  "mascote-mono-escuro.svg": () => svg("0 0 64 64", mascot({ mode: "mono", monoColor: C.dark }), "Zap Dump", ' width="512" height="512"'),
  "mascote-mono-claro.svg": () => svg("0 0 64 64", mascot({ mode: "mono", monoColor: C.light }), "Zap Dump", ' width="512" height="512"'),
  "zapdump-horizontal.svg": () => svg("0 0 258 64", `${mascot()}${wordmark(72, 42.5, 30, C.dark, "#159b52")}`, "Zap Dump", ' width="516" height="128"'),
  "zapdump-horizontal-escuro.svg": () => svg("0 0 258 64", `${mascot()}${wordmark(72, 42.5, 30, C.light, C.green)}`, "Zap Dump", ' width="516" height="128"'),
  "zapdump-vertical.svg": () => svg("0 0 120 104", `<g transform="translate(26 0) scale(1.06)">${mascot()}</g>${wordmark(60, 97, 22, C.dark, "#159b52", "middle")}`, "Zap Dump", ' width="360" height="312"'),
};
for (const [name, make] of Object.entries(files)) writeFileSync(resolve(outDir, name), make() + "\n");

/* ---------- página ---------- */
const inline = (vb, body, size, h) => `<svg viewBox="${vb}" width="${size}" height="${h ?? size}" aria-hidden="true">${body}</svg>`;
const m = (size, opts) => `<span class="wav-mascot" style="width:${size}px;height:${size}px">${inline("0 0 64 64", mascot(opts), size)}</span>`;
const auto = (size) => m(size, { mode: size <= 40 ? "small" : "color" });

// desenho atual (src/ui.js), para comparar
const current = (size) => { const id = `cur${n++}`; return `<span class="wav-mascot" style="width:${size}px;height:${size}px"><svg viewBox="0 0 64 64" width="${size}" height="${size}"><defs><linearGradient id="${id}" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e8c78"/><stop offset="1" stop-color="#5bd884"/></linearGradient></defs><g class="wav-m-body"><circle cx="34" cy="30" r="27" fill="url(#${id})"/><path d="M13 44 L7.5 59.5 Q7 61 8.6 60.4 L26 54.5 Z" fill="url(#${id})"/><g class="wav-m-eyes" fill="none" stroke="#174f43" stroke-width="3.6" stroke-linecap="round"><path d="M21 28 Q25.5 22.5 30 28"/><path d="M38 28 Q42.5 22.5 47 28"/></g><ellipse cx="19.5" cy="35" rx="3.3" ry="2" fill="#f2909f" opacity="0.9"/><ellipse cx="48.5" cy="35" rx="3.3" ry="2" fill="#f2909f" opacity="0.9"/><path class="wav-m-smile" d="M27 36 Q34 43.5 41 36" fill="none" stroke="#174f43" stroke-width="3.6" stroke-linecap="round"/></g></svg></span>`; };

const SIZES = [160, 64, 48, 32, 24, 16];
const strip = (fn, cls, label = "") => `<div class="stage ${cls}" style="position:relative">${label ? `<span style="position:absolute;top:12px;left:14px;font:700 11px/1 system-ui;letter-spacing:.08em;padding:5px 9px;border-radius:99px;background:${label === "ANTES" ? "#e5484d" : "#21c063"};color:#fff">${label}</span>` : ""}${SIZES.map((s) => `<div class="size">${fn(s)}<span>${s}px</span></div>`).join("")}</div>`;
const pngRow = (dir, label) => `<div class="pngrow">${[128, 48, 32, 16].map((s) => `<div class="size"><img src="${dir}/icon-${s}.png" width="${s}" height="${s}" alt=""><span>${label} ${s}</span></div>`).join("")}</div>`;

const page = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Zap Dump — logo e mascote</title>
<style>
:root{--bg:#161717;--panel:#1d1f1f;--text:#fafafa;--dim:#a5a9a8;--line:rgba(255,255,255,.1);--green:#21c063}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.55 "Segoe UI",system-ui,sans-serif}
main{max-width:1180px;margin:0 auto;padding:44px 24px 90px}h1{font-size:30px;margin:0 0 6px;letter-spacing:-.01em}h2{font-size:19px;margin:0 0 6px}
.lead,.notes{color:var(--dim);max-width:74ch}.lead{margin:0 0 30px}.notes{margin:0 0 18px;font-size:14px}.notes b{color:var(--text);font-weight:600}
.card{background:var(--panel);border:1px solid var(--line);border-radius:20px;padding:24px;margin-bottom:20px}
.row{display:grid;grid-template-columns:1fr 1fr;gap:14px}.row3{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
.stage{border-radius:16px;padding:22px;display:flex;align-items:flex-end;gap:26px;flex-wrap:wrap}
.light{background:#fff;color:#54656f}.dark{background:#0b0c0c;color:#a5a9a8;border:1px solid var(--line)}.wa{background:#21c063}.paper{background:#f0ebe3;color:#54656f}
.size{display:flex;flex-direction:column;align-items:center;gap:8px;font-size:11px}
.tile{border-radius:16px;padding:26px;display:grid;place-items:center;gap:10px;font-size:12px;min-height:170px}
.ctx{margin-top:14px;display:flex;gap:14px;flex-wrap:wrap}
.menu{display:flex;align-items:center;gap:12px;padding:10px 16px;border-radius:16px;font-size:14.5px}.menu.light{color:#111b21;box-shadow:0 2px 10px rgba(0,0,0,.12)}.menu.dark{background:#1d1f1f;color:#fafafa}
.tab{display:flex;align-items:center;gap:8px;padding:7px 12px;border-radius:8px 8px 0 0;font-size:12px}.tab.light{background:#dee1e6;color:#111}.tab.dark{background:#35363a;color:#eee}
.pngrow{display:flex;gap:26px;align-items:flex-end}.col{flex-direction:column;align-items:flex-start;gap:18px}
ul.rules{margin:0;padding-left:20px;color:var(--dim);font-size:14px}ul.rules li{margin:4px 0}ul.rules b{color:var(--text)}
.chips{display:flex;gap:10px;flex-wrap:wrap}.chip{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--dim)}.chip i{width:22px;height:22px;border-radius:6px;border:1px solid var(--line)}
code{font-size:12.5px;color:#cfd3d2}
.wav-mascot{flex:none;display:inline-grid;place-items:center;cursor:pointer}.wav-mascot svg{display:block;overflow:visible}
.wav-m-eyes{transform-box:fill-box;transform-origin:center}.blink .wav-m-eyes{animation:blink .28s ease}@keyframes blink{50%{transform:scaleY(.12)}}
.hop svg{animation:hop .5s cubic-bezier(.3,1.6,.5,1)}@keyframes hop{40%{transform:translateY(-14%) scale(1.04,.96)}}
@media (max-width:860px){.row,.row3{grid-template-columns:1fr 1fr}}
</style></head><body><main>
<h1>Zap Dump · logo e mascote</h1>
<p class="lead">Refinamento do balão sorridente seguindo o processo da skill <b>SVG Logo Designer</b>: conceito escolhido, teste em todos os tamanhos, versões de cor, logo com nome e regras de uso. Tudo sai de <code>scripts/build-logo.mjs</code>. Clique num mascote para ver a piscada e o pulo.</p>

<section class="card"><h2>Antes e depois</h2>
<p class="notes">Antes: a pontinha era um triângulo colado por cima da bola, com degradê próprio (emenda e cor quebrada). Depois: o <b>mesmo desenho</b>, com bola e pontinha num contorno só, curva suave nas emendas, degradê contínuo e traço do rosto um pouco mais fino (3.6 → 3).</p>
<div class="row">${strip(current, "dark", "ANTES")}${strip(auto, "dark", "DEPOIS")}</div>
<div class="row" style="margin-top:14px">${strip(current, "light", "ANTES")}${strip(auto, "light", "DEPOIS")}</div></section>

<section class="card"><h2>Versões de cor</h2>
<p class="notes">Colorida (padrão). Monocromática escura e clara, com o rosto vazado, para lugares de uma cor só (carimbo, marca d'água, fundo verde). Nunca coloque a colorida sobre o verde do WhatsApp; ali vai a mono clara.</p>
<div class="row3">
<div class="tile light">${m(96)}<span>colorida · fundo claro</span></div>
<div class="tile dark">${m(96)}<span>colorida · fundo escuro</span></div>
<div class="tile paper"><span class="wav-mascot" style="width:96px;height:96px">${inline("0 0 64 64", mascot({ mode: "mono", monoColor: C.dark }), 96)}</span><span>mono escura</span></div>
<div class="tile wa" style="color:#fff"><span class="wav-mascot" style="width:96px;height:96px">${inline("0 0 64 64", mascot({ mode: "mono", monoColor: C.light }), 96)}</span><span>mono clara · sobre verde</span></div>
</div>
<div class="chips" style="margin-top:16px">${[["degradê topo", C.top], ["degradê meio", C.mid], ["degradê base", C.low], ["rosto", C.ink], ["bochecha", C.blush], ["texto", C.dark], ["verde WhatsApp", C.green]].map(([l, c]) => `<span class="chip"><i style="background:${c}"></i>${l} <code>${c}</code></span>`).join("")}</div></section>

<section class="card"><h2>Logo com nome</h2>
<p class="notes">Horizontal para cabeçalho, loja do Chrome e README; vertical para perfis e capas. O nome usa a fonte do sistema em negrito (a extensão não tem fonte própria), "Zap" na cor do texto e "Texto" em verde.</p>
<div class="row">
<div class="tile light">${inline("0 0 258 64", `${mascot()}${wordmark(72, 42.5, 30, C.dark, "#159b52")}`, 372, 96)}</div>
<div class="tile dark">${inline("0 0 258 64", `${mascot()}${wordmark(72, 42.5, 30, C.light, C.green)}`, 372, 96)}</div>
<div class="tile light">${inline("0 0 120 104", `<g transform="translate(26 0) scale(1.06)">${mascot()}</g>${wordmark(60, 97, 22, C.dark, "#159b52", "middle")}`, 220, 191)}</div>
<div class="tile dark">${inline("0 0 120 104", `<g transform="translate(26 0) scale(1.06)">${mascot()}</g>${wordmark(60, 97, 22, C.light, C.green, "middle")}`, 220, 191)}</div>
</div></section>

<section class="card"><h2>Em uso</h2>
<div class="ctx">
<div class="menu light">${m(24)} Exportar conversa</div><div class="menu dark">${m(24)} Exportar conversa</div>
<div class="tab light">${m(16, { mode: "small" })} Zap Dump</div><div class="tab dark">${m(16, { mode: "small" })} Zap Dump</div>
<div class="menu dark">${m(34)}<span><b>Lendo a conversa…</b><br><span style="color:#a5a9a8;font-size:13px">128 mensagens · 4 áudios</span></span></div>
</div></section>

<section class="card"><h2>PNGs gerados com resvg-js</h2>
<p class="notes">Linha de cima: <code>icons/</code> de hoje. Linha de baixo: novos, de <code>assets/logo/vetor/png/</code> (rode <code>node build-icons.mjs</code> na pasta scripts). Tamanho real.</p>
<div class="row"><div class="stage dark col">${pngRow("../../icons", "atual")}${pngRow("vetor/png", "novo")}</div><div class="stage light col">${pngRow("../../icons", "atual")}${pngRow("vetor/png", "novo")}</div></div></section>

<section class="card"><h2>Regras de uso</h2>
<ul class="rules">
<li><b>Tamanho:</b> o mesmo desenho serve de 16px para cima. O nome só aparece a partir de 120px de largura.</li>
<li><b>Respiro:</b> deixe em volta pelo menos metade da altura do balão, sem texto nem outro elemento.</li>
<li><b>Fundo:</b> colorida sobre branco, cinza ou preto; mono clara sobre verde ou foto; mono escura em impressão de uma cor.</li>
<li><b>Não:</b> esticar, girar, trocar as cores, pôr sombra ou contorno, nem desenhar um telefone dentro (fica parecido demais com o logo do WhatsApp).</li>
<li><b>Animação:</b> mantenha as classes <code>wav-m-body</code>, <code>wav-m-eyes</code> e <code>wav-m-smile</code>; o GSAP do <code>fx.js</code> depende delas.</li>
</ul></section>
</main>
<script>
document.addEventListener("click",(e)=>{const m=e.target.closest(".wav-mascot");if(!m)return;m.classList.remove("blink","hop");void m.offsetWidth;m.classList.add("blink","hop");setTimeout(()=>m.classList.remove("blink","hop"),600)});
setInterval(()=>{const a=document.querySelectorAll(".wav-mascot");const o=a[Math.floor(Math.random()*a.length)];o.classList.add("blink");setTimeout(()=>o.classList.remove("blink"),300)},900);
</script></body></html>
`;
writeFileSync(resolve(root, "assets/logo/vetores.html"), page);
console.log("SVGs:", Object.keys(files).join(", "));
console.log("Página: assets/logo/vetores.html");
