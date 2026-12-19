// Monta loja/prints/: uma imagem 1280x800 por função, a partir das telas em loja/prints/telas.
// As telas da conversa saíram do WhatsApp Web de verdade, com nomes, textos e fotos trocados por
// fictícios antes do print. O menu da extensão e o arquivo saem daqui, com dados de exemplo.
// Uso: node prints.mjs (PLAYWRIGHT e CHROMIUM como em testar.mjs)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { abrir, root } from "./base.mjs";
const out = join(root, "loja/prints"), telas = join(out, "telas");
const p2 = (n) => String(n).padStart(2, "0"), hoje = new Date(), dia = `${hoje.getFullYear()}-${p2(hoje.getMonth() + 1)}-${p2(hoje.getDate())}`;
const t = (min) => Date.now() - min * 60000;
const storage = {
  groqKey: "gsk_exemplo_7Kq2", trConsent: true, logSeen: Date.now() + 1e9,
  usage: { day: dia, dayReq: 38, daySec: 2460, month: dia.slice(0, 7), monthReq: 412, monthSec: 27300, groq: { limit: 2000, remaining: 1962, at: Date.now() } },
  wavLog: [
    { t: t(9), level: "info", area: "exportação", msg: "começou: hoje" },
    { t: t(8.6), level: "info", area: "exportação", msg: "leu 44 mensagens" },
    { t: t(8.2), level: "erro", area: "mídia", msg: "o arquivo já saiu do servidor e o celular não respondeu" },
    { t: t(8), level: "info", area: "exportação", msg: "terminou: 44 mensagens, 17 mídias" },
    { t: t(2), level: "info", area: "transcrição", msg: "clicou em Transcrever" },
    { t: t(1.9), level: "info", area: "transcrição", msg: "áudio pronto, enviado ao Groq" },
    { t: t(1.8), level: "info", area: "transcrição", msg: "texto recebido" },
  ],
};
const a = await abrir({ size: { width: 1120, height: 700 }, scale: 2, storage, sync: { trExport: true } });

// menu da extensão: as três abas
const pop = await a.ctx.newPage(); await pop.setViewportSize({ width: 440, height: 600 });
await pop.goto(`chrome-extension://${a.id}/popup/popup.html`);
for (const [aba, nome] of [["export", "menu-exportar"], ["tr", "menu-transcricao"], ["log", "menu-registro"]]) {
  await pop.click(`#tab-${aba}`); await pop.waitForTimeout(500); await pop.mouse.move(2, 2);
  await pop.screenshot({ path: join(telas, `${nome}.png`) });
}

