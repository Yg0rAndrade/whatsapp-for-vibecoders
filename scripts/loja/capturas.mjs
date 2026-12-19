// Gera loja/ : capturas 1280x800, imagem promocional 440x280 e as telas cruas (loja/telas).
// As telas são da extensão de verdade, rodando numa conversa fictícia. Uso: node capturas.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { abrir, root } from "./base.mjs";
const out = join(root, "loja"), telas = join(out, "telas");
mkdirSync(telas, { recursive: true });
const size = { width: 1120, height: 700 };
const tela = (p, n) => p.screenshot({ path: join(telas, `${n}.png`) });
const a = await abrir({ size, scale: 2, mock: { lento: 1600 }, sync: { trExport: true } });
const { page } = a;
// janela
await page.click(".wav-header-btn"); await page.waitForTimeout(900); await page.mouse.move(5, 690); await page.waitForTimeout(400);
await tela(page, "janela");
// exportação em andamento
const d = page.waitForEvent("download", { timeout: 60000 });
await page.click('#wav-modal [data-act="export"]');
await page.waitForFunction(() => /KB|MB/.test(document.querySelector("#wav-stage .wav-st-now small")?.textContent || "") && +document.querySelector('#wav-stage [data-kind="text"] i').textContent >= 2, null, { timeout: 30000 });
await page.waitForTimeout(700); await tela(page, "exportando");
const buf = readFileSync(await (await d).path());
const h = buf.indexOf("conversa.md") - 30; const ini = h + 30 + buf.readUInt16LE(h + 26) + buf.readUInt16LE(h + 28);
let e = buf.lastIndexOf(Buffer.from("PK\x05\x06")), o = buf.readUInt32LE(e + 16); const nomes = []; let md = "";
for (let i = buf.readUInt16LE(e + 10); i--; ) { const nl = buf.readUInt16LE(o + 28), n = buf.toString("utf8", o + 46, o + 46 + nl), c = buf.readUInt32LE(o + 20); nomes.push(n); if (n === "conversa.md") { const raw = buf.subarray(ini, ini + c); md = (buf.readUInt16LE(o + 10) ? inflateRawSync(raw) : raw).toString("utf8"); } o += 46 + nl + buf.readUInt16LE(o + 30) + buf.readUInt16LE(o + 32); }
writeFileSync(join(telas, "conversa.md"), md);
await page.waitForTimeout(7000);
await page.evaluate(() => { const s = document.querySelector(".sc"); s.scrollTop = s.scrollHeight; }); await page.waitForTimeout(900);
await tela(page, "transcricao");
await a.fechar();
const b = await abrir({ size, scale: 2, dark: true }); // leitor no escuro
const caixa = (n) => b.page.locator(".wav-tr").nth(n);
for (const n of [0, 1]) { await caixa(n).locator(".wav-tr-btn").first().click(); await b.page.waitForTimeout(2500); }
await caixa(1).locator(".wav-tr-text").hover(); await caixa(1).locator(".wav-tr-read").click(); await b.page.waitForTimeout(600);
for (let i = 0; i < 3; i++) await b.page.click('[data-act="bigger"]'); await b.page.mouse.move(600, 690); await b.page.evaluate(() => document.activeElement.blur());
await tela(b.page, "leitor");

