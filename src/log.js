// Registro do que aconteceu (passos e erros), para a pessoa copiar no menu da
// extensão (aba Registro) e mandar para quem for consertar. Fica só neste
// navegador (chrome.storage.local, chave "wavLog"), com as últimas 300 linhas.
// Nunca guarda texto de mensagem, transcrição, nome de contato nem de arquivo: só
// etapas e motivos. Quem chama W.log limpa os rótulos antes (safeLabel em extract.js).
(() => {
  const W = (window.WAV = window.WAV || {});
  const MAX = 300;
  let pending = [];
  let timer = null;

  function flush() {
    timer = null;
    const batch = pending;
    pending = [];
    try {
      chrome.storage.local.get({ wavLog: [] }, (v) => {
        const all = (v.wavLog || []).concat(batch).slice(-MAX);
        chrome.storage.local.set({ wavLog: all });
      });
    } catch (e) {}
  }

  // level: "info" | "erro"
  W.log = function log(level, area, msg, data) {
    const row = { t: Date.now(), level, area, msg };
    if (data != null) {
      try { row.data = typeof data === "string" ? data : JSON.stringify(data).slice(0, 600); } catch (e) {}
    }
    pending.push(row);
    if (!timer) timer = setTimeout(flush, 400);
  };

  // Diagnóstico do script da página (page-hook.js), que não fala com o chrome.storage.
  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.wav !== "diag") return;
    W.log(e.data.level || "info", "página", String(e.data.msg || ""), e.data.data);
  });

  window.addEventListener("error", (e) => {
    const f = String(e.filename || "");
    if (!f.startsWith("chrome-extension://")) return; // só erros da extensão
    W.log("erro", "script", String(e.message || "erro"), `${f.split("/").slice(-2).join("/")}:${e.lineno}`);
  });
})();