// arquivo: exportação da conversa fictícia, com a mesma história dos outros prints
await a.page.click(".wav-header-btn"); const d = a.page.waitForEvent("download", { timeout: 60000 });
await a.page.click('#wav-modal [data-act="export"]');
const buf = readFileSync(await (await d).path()), files = {};
for (let e = buf.lastIndexOf(Buffer.from("PK\x05\x06")), o = buf.readUInt32LE(e + 16), i = buf.readUInt16LE(e + 10); i--; ) {
  const m = buf.readUInt16LE(o + 10), n = buf.readUInt32LE(o + 20), nl = buf.readUInt16LE(o + 28), h = buf.readUInt32LE(o + 42), s = h + 30 + buf.readUInt16LE(h + 26) + buf.readUInt16LE(h + 28);
  const raw = buf.subarray(s, s + n); files[buf.toString("utf8", o + 46, o + 46 + nl)] = m ? inflateRawSync(raw) : raw; o += 46 + nl + buf.readUInt16LE(o + 30) + buf.readUInt16LE(o + 32);
}
let md = files["conversa.md"].toString("utf8");
for (const [x, y] of [["Horta App (time)", "Cliente · App de Agenda"], ["**Marina**", "**Marina Duarte**"], ["**Caio**", "**Marina Duarte**"], ["**Téo**", "**Marina Duarte**"], ["Nova tela de irrigação, o que acham?", "Na tela de planos o botão não responde"],
  [/Pessoal, a tela nova.*/, "O botão de salvar some quando a tela é pequena. Se puder, deixa ele fixo embaixo, porque no celular a cliente não acha."],
  [/Gostei do gráfico.*/, "Consegui repetir o erro aqui. Acontece no computador também?"], [/Dá sim\. Se chover.*/, "Testei no celular e no computador, acontece nos dois"],
  [/Combinado então: a previsão.*/, "O horário da consulta também saiu errado no resumo. Acho que começou depois da atualização."], [/Fechado\. Vou passar.*/, "Vou exportar a conversa e passar para a IA"]]) {
  if (!(x instanceof RegExp ? x.test(md) : md.includes(x))) throw new Error("texto não encontrado: " + x);
  md = md.replace(x, y);
}
// Mensagens seguidas da mesma pessoa ficam num grupo só, como na exportação de verdade.
md = md.split(/\n\n(?=\*\*)/).reduce((l, b) => { const [quem, ...resto] = b.split("\n"), ant = l[l.length - 1]; if (ant && ant.startsWith(quem + "\n")) l[l.length - 1] = ant.trimEnd() + "\n" + resto.join("\n"); else l.push(b); return l; }, []).join("\n\n");
const url = (f) => `data:${f.endsWith("jpg") ? "image/jpeg" : "image/png"};base64,${readFileSync(join(telas, f)).toString("base64")}`;
const font = `@font-face{font-family:B;src:url(data:font/woff2;base64,${readFileSync("bricolage-grotesque-latin.woff2").toString("base64")});font-weight:200 800}`;
const logo = readFileSync(join(root, "icons/zapdump.svg"), "utf8").replace('viewBox="0 0 64 64" width="512" height="512"', 'viewBox="7 3 55 57" style="width:100%;height:100%;display:block"');
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const linha = (l) => esc(l).replace(/^(#+ .*)$/, "<b class=h>$1</b>").replace(/^(\*\*.*\*\*)$/, "<b>$1</b>").replace(/(`[^`]+`)/g, "<i>$1</i>").replace(/(_Transcrição:_)/, "<u>$1</u>").replace(/(!?\[[^\]]+\]\([^)]+\))/, "<s>$1</s>");
const arq = await a.ctx.newPage(); await arq.setViewportSize({ width: 1152, height: 600 });
await arq.setContent(`<style>*{box-sizing:border-box}body{margin:0;width:1152px;height:600px;display:flex;background:#fffdf9;color:#26332d;font:15px/1.6 Consolas,monospace}
nav{width:290px;flex:none;padding:24px;background:#f3efe7;border-right:1px solid #e2dccf;line-height:2.1}nav strong{display:block;font:600 16px "Segoe UI";margin-bottom:12px}pre{margin:0;padding:22px 28px;white-space:pre-wrap;font:inherit;overflow:hidden}
b.h{color:#15694d}i{font-style:normal;color:#8a5a14}u{text-decoration:none;color:#b3376c;font-weight:700}s{text-decoration:none;color:#2661b8}</style>
<nav><strong>contexto-ia_app-de-agenda.zip</strong>${Object.keys(files).map((n) => `<div>${esc(n)}</div>`).join("")}</nav><pre>${md.split("\n").map(linha).join("\n")}</pre>`);
await arq.screenshot({ path: join(telas, "arquivo.png") });

// [arquivo final, tela, título, apoio, recorte opcional x,y,largura em px da tela]
const CAPAS = [
  ["01-exportar", "janela.png", "Exporte a conversa em dois cliques", "Hoje, ontem, a semana ou tudo. Você escolhe o que vai junto."],
  ["02-escolher-datas", "datas.png", "Pegue só o período que importa", "Escolha o primeiro e o último dia."],
  ["03-exportando", "exportando.png", "Acompanhe cada arquivo saindo", "Mensagens, fotos, áudios, vídeos e PDFs num .zip só."],
  ["04-concluido", "concluido.jpg", "Pronto, está na pasta Downloads", "É só entregar o .zip para a sua IA.", [520, 110, 1048]],
  ["05-daqui-para-baixo", "daqui-para-baixo.png", "Exporte de uma mensagem para baixo", "Clique com o botão direito na mensagem.", [0, 165, 1160]],
  ["06-um-dia", "dia.png", "Exporte um dia só", "Passe o mouse em cima da data.", [350, 60, 1150]],
  ["07-escolher-mensagens", "selecao.jpg", "Escolha só algumas mensagens", "Marque e exporte, ou copie o texto.", [520, 225, 1048]],
  ["08-transcrever", "transcricao.png", "Leia o áudio em vez de ouvir", "A transcrição aparece embaixo do áudio.", [190, 0, 780]],
  ["09-leitor", "leitor.png", "Letra grande para ler com calma", "Tela cheia, tamanho ajustável e botão de copiar."],
  ["10-arquivo", "arquivo.png", "A IA recebe tudo organizado", "Por dia e por pessoa, com um README que explica a pasta."],
  ["11-menu", ["menu-exportar.png", "menu-transcricao.png", "menu-registro.png"], "Tudo à mão no ícone do Chrome", "Exportar, cota de transcrição e registro de erros."],
];
const capa = await a.ctx.newPage(); await capa.setViewportSize({ width: 640, height: 400 }); // escala 2 = 1280x800
for (const [nome, tela, titulo, sub, corte] of CAPAS) {
  const corpo = Array.isArray(tela)
    ? `<div class="tres">${tela.map((f) => `<img src="${url(f)}">`).join("")}</div>`
    : `<div class="tela"><img src="${url(tela)}"></div>`;
  await capa.setContent(`<style>${font}*{box-sizing:border-box}body{margin:0;width:640px;height:400px;overflow:hidden;background:#dff0e5;color:#12382b;font-family:"Segoe UI"}
  header{display:flex;align-items:center;gap:14px;padding:18px 32px 0}.l{width:46px;height:46px;flex:none}h1{margin:0;font:700 24px/1.12 B;letter-spacing:-.01em}p{margin:3px 0 0;font-size:13.5px}
  .tela,.tres img{border-radius:10px;box-shadow:0 0 0 1px rgba(13,50,37,.08),0 12px 30px rgba(13,50,37,.22)}.tela{position:absolute;left:32px;top:80px;width:576px;height:300px;overflow:hidden;background:#fff}.tela img{position:absolute;left:0;top:0;width:100%;display:block}
  .tres{position:absolute;left:32px;right:32px;top:82px;display:flex;justify-content:space-between}.tres img{width:184px;height:251px}</style>
  <header><div class="l">${logo}</div><div><h1>${titulo}</h1><p>${sub}</p></div></header>${corpo}`);
  if (corte) await capa.evaluate(async ([x, y, w]) => { const i = document.querySelector(".tela img"); await i.decode(); const k = 576 / w; Object.assign(i.style, { width: `${i.naturalWidth * k}px`, left: `${-x * k}px`, top: `${-y * k}px` }); }, corte);
  await capa.waitForTimeout(200); await capa.screenshot({ path: join(out, `${nome}.png`) });
}
await a.fechar();
process.exit(0);
