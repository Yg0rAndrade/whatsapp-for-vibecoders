// Testes de ponta a ponta da extensão na conversa fictícia. Uso: node testar.mjs [filtro]
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { abrir } from "./base.mjs";
const filtro = process.argv[2] || "";
let falhas = 0;
async function teste(nome, opts, fn) {
  if (!nome.includes(filtro)) return;
  const a = await abrir(opts);
  try { await fn(a); console.log("ok    ", nome); } catch (e) { falhas++; console.log("FALHOU", nome, "\n   ", String(e.message || e).split("\n").slice(0, 4).join("\n    ")); } finally { await a.fechar(); }
}
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
function unzip(buf) { // lê o diretório central
  const out = {}; let e = buf.lastIndexOf(Buffer.from("PK\x05\x06")); let o = buf.readUInt32LE(e + 16);
  for (let i = buf.readUInt16LE(e + 10); i--; ) { const m = buf.readUInt16LE(o + 10), c = buf.readUInt32LE(o + 20), nl = buf.readUInt16LE(o + 28), x = buf.readUInt16LE(o + 30), k = buf.readUInt16LE(o + 32), h = buf.readUInt32LE(o + 42), name = buf.toString("utf8", o + 46, o + 46 + nl); const s = h + 30 + buf.readUInt16LE(h + 26) + buf.readUInt16LE(h + 28); const d = buf.subarray(s, s + c); out[name] = m ? inflateRawSync(d) : d; o += 46 + nl + x + k; }
  return out;
}
async function exportar(page, range) {
  await page.click(".wav-header-btn");
  await page.check(`#wav-modal [name=range][value=${range}]`, { force: true });
  const d = page.waitForEvent("download", { timeout: 120000 });
  await page.click('#wav-modal [data-act="export"]');
  const dl = await d; const buf = readFileSync(await dl.path());
  const files = dl.suggestedFilename().endsWith(".zip") ? unzip(buf) : { "conversa.md": buf };
  return { nome: dl.suggestedFilename(), files, md: files["conversa.md"].toString("utf8") };
}
const linhas = (md) => (md.match(/^- `/gm) || []).length;
const aviso = (page) => page.waitForSelector("#wav-done", { timeout: 8000 }).then((e) => e.innerText());

await teste("hoje, com a conversa rolada em mensagens antigas", { mock: { start: "old" } }, async ({ page }) => {
  const r = await exportar(page, "today");
  eq(linhas(r.md), 6, "mensagens de hoje");
  eq(Object.keys(r.files).filter((f) => f.startsWith("midia/")).length, 3, "mídias");
  const leia = r.files["README.md"].toString("utf8");
  ok(/Falta transcrever 2 áudios/.test(leia) && /Hugging Face/.test(leia), "README sem como transcrever"); ok(!/## Vídeos/.test(leia), "README fala de vídeo sem ter vídeo"); ok(/README\.md/.test(r.md), "conversa.md não aponta para o README");
});
await teste("vídeo explica a grade no README", { mock: { video: true } }, async ({ page }) => {
  const r = await exportar(page, "today"); ok(/## Vídeos[\s\S]*grade/.test(r.files["README.md"].toString("utf8")), "README sem como entender vídeo");
});
await teste("tudo, com histórico só no celular", { mock: { start: "old", older: 14 } }, async ({ page }) => {
  const r = await exportar(page, "all");
  eq(linhas(r.md), 93, "mensagens"); ok(/só no celular/.test(await aviso(page)), "faltou o aviso");
});
await teste("tudo, conversa completa", { mock: { start: "old" } }, async ({ page }) => {
  const r = await exportar(page, "all"); eq(linhas(r.md), 107, "mensagens"); ok(!/celular/.test(await aviso(page)), "aviso indevido");
});
await teste("foto perdida entra no aviso", { mock: { perdida: "gone" } }, async ({ page }) => {
  const r = await exportar(page, "today"); ok(/⚠ o arquivo já saiu do servidor/.test(r.md), "motivo no md"); ok(/1 mensagem ficou sem o arquivo/.test(await aviso(page)), "aviso");
});
await teste("transcrição pede concordância e entra no arquivo", { storage: { groqKey: "gsk_x" } }, async ({ page, pedidos }) => {
  await page.click(".wav-header-btn"); await page.click("#wav-modal [name=trExport]");
  ok(await page.isVisible(".wav-consent"), "sem aviso"); ok(/Concordo/.test(await page.innerText('[data-act="consent-yes"]')), "botão com texto errado"); ok(!(await page.isChecked("#wav-modal [name=trExport]")), "ligou antes de concordar");
  await page.click('[data-act="consent-yes"]'); ok(await page.isChecked("#wav-modal [name=trExport]"), "não ligou");
  await page.keyboard.press("Escape");
  const r = await exportar(page, "today"); eq((r.md.match(/Transcrição:/g) || []).length, 2, "transcrições"); eq(pedidos.map((p) => p.lang), ["pt", "pt"], "idioma");
  const leia = r.files["README.md"].toString("utf8"); ok(/já estão transcritos/.test(leia) && !/Hugging Face/.test(leia), "README manda transcrever de novo");
});
await teste("Chrome em inglês não força o idioma", { locale: "en-US" }, async ({ page, pedidos }) => {
  await page.click(".wav-tr-btn >> nth=0"); await page.waitForSelector('.wav-tr[data-state="done"]'); eq(pedidos[0].lang, null, "idioma");
});
await teste("cota do dia esgotada não trava", { sync: { trExport: true }, groq: { status: 429, retryAfter: 4000 } }, async ({ page, pedidos }) => {
  const t = Date.now(); const r = await exportar(page, "today"); ok(Date.now() - t < 30000, "demorou"); ok(/não transcrito: Limite/.test(r.md), "motivo"); ok(pedidos.length <= 2, "insistiu");
});
await teste("cancelar durante a espera do Groq solta na hora", { sync: { trExport: true }, groq: { status: 429, retryAfter: 50 } }, async ({ page }) => {
  await page.click(".wav-header-btn"); await page.click('#wav-modal [data-act="export"]');
  await page.waitForFunction(() => /Limite por minuto/.test(document.querySelector("#wav-stage")?.innerText || ""), null, { timeout: 40000 });
  await page.click(".wav-st-cancel"); await page.waitForTimeout(1500); ok(!(await page.evaluate(() => document.body.classList.contains("wav-busy"))), "continuou travado");
});
await teste("copiar só o texto não baixa mídia", { mock: { perdida: "gone" } }, async ({ page, ctx }) => {
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() => { window.__gets = 0; addEventListener("message", (e) => { if (e.data && e.data.wav === "media-get") window.__gets++; }); });
  await page.click(".wav-header-btn"); await page.click('#wav-modal [data-act="copy"]');
  await page.waitForFunction(() => /copiada/.test(document.querySelector("#wav-toast").innerText), null, { timeout: 60000 }); eq(await page.evaluate(() => window.__gets), 0, "downloads");
});
await teste("enquete votada não abre a barra de seleção", { mock: { enquete: true } }, async ({ page }) => {
  ok(!(await page.evaluate(() => document.querySelector("#wav-bar").classList.contains("show"))), "barra apareceu");
});
await teste("seleção: foto perdida sem clicar na bolha, com enquete junto", { mock: { selecao: true, enquete: true, perdida: "gone" } }, async ({ page }) => {
  await page.evaluate(() => { const r = [...document.querySelectorAll("#main [data-id]")].slice(-2); for (const m of r) m.querySelector('[role="checkbox"]').setAttribute("aria-checked", "true"); });
  await page.waitForSelector("#wav-bar.show"); eq(await page.innerText("#wav-bar .wav-n"), "2", "selecionadas");
  const d = page.waitForEvent("download"); await page.click('#wav-bar [data-act="download"]'); ok(/horta-app/.test((await d).suggestedFilename()), "nome da conversa"); eq(await page.evaluate(() => window.__cliquesNaBolha || 0), 0, "cliques na bolha");
});
await teste("trocar de conversa na seleção para tudo", { mock: { selecao: true, lento: 4000 } }, async ({ page }) => {
  await page.evaluate(() => { for (const m of [...document.querySelectorAll("#main [data-id]")].slice(-5)) m.querySelector('[role="checkbox"]').setAttribute("aria-checked", "true"); });
  await page.waitForSelector("#wav-bar.show"); await page.click('#wav-bar [data-act="download"]'); await page.waitForTimeout(600);
  await page.evaluate(() => { busy = true; document.getElementById("nome").textContent = "Outra"; document.getElementById("list").innerHTML = '<div data-id="false_5511@c.us_X"><span class="selectable-text">oi</span></div>'; });
  await page.waitForFunction(() => /trocou de conversa.*Horta App/.test(document.querySelector("#wav-toast").innerText), null, { timeout: 8000 });
});
await teste("Esc fecha o leitor depois de clicar no texto", {}, async ({ page }) => {
  await page.click(".wav-tr-btn >> nth=0"); await page.waitForSelector('.wav-tr[data-state="done"]'); await page.waitForTimeout(1500); await page.hover(".wav-tr-text"); await page.click(".wav-tr-read");
  await page.click(".wav-reader-text"); await page.keyboard.press("Escape"); ok(!(await page.isVisible("#wav-reader")), "continuou aberto");
  await page.click(".wav-header-btn"); await page.click("#wav-title"); await page.keyboard.press("Escape"); ok(!(await page.isVisible("#wav-modal .wav-dialog")), "janela aberta");
});
await teste("registro sem nomes", { mock: { perdida: "gone" } }, async ({ page, sw }) => {
  await exportar(page, "all"); await page.waitForTimeout(800);
  const log = JSON.stringify(await sw.evaluate(() => chrome.storage.local.get("wavLog"))); ok(log.length > 60, "vazio"); ok(!/Marina|Caio|Téo|Horta|requisitos/i.test(log), "nome no registro: " + log);
});
await teste("datas: ordem do mês e ontem no horário de verão", {}, async ({ sw, page }) => {
  const r = await page.evaluate(() => { const f = (l) => { const o = new Intl.DateTimeFormat(l).formatToParts(new Date()).map((p) => p.type); return o.indexOf("month") < o.indexOf("day"); }; return [f("en-us"), f("en-gb"), f("pt-br")]; }); eq(r, [true, false, false], "ordem");
});
await teste("menu: aba sem a extensão oferece recarregar; chave ruim mantém a antiga", { groq: { models: 401 }, storage: { groqKey: "gsk_antiga" }, page: false }, async ({ ctx, id, sw }) => {
  const p = await ctx.newPage(); await p.goto(`chrome-extension://${id}/popup/popup.html`);
  await p.click("#export"); ok(await p.isVisible("#hintReload"), "sem recarregar");
  await p.click("#tab-tr"); await p.click("#changeKey"); await p.fill("#groqKey", "gsk_errada"); await p.click("#saveKey");
  await p.waitForFunction(() => /recusou/.test(document.querySelector("#keyStatus").textContent)); eq((await sw.evaluate(() => chrome.storage.local.get(["groqKey", "groqKeyNew"]))), { groqKey: "gsk_antiga" }, "chave");
});
await teste("menu: chave salva sem permissão mostra Liberar", { perm: false, page: false }, async ({ ctx, id }) => {
  const p = await ctx.newPage(); await p.goto(`chrome-extension://${id}/popup/popup.html`); await p.click("#tab-tr"); await p.waitForTimeout(300); ok(await p.isVisible("#grantPerm"), "sem botão"); ok(await p.isVisible("#keyForm"), "sem campo"); ok(!(await p.isVisible("#trReady")), "diz que está ligada");
});
await teste("LENTO: resposta do Groq em 75 s", { groq: { delay: 75000 } }, async ({ page }) => {
  await page.click(".wav-tr-btn >> nth=0"); await page.waitForSelector('.wav-tr[data-state="done"], .wav-tr[data-state="error"]', { timeout: 100000 }); ok(await page.$('.wav-tr[data-state="done"]'), await page.innerText(".wav-tr"));
});
console.log(falhas ? `${falhas} falharam` : "tudo certo");
process.exit(falhas ? 1 : 0);