// arquivo: o conversa.md que saiu da exportação acima
const url = (f, t) => `data:${t};base64,${readFileSync(f).toString("base64")}`;
const font = `@font-face{font-family:B;src:url(${url("bricolage-grotesque-latin.woff2", "font/woff2")});font-weight:200 800}`;
const logo = readFileSync(join(root, "icons/zapdump.svg"), "utf8").replace('viewBox="0 0 64 64" width="512" height="512"', 'viewBox="7 3 55 57" style="width:100%;height:100%;display:block"');
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const linha = (l) => esc(l).replace(/^(#+ .*)$/, "<b class=h>$1</b>").replace(/^(\*\*.*\*\*)$/, "<b>$1</b>").replace(/(`[^`]+`)/g, "<i>$1</i>").replace(/(_Transcrição:_)/, "<u>$1</u>").replace(/(!?\[[^\]]+\]\([^)]+\))/, "<s>$1</s>");
const arq = await b.ctx.newPage(); await arq.setViewportSize(size);
await arq.setContent(`<style>${font}*{box-sizing:border-box}body{margin:0;width:1120px;height:700px;display:flex;background:#fffdf9;color:#26332d;font:15px/1.62 Consolas,monospace}
nav{width:290px;flex:none;padding:26px 24px;background:#f3efe7;border-right:1px solid #e2dccf;line-height:2.1}nav strong{display:block;font:600 16px "Segoe UI";margin-bottom:12px}pre{margin:0;padding:24px 30px;white-space:pre-wrap;font:inherit;overflow:hidden}
b.h{color:#15694d}i{font-style:normal;color:#8a5a14}u{text-decoration:none;color:#b3376c;font-weight:700}s{text-decoration:none;color:#2661b8}</style>
<nav><strong>contexto-ia_horta-app.zip</strong>${nomes.map((n) => `<div>${esc(n)}</div>`).join("")}</nav><pre>${md.split("\n").map(linha).join("\n")}</pre>`);
await arq.waitForTimeout(300); await tela(arq, "arquivo");

// capturas com legenda
const CAPAS = [
  ["1-janela", "janela", "Leve a conversa inteira para a sua IA", "Escolha o período e o que vai junto. Sai um arquivo só."],
  ["2-exportando", "exportando", "Fotos, áudios e PDFs num pacote só", "Você acompanha cada arquivo e cancela quando quiser."],
  ["3-transcricao", "transcricao", "Leia o áudio em vez de ouvir", "Transcrição com a sua chave grátis do Groq, se você quiser."],
  ["4-arquivo", "arquivo", "Texto organizado por dia e por pessoa", "Em Markdown e JSON, com as transcrições no lugar certo."],
  ["5-leitor", "leitor", "Letra grande para ler com calma", "Tela cheia, tamanho ajustável, claro ou escuro."],
];
const capa = await b.ctx.newPage();
for (const [nome, t, titulo, sub] of CAPAS) {
  const dark = t === "leitor";
  await capa.setViewportSize({ width: 640, height: 400 }); // deviceScaleFactor 2 = 1280x800
  await capa.setContent(`<style>${font}*{box-sizing:border-box}body{margin:0;width:640px;height:400px;overflow:hidden;background:${dark ? "#10241d" : "#dff0e5"};color:${dark ? "#f1f8f4" : "#12382b"};font-family:"Segoe UI"}
  header{display:flex;align-items:center;gap:14px;padding:20px 32px 0}.l{width:46px;height:46px;flex:none}h1{margin:0;font:700 24px/1.12 B;letter-spacing:-.01em}p{margin:3px 0 0;font-size:13.5px;opacity:.85}
  img{position:absolute;left:32px;top:88px;width:576px;border-radius:10px;box-shadow:0 1px 0 rgba(0,0,0,.08),0 14px 34px rgba(13,50,37,.26)}</style>
  <header><div class="l">${logo}</div><div><h1>${titulo}</h1><p>${sub}</p></div></header><img src="${url(join(telas, `${t}.png`), "image/png")}">`);
  await capa.waitForTimeout(250); await capa.screenshot({ path: join(out, `captura-${nome}.png`) });
}
await b.fechar();
const c = await abrir({ scale: 1, page: false }); const promo = await c.ctx.newPage(); await promo.setViewportSize({ width: 440, height: 280 });
await promo.setContent(`<style>${font}*{box-sizing:border-box}body{margin:0;width:440px;height:280px;background:#dff0e5;color:#12382b;display:flex;align-items:center;gap:22px;padding:0 30px}div{width:128px;flex:none}h1{margin:0;font:800 42px/1 B;letter-spacing:-.02em}p{margin:10px 0 0;font:600 19px/1.3 "Segoe UI"}</style><div>${logo}</div><section><h1>Zap Dump</h1><p>Sua conversa<br>pronta para a IA</p></section>`);
await promo.waitForTimeout(250); await promo.screenshot({ path: join(out, "promocional-440x280.png") });
await c.fechar();
