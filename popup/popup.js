// Menu da extensão (ícone na barra do Chrome).
const $ = (id) => document.getElementById(id);

$("ver").textContent = `v${chrome.runtime.getManifest().version}`;

document.querySelectorAll("[data-icon]").forEach((n) => {
  n.innerHTML = window.WAV.icon(n.dataset.icon, n.closest(".meter, .month") ? 26 : 34);
});

// Preferências: as mesmas da janela "Exportar" dentro do WhatsApp (src/ui.js).
// trExport manda cada áudio para o Groq antes de montar o arquivo, e o texto já vai
// junto. Começa desligado e só funciona com a chave salva.
const PREFS = { audio: true, video: true, docs: true, trExport: false };
let wantTr = false;
let trConsent = false; // concordou em mandar os áudios ao Groq na exportação (igual ao src/ui.js)
chrome.storage.sync.get(PREFS, (v) => {
  for (const k of ["audio", "video", "docs"]) $(k).checked = v[k];
  wantTr = v.trExport;
  render();
});
for (const k of ["audio", "video", "docs"]) {
  $(k).addEventListener("change", () => chrome.storage.sync.set({ [k]: $(k).checked }));
}

// Abre a janela de exportação na aba do WhatsApp que está aberta agora.
$("export").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let r = null;
  try {
    r = await chrome.tabs.sendMessage(tab.id, { wav: "open-export" });
  } catch (e) {} // a aba não é o WhatsApp Web, ou foi aberta antes da extensão
  if (r && r.ok) return window.close();
  $("hint").hidden = !r;
  $("hintReload").hidden = !!r;
});
$("reload").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.tabs.reload(tab.id);
  window.close();
});

const saveTr = (on) => {
  wantTr = on;
  chrome.storage.sync.set({ trExport: on });
};
$("trExport").addEventListener("change", () => {
  const on = $("trExport").checked;
  const ask = on && !trConsent;
  $("trConsent").hidden = !ask;
  if (!ask) return saveTr(on);
  $("trExport").checked = false; // só liga depois do "Concordo"
  $("consentYes").focus();
});
$("consentNo").addEventListener("click", () => { $("trConsent").hidden = true; $("trExport").focus(); });
$("consentYes").addEventListener("click", async () => {
  trConsent = true;
  $("trConsent").hidden = true;
  await chrome.storage.local.set({ trConsent: true });
  saveTr(true);
  render();
  $("trExport").focus();
});
document.querySelectorAll("[data-url]").forEach((b) => b.addEventListener("click", () => chrome.tabs.create({ url: b.dataset.url })));

// Idioma dos áudios: sem escolha, o mesmo padrão de src/transcribe.js.
chrome.storage.sync.get({ trLang: "" }, (v) => {
  $("trLang").value = v.trLang || (/^pt\b/i.test(navigator.language || "") ? "pt" : "auto");
});
$("trLang").addEventListener("change", () => chrome.storage.sync.set({ trLang: $("trLang").value }));

$("goTr").addEventListener("click", () => selectTab("tr", true));

$("open").addEventListener("click", () => {
  chrome.tabs.create({ url: "https://web.whatsapp.com/" });
  window.close();
});

// ---------- transcrição: chave do Groq e cota ----------
// A chave fica só neste navegador (storage.local), nunca sincroniza.
const GROQ_ORIGIN = "https://api.groq.com/*";
// Limites grátis do Groq para o Whisper (docs de rate limits).
const LIMIT = { dayReq: 2000, daySec: 8 * 3600 };

const num = new Intl.NumberFormat("pt-BR");
const pct = (used, max) => (max ? Math.min(100, (used / max) * 100) : 0);
const pctText = (p) => (p > 0 && p < 1 ? "<1%" : `${Math.round(p)}%`);
function dur(sec) {
  sec = Math.round(sec || 0);
  if (sec < 60) return `${sec} s`;
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}
const pad = (n) => String(n).padStart(2, "0");
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

