// Service worker da extensão: faz a chamada ao Groq (transcrição de áudio).
// Fica aqui, e não no script da página, porque só a extensão tem permissão de
// falar com api.groq.com (o WhatsApp bloquearia a chamada).
const GROQ = "https://api.groq.com/openai/v1";
const MODEL = "whisper-large-v3-turbo";
// "Refazer" usa o modelo completo: mais lento, erra menos. Repetir o turbo no mesmo
// arquivo daria o mesmo texto.
const MODEL_BEST = "whisper-large-v3";

const extFor = (type) => {
  const t = type || "";
  if (/ogg|opus/.test(t)) return "ogg";
  if (/mp4|m4a|aac/.test(t)) return "m4a";
  if (/webm/.test(t)) return "webm";
  if (/mpeg|mp3/.test(t)) return "mp3";
  if (/wav/.test(t)) return "wav";
  return "ogg"; // mensagens de voz do WhatsApp são ogg/opus
};

// Registro (aba Registro do menu): mesmo formato de src/log.js.
let logLock = Promise.resolve();
function log(level, msg, data) {
  const row = { t: Date.now(), level, area: "Groq", msg };
  if (data != null) row.data = typeof data === "string" ? data : JSON.stringify(data).slice(0, 600);
  logLock = logLock.then(async () => {
    const { wavLog = [] } = await chrome.storage.local.get("wavLog");
    await chrome.storage.local.set({ wavLog: wavLog.concat(row).slice(-300) });
  }).catch(() => {});
}

async function transcribe({ b64, type, lang, best }) {
  const { groqKey } = await chrome.storage.local.get({ groqKey: "" });
  if (!groqKey) return { error: "no-key" };
  const ok = await chrome.permissions.contains({ origins: ["https://api.groq.com/*"] });
  if (!ok) return { error: "no-perm" }; // a permissão é pedida ao salvar a chave no menu
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const fd = new FormData();
  fd.append("file", new Blob([bin], { type: (type || "audio/ogg").split(";")[0] }), `audio.${extFor(type)}`);
  fd.append("model", best ? MODEL_BEST : MODEL);
  if (lang) fd.append("language", lang);
  fd.append("response_format", "verbose_json"); // traz a duração, para a cota
  fd.append("temperature", "0");
  // Áudio grande em internet lenta passa de 30 s, e o Chrome encerra um service worker
  // parado. Uma chamada à API da extensão de tempos em tempos conta como atividade.
  const alive = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 15000);
  try {
    return await send(fd, groqKey, best);
  } finally {
    clearInterval(alive);
  }
}

async function send(fd, groqKey, best) {
  let r;
  try {
    r = await fetch(`${GROQ}/audio/transcriptions`, { method: "POST", headers: { Authorization: `Bearer ${groqKey}` }, body: fd });
  } catch (e) {
    log("erro", "sem conexão com o Groq", String((e && e.message) || e));
    return { error: "network" };
  }
  if (!best) saveRateHeaders(r.headers); // a cota do menu é a do modelo padrão
  if (!r.ok) {
    let detail = "";
    try { detail = ((await r.json()).error || {}).message || ""; } catch (e) {}
    log("erro", `o Groq respondeu ${r.status}`, detail);
    const retryAfter = Number(r.headers.get("retry-after")) || 0; // segundos (429)
    return { error: "http", status: r.status, detail, retryAfter };
  }
  const j = await r.json();
  await addUsage(j.duration);
  return { text: (j.text || "").trim() };
}

// ---------- cota: o que esta extensão já usou do Groq ----------
// O Groq não tem endpoint de uso. Então: 1) a extensão soma os áudios e o tempo
// cobrado (mínimo de 10 s por áudio, regra do Groq), por dia e por mês;
// 2) guarda o que o Groq informa nos cabeçalhos de cada resposta (pedidos que
// restam hoje), que vale para a conta inteira, inclusive outros computadores.
const pad = (n) => String(n).padStart(2, "0");
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

let usageLock = Promise.resolve();
const withUsage = (fn) =>
  (usageLock = usageLock.then(async () => {
    const { usage = {} } = await chrome.storage.local.get("usage");
    const now = new Date();
    const day = dayKey(now);
    const month = day.slice(0, 7);
    if (usage.day !== day) Object.assign(usage, { day, dayReq: 0, daySec: 0 });
    if (usage.month !== month) Object.assign(usage, { month, monthReq: 0, monthSec: 0 });
    fn(usage);
    await chrome.storage.local.set({ usage });
  }).catch(() => {}));

function addUsage(duration) {
  const billed = Math.max(10, Math.ceil(Number(duration) || 0));
  return withUsage((u) => {
    u.dayReq++;
    u.daySec += billed;
    u.monthReq++;
    u.monthSec += billed;
  });
}

function saveRateHeaders(h) {
  const limit = Number(h.get("x-ratelimit-limit-requests"));
  const remaining = Number(h.get("x-ratelimit-remaining-requests"));
  if (!limit || Number.isNaN(remaining)) return;
  withUsage((u) => { u.groq = { limit, remaining, at: Date.now() }; });
}

// O menu fecha quando o Chrome pergunta da permissão. Se a pessoa aceitou, a chave que
// estava esperando (popup.js) passa a valer aqui.
chrome.permissions.onAdded.addListener(async (p) => {
  if (!(p.origins || []).some((o) => o.includes("api.groq.com"))) return;
  const { groqKey, groqKeyNew } = await chrome.storage.local.get({ groqKey: "", groqKeyNew: "" });
  if (groqKeyNew && !groqKey) await chrome.storage.local.set({ groqKey: groqKeyNew });
  await chrome.storage.local.remove("groqKeyNew");
});

// Até a 1.1 o registro podia guardar nomes de contatos e de arquivos: apaga o antigo.
chrome.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
  if (reason === "update" && /^(0|1\.[01])(\.|$)/.test(previousVersion || "")) chrome.storage.local.remove("wavLog");
});

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (!msg || msg.wav !== "transcribe") return;
  transcribe(msg).then(reply, (e) => {
    log("erro", "falha ao transcrever", String((e && e.message) || e));
    reply({ error: "other", detail: String((e && e.message) || e) });
  });
  return true; // resposta assíncrona
});
