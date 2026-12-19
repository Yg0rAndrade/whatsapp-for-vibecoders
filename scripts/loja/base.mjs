// Abre a extensão numa conversa fictícia (conversa-falsa.html), com o Groq simulado.
// Precisa do Playwright: PLAYWRIGHT=<pasta do pacote> e CHROMIUM=<chrome.exe>.
import { createRequire } from "node:module";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";

const here = dirname(fileURLToPath(import.meta.url));
export const root = resolve(here, "../..");
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
const FALAS = ["Pessoal, a tela nova ficou ótima. Só acho que o botão de regar agora podia ficar maior, porque no sol quase não dá para enxergar.", "Combinado então: a previsão de chuva aparece em cima do gráfico, e se passar de cinco milímetros a rega do dia é pulada. O Téo faz a parte do clima e eu ajusto o desenho da tela até sexta."];

export async function abrir({ mock = {}, groq = {}, size = { width: 1280, height: 800 }, scale = 1, storage = { groqKey: "gsk_exemplo", trConsent: true }, sync = {}, perm = true, locale = "pt-BR", dark = false, page: open = true } = {}) {
  const pedidos = [];
  let n = 0;
  const server = http.createServer((req, res) => {
    const parts = [];
    req.on("data", (d) => parts.push(d));
    req.on("end", () => {
      const body = Buffer.concat(parts).toString("latin1");
      pedidos.push({ url: req.url, lang: (body.match(/name="language"\r\n\r\n(\w+)/) || [])[1] || null });
      const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "*" };
      if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
      setTimeout(() => {
        if (req.url.endsWith("/models")) return res.writeHead(groq.models || 200, cors).end("{}");
        if (groq.status) return res.writeHead(groq.status, { ...cors, "retry-after": String(groq.retryAfter || 0) }).end('{"error":{"message":"limite"}}');
        res.writeHead(200, { ...cors, "content-type": "application/json", "x-ratelimit-limit-requests": "2000", "x-ratelimit-remaining-requests": "1962" }).end(JSON.stringify({ text: FALAS[n++ % FALAS.length], duration: 30 }));
      }, groq.delay || 300);
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const local = `http://127.0.0.1:${server.address().port}`;
  // Cópia de teste: Groq -> servidor local. Só a permissão e o endereço mudam.
  const ext = mkdtempSync(join(tmpdir(), "zt-ext-"));
  for (const d of ["src", "popup", "icons"]) cpSync(join(root, d), join(ext, d), { recursive: true });
  const man = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
  if (perm) { delete man.optional_host_permissions; man.host_permissions = ["http://127.0.0.1/*"]; } else man.optional_host_permissions = ["http://127.0.0.1/*"];
  writeFileSync(join(ext, "manifest.json"), JSON.stringify(man));
  for (const f of ["src/background.js", "popup/popup.js"]) {
    const s = readFileSync(join(ext, f), "utf8").replaceAll("https://api.groq.com/*", "http://127.0.0.1/*").replaceAll("https://api.groq.com", local).replace('"api.groq.com"', '"127.0.0.1"');
    writeFileSync(join(ext, f), s);
  }
  const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "zt-perfil-")), {
    executablePath: process.env.CHROMIUM, headless: false, viewport: size, deviceScaleFactor: scale, locale, colorScheme: dark ? "dark" : "light", acceptDownloads: true,
    args: ["--headless=new", `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, `--lang=${locale}`],
  });
  const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const id = new URL(sw.url()).host;
  await sw.evaluate(async ([l, s]) => { await chrome.storage.local.set(l); await chrome.storage.sync.set(s); }, [storage, sync]);
  const html = readFileSync(join(here, "conversa-falsa.html"), "utf8");
  await ctx.route("https://web.whatsapp.com/**", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: html.replace("<body>", `<body><script>window.MOCK=${JSON.stringify({ ...mock, dark })}</script>`) }));
  let page = null;
  if (open) {
    page = await ctx.newPage();
    await page.goto("https://web.whatsapp.com/");
    await page.waitForSelector(".wav-header-btn");
    await page.waitForTimeout(500);
  }
  return { ctx, sw, page, id, pedidos, fechar: async () => { await ctx.close(); server.close(); } };
}