let state = { key: "", usage: {}, perm: false };
let editing = false;

const status = (msg, ok) => {
  $("keyStatus").textContent = msg || "";
  $("keyStatus").dataset.ok = ok == null ? "" : String(ok);
};

function setBar(id, p) {
  const bar = $(id);
  bar.querySelector("i").style.transform = `scaleX(${p / 100})`;
  bar.setAttribute("aria-valuenow", String(Math.round(p)));
  bar.dataset.level = p >= 100 ? "full" : p >= 80 ? "warn" : "";
}

function render() {
  // Pronto = chave salva E permissão do Chrome para falar com o Groq.
  const hasKey = !!state.key && state.perm;
  $("permBox").hidden = !(state.key && !state.perm);
  $("trExport").disabled = !hasKey;
  $("trExport").checked = hasKey && wantTr && trConsent;
  $("trNeedKey").hidden = hasKey;
  $("trBadge").hidden = !hasKey;
  $("trSetup").hidden = hasKey && !editing;
  $("trReady").hidden = !hasKey || editing;
  $("cancelEdit").hidden = !(hasKey && editing);
  if (!hasKey) return;
  $("keyTail").textContent = `…${state.key.slice(-4)}`;

  const today = dayKey(new Date());
  const u = state.usage || {};
  const isToday = u.day === today;
  const dayReq = isToday ? u.dayReq || 0 : 0;
  const daySec = isToday ? u.daySec || 0 : 0;
  const thisMonth = u.month === today.slice(0, 7);

  // Áudios: o Groq informa quanto resta na conta inteira (inclusive outros
  // computadores). Vale se a informação é de hoje; senão, a conta local.
  const g = u.groq;
  const fromGroq = g && dayKey(new Date(g.at)) === today;
  const reqMax = fromGroq ? g.limit : LIMIT.dayReq;
  const reqUsed = fromGroq ? Math.max(dayReq, g.limit - g.remaining) : dayReq;

  const pReq = pct(reqUsed, reqMax);
  const pSec = pct(daySec, LIMIT.daySec);
  $("reqText").textContent = `${num.format(reqUsed)} de ${num.format(reqMax)} (${pctText(pReq)})`;
  $("secText").textContent = `${dur(daySec)} de ${dur(LIMIT.daySec)} (${pctText(pSec)})`;
  setBar("reqBar", pReq);
  setBar("secBar", pSec);
  const mReq = thisMonth ? u.monthReq || 0 : 0;
  const mSec = thisMonth ? u.monthSec || 0 : 0;
  $("monthText").textContent = `${num.format(mReq)} áudio${mReq === 1 ? "" : "s"} · ${dur(mSec)}`;
  // O limite de áudios é o que o Groq informa para esta conta (varia de conta para conta).
  const strong = (t) => Object.assign(document.createElement("b"), { textContent: t });
  $("limitNote").replaceChildren("Seu limite grátis no Groq: ", strong(`${num.format(reqMax)} áudios`), " ou ", strong("8 horas"), " de áudio por dia. Não tem limite por mês.");
  // Detalhes na dica do mouse, para o menu não virar um parágrafo.
  const src = fromGroq ? "Áudios de hoje: conta inteira, segundo o Groq." : "Áudios de hoje: contados neste navegador.";
  $("limitNote").title = `${src} Tempo e mês: contados neste navegador. Limite do Groq: 20 áudios por minuto; áudio com menos de 10 s conta como 10 s.`;
}

const hasPerm = () => chrome.permissions.contains({ origins: [GROQ_ORIGIN] }).catch(() => false);
chrome.storage.local.get({ groqKey: "", usage: {}, trConsent: false }, async (v) => {
  trConsent = v.trConsent;
  state = { key: v.groqKey, usage: v.usage, perm: await hasPerm() };
  render();
});
for (const ev of [chrome.permissions.onAdded, chrome.permissions.onRemoved])
  ev.addListener(async () => { state.perm = await hasPerm(); render(); });
$("grantPerm").addEventListener("click", async () => {
  let ok = false;
  try { ok = await chrome.permissions.request({ origins: [GROQ_ORIGIN] }); } catch (err) {}
  state.perm = ok;
  render();
  status(ok ? "Pronto. Clique em Transcrever embaixo de um áudio." : "Sem essa permissão a transcrição não funciona.", ok);
});
// Atualiza ao vivo se uma transcrição terminar com o menu aberto.
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== "local") return;
  if (ch.groqKey) state.key = ch.groqKey.newValue || "";
  if (ch.usage) state.usage = ch.usage.newValue || {};
  render();
});

async function checkKey(key) {
  try {
    const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${key}` } });
    if (r.ok) return "ok";
    return r.status === 401 ? "bad" : "unknown";
  } catch (e) {
    return "offline";
  }
}

$("keyForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const key = $("groqKey").value.trim();
  if (!key) return status("Cole a chave do Groq no campo antes de salvar.", false);
  const before = state.key; // a chave que já funcionava só sai depois que a nova passar
  // O pedido de permissão precisa sair no mesmo instante do clique (nada de await
  // antes dele). A chave nova fica à espera em groqKeyNew: o menu pode fechar quando o
  // Chrome mostra o pedido, e aí quem a ativa é o service worker (permissions.onAdded).
  const parked = chrome.storage.local.set({ groqKeyNew: key });
  let granted = false;
  try { granted = await chrome.permissions.request({ origins: [GROQ_ORIGIN] }); } catch (err) {}
  await parked;
  state.perm = granted;
  if (!granted) {
    await chrome.storage.local.remove("groqKeyNew");
    render();
    return status("A transcrição precisa da permissão para falar com o Groq. Clique em Salvar chave e aceite o pedido do Chrome.", false);
  }
  $("saveKey").disabled = true;
  $("saveKey").textContent = "Testando…";
  const res = await checkKey(key);
  $("saveKey").disabled = false;
  $("saveKey").textContent = "Salvar chave";
  await chrome.storage.local.remove("groqKeyNew");
  if (res === "bad") {
    if (before) await chrome.storage.local.set({ groqKey: before });
    else await chrome.storage.local.remove("groqKey");
    return status(`O Groq recusou essa chave. Copie a chave inteira de novo no site do Groq.${before ? " A chave anterior continua valendo." : ""}`, false);
  }
  await chrome.storage.local.set({ groqKey: key });
  state.key = key;
  editing = false;
  $("groqKey").value = "";
  render();
  status(res === "ok" ? "Chave funcionando. Clique em Transcrever embaixo de um áudio." : "Chave salva. O teste ficou para depois (sem conexão com o Groq agora).", res === "ok");
});

$("cancelEdit").addEventListener("click", () => {
  editing = false;
  $("groqKey").value = "";
  status("");
  render();
});

$("getKey").addEventListener("click", () => chrome.tabs.create({ url: "https://console.groq.com/keys" }));

$("changeKey").addEventListener("click", () => {
  editing = true;
  status("");
  render();
  $("groqKey").focus();
});

// Remover pede confirmação (segundo clique em até 4 s).
let removeTimer = null;
$("removeKey").addEventListener("click", async () => {
  const btn = $("removeKey");
  if (!removeTimer) {
    btn.textContent = "Confirmar remoção";
    removeTimer = setTimeout(() => { btn.textContent = "Remover"; removeTimer = null; }, 4000);
    return;
  }
  clearTimeout(removeTimer);
  removeTimer = null;
  btn.textContent = "Remover";
  await chrome.storage.local.remove("groqKey");
  try { await chrome.permissions.remove({ origins: [GROQ_ORIGIN] }); } catch (err) {}
  editing = false;
  status("Chave removida. Para voltar a transcrever, cole uma chave de novo.", null);
});

// ---------- abas ----------
const TABS = [...document.querySelectorAll('[role="tab"]')];
function selectTab(name, focus) {
  for (const t of TABS) {
    const on = t.dataset.page === name;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    $(`page-${t.dataset.page}`).hidden = !on;
    if (on && focus) t.focus();
  }
  chrome.storage.local.set({ popupTab: name });
  if (name === "log") markLogSeen();
}
TABS.forEach((t, i) => {
  t.addEventListener("click", () => selectTab(t.dataset.page));
  t.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    selectTab(TABS[(i + d + TABS.length) % TABS.length].dataset.page, true);
  });
});

// ---------- registro ----------
// Escrito pelos scripts no WhatsApp (src/log.js) e pelo service worker.
let log = [];
let logSeen = 0;
const time = (t) => new Date(t).toLocaleTimeString("pt-BR");
const dateTime = (t) => new Date(t).toLocaleString("pt-BR");

function renderLog() {
  const only = $("onlyErr").checked;
  const rows = log.filter((r) => !only || r.level === "erro").slice().reverse();
  const list = $("logList");
  list.textContent = "";
  for (const r of rows) {
    const li = document.createElement("li");
    li.dataset.level = r.level;
    const tm = document.createElement("time");
    tm.dateTime = new Date(r.t).toISOString();
    tm.title = dateTime(r.t);
    tm.textContent = time(r.t);
    const area = document.createElement("span");
    area.className = "area";
    area.textContent = ` ${r.area} `;
    const msg = document.createElement("span");
    msg.className = "msg";
    msg.textContent = r.msg;
    li.append(tm, area, msg);
    if (r.data) {
      const d = document.createElement("span");
      d.className = "data";
      d.textContent = r.data;
      li.append(d);
    }
    list.append(li);
  }
  const errs = log.filter((r) => r.level === "erro").length;
  $("logCount").textContent = log.length ? `${log.length} linha${log.length === 1 ? "" : "s"} · ${errs} erro${errs === 1 ? "" : "s"}` : "";
  $("logEmpty").hidden = rows.length > 0;
  if (!rows.length && log.length) $("logEmpty").textContent = "Nenhum erro registrado.";
  $("copyLog").disabled = !log.length;
  const unseen = log.some((r) => r.level === "erro" && r.t > logSeen);
  $("logDot").hidden = !unseen;
  $("logDotLabel").textContent = unseen ? " (erro novo)" : "";
}

function markLogSeen() {
  logSeen = Date.now();
  chrome.storage.local.set({ logSeen });
  renderLog();
}

function logText() {
  const m = chrome.runtime.getManifest();
  const head = [
    `Zap Dump v${m.version} — registro copiado em ${dateTime(Date.now())}`,
    `Navegador: ${navigator.userAgent}`,
    "",
  ];
  const rows = log.map((r) => `${dateTime(r.t)} [${r.level}] ${r.area}: ${r.msg}${r.data ? ` — ${r.data}` : ""}`);
  return head.concat(rows).join("\n");
}

$("onlyErr").addEventListener("change", renderLog);
$("copyLog").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(logText());
    $("logStatus").textContent = "Registro copiado. Cole na mensagem de quem vai ajudar.";
    $("logStatus").dataset.ok = "true";
  } catch (e) {
    $("logStatus").textContent = "Não deu para copiar. Tente de novo.";
    $("logStatus").dataset.ok = "false";
  }
});
$("clearLog").addEventListener("click", async () => {
  await chrome.storage.local.set({ wavLog: [] });
  $("logStatus").textContent = "";
});

chrome.storage.local.get({ wavLog: [], logSeen: 0, popupTab: "export" }, (v) => {
  log = v.wavLog || [];
  logSeen = v.logSeen || 0;
  selectTab(v.popupTab || "export"); // erro novo: só o ponto vermelho na aba
  renderLog();
});
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== "local" || !ch.wavLog) return;
  log = ch.wavLog.newValue || [];
  if (!$("page-log").hidden) logSeen = Date.now();
  renderLog();
});
