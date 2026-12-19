// Botão "Transcrever" embaixo de cada áudio. Pega o arquivo do áudio do mesmo
// jeito da exportação (sem tocar) e manda para o Groq
// (Whisper) com a chave que a pessoa colou no menu da extensão.
// A transcrição fica guardada no navegador (por mensagem) e entra no .md exportado.
(() => {
  const W = window.WAV;
  const memo = (W.transcripts = W.transcripts || new Map()); // data-id -> texto
  const asked = new Set(); // ids já procurados no armazenamento
  // Bolhas já vistas que não são áudio -> quando. Revê depois de 3 s, porque uma
  // bolha de áudio meio desenhada pode ainda não ter o botão de play.
  const checked = new WeakMap();
  let hasKey = false;
  // Idioma dos áudios (aba Transcrição do menu). Sem escolha: português se o Chrome está
  // em português; senão, o Whisper descobre sozinho. Mandar o idioma do Chrome errado faz
  // o Whisper traduzir ou embaralhar o texto.
  const DEFAULT_LANG = /^pt\b/i.test(navigator.language || "") ? "pt" : "auto";
  let trLang = "";
  const audioLang = () => { const l = trLang || DEFAULT_LANG; return l === "auto" ? "" : l; };
  try {
    chrome.storage.sync.get({ trLang: "" }, (v) => { trLang = v.trLang; });
    chrome.storage.onChanged.addListener((ch, area) => { if (area === "sync" && ch.trLang) trLang = ch.trLang.newValue || ""; });
  } catch (e) {}

  try {
    chrome.storage.local.get({ groqKey: "" }, (v) => { hasKey = !!v.groqKey; schedule(); });
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === "local" && ch.groqKey) hasKey = !!ch.groqKey.newValue;
    });
  } catch (e) {}

  const ICON_TR =
    '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z"/></svg>';

  const ICON_FULL =
    '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M4 4h6v2H6v4H4V4Zm10 0h6v6h-2V6h-4V4ZM4 14h2v4h4v2H4v-6Zm14 0h2v6h-6v-2h4v-4Z"/></svg>';
  const ICON_UP =
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M7.41 15.41 12 10.83l4.59 4.58L18 14l-6-6-6 6 1.41 1.41Z"/></svg>';
  const ICON_DOWN =
    '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41Z"/></svg>';
  const ICON_REDO =
    '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="currentColor" d="M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35Z"/></svg>';
  const ICON_DEL =
    '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="currentColor" d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12ZM8 9h8v10H8V9Zm7.5-5-1-1h-5l-1 1H5v2h14V4h-3.5Z"/></svg>';
  // Transcrições recolhidas pela pessoa (fica guardado por áudio).
  const folded = new Set();
  try {
    chrome.storage.local.get({ trFolded: [] }, (v) => {
      (v.trFolded || []).forEach((id) => folded.add(id));
      document.querySelectorAll('.wav-tr[data-state="done"]').forEach((b) => applyFold(b));
    });
  } catch (e) {}
  function setFold(box, on) {
    const id = box.dataset.wavId;
    if (on) folded.add(id);
    else folded.delete(id);
    try { chrome.storage.local.set({ trFolded: [...folded].slice(-2000) }); } catch (e) {}
    applyFold(box);
  }
  function applyFold(box) {
    if (box.dataset.state !== "done") return;
    const on = folded.has(box.dataset.wavId);
    box.querySelector(".wav-tr-text").hidden = on;
    box.querySelector(".wav-tr-open").hidden = !on;
  }

  const ICON_X =
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41Z"/></svg>';

  // ---------- leitor em tela cheia ----------
  // Para quem tem dificuldade de leitura: letra grande, ajustável (A− / A+,
  // fica salvo), copiar, Esc fecha. Flutua no <body>, por cima do WhatsApp.
  const SIZES = [16, 18, 20, 22, 26, 30, 36, 42];
  let sizeIx = 3;
  try {
    chrome.storage.sync.get({ readerSize: 3 }, (v) => {
      sizeIx = Math.min(SIZES.length - 1, Math.max(0, v.readerSize));
    });
  } catch (e) {}
  let reader = null;
  let returnFocus = null;

  function buildReader() {
    const r = document.createElement("div");
    r.id = "wav-reader";
    r.setAttribute("role", "dialog");
    r.setAttribute("aria-modal", "true");
    r.setAttribute("aria-labelledby", "wav-reader-title");
    r.tabIndex = -1; // clicar no texto mantém o foco aqui, e o Esc continua valendo
    r.hidden = true;
    r.innerHTML = `
      <div class="wav-reader-bar">
        <div class="wav-reader-titles">
          <h2 id="wav-reader-title">Transcrição</h2>
          <small class="wav-reader-meta"></small>
        </div>
        <div class="wav-reader-tools">
          <button type="button" data-act="smaller" aria-label="Diminuir a letra" title="Diminuir a letra (−)">A−</button>
          <button type="button" data-act="bigger" aria-label="Aumentar a letra" title="Aumentar a letra (+)">A+</button>
          <button type="button" data-act="copy" class="wav-reader-copy">Copiar</button>
          <button type="button" data-act="close" class="wav-reader-x" aria-label="Fechar (Esc)" title="Fechar (Esc)">${ICON_X}</button>
        </div>
      </div>
      <div class="wav-reader-scroll"><p class="wav-reader-text"></p></div>`;
    // O WhatsApp não deve receber teclas/cliques do leitor (Esc fecharia a conversa).
    ["keydown", "keyup", "keypress", "mousedown", "pointerdown", "click", "contextmenu"].forEach((ev) =>
      r.addEventListener(ev, (e) => e.stopPropagation())
    );
    r.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeReader();
      } else if (e.key === "Tab") {
        const f = [...r.querySelectorAll("button:not([disabled])")];
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      } else if ((e.key === "+" || e.key === "=") && !e.ctrlKey && !e.metaKey) setSize(sizeIx + 1);
      else if (e.key === "-" && !e.ctrlKey && !e.metaKey) setSize(sizeIx - 1);
    });
    r.addEventListener("click", async (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const act = b.dataset.act;
      if (act === "close") closeReader();
      else if (act === "bigger") setSize(sizeIx + 1);
      else if (act === "smaller") setSize(sizeIx - 1);
      else if (act === "copy") {
        try {
          await navigator.clipboard.writeText(r.querySelector(".wav-reader-text").textContent);
          b.textContent = "Copiado";
        } catch (err) {
          b.textContent = "Não deu para copiar";
        }
        setTimeout(() => { b.textContent = "Copiar"; }, 1600);
      }
    });
    document.body.appendChild(r);
    return r;
  }

  function setSize(ix) {
    sizeIx = Math.min(SIZES.length - 1, Math.max(0, ix));
    if (reader) {
      reader.style.setProperty("--wav-reader-size", `${SIZES[sizeIx]}px`);
      reader.querySelector('[data-act="smaller"]').disabled = sizeIx === 0;
      reader.querySelector('[data-act="bigger"]').disabled = sizeIx === SIZES.length - 1;
    }
    try { chrome.storage.sync.set({ readerSize: sizeIx }); } catch (e) {}
  }

  function openReader(box, from) {
    const id = box.dataset.wavId;
    const text = memo.get(id) || box.querySelector(".wav-tr-body").textContent;
    if (!text) return;
    reader = reader || buildReader();
    // Quem falou e quando, se der para ler da mensagem.
    let meta = "";
    const msgEl = box.closest("[data-id]");
    if (msgEl && W.capture) {
      try {
        const it = W.capture(msgEl, { media: false });
        meta = [it.author, it.date || W.dayLabel(it.day), it.time, it.duration && `áudio de ${it.duration}`].filter(Boolean).join(" · ");
      } catch (e) {}
    }
    reader.querySelector(".wav-reader-meta").textContent = meta;
    reader.querySelector(".wav-reader-text").textContent = text;
    reader.querySelector(".wav-reader-scroll").scrollTop = 0;
    setSize(sizeIx);
    returnFocus = from || null;
    reader.hidden = false;
    requestAnimationFrame(() => reader.classList.add("show"));
    reader.querySelector(".wav-reader-x").focus();
  }

  function closeReader() {
    if (!reader || reader.hidden) return;
    reader.classList.remove("show");
    reader.hidden = true;
    if (returnFocus && returnFocus.isConnected) returnFocus.focus();
    returnFocus = null;
  }


  const bubbleOf = (msgEl) => msgEl.querySelector('[data-testid="msg-container"]') || msgEl;

  // Cor da bolha de verdade (recebida/enviada, claro/escuro): sobe do botão de
  // play até o primeiro ancestral com fundo. A aba e o texto usam essa cor e
  // parecem uma continuação da bolha.
  const painted = new WeakMap(); // caixa -> quando foi pintada
  const opaque = (c) => c && c !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(c);
  function paint(box, msgEl) {
    if (performance.now() - (painted.get(box) || -1e9) < 1000) return;
    painted.set(box, performance.now());
    let n = msgEl.querySelector('[aria-label^="Reproduzir" i], [aria-label^="Play" i], [aria-label*="Pausar" i], [aria-label*="Pause" i], button');
    while (n && n !== msgEl) {
      const cs = getComputedStyle(n);
      if (opaque(cs.backgroundColor)) {
        box.style.setProperty("--wav-bubble", cs.backgroundColor);
        box.style.setProperty("--wav-bubble-text", cs.color);
        break;
      }
      n = n.parentElement;
    }
    // Mesma letra do texto das mensagens (segue o zoom/tamanho de fonte do WhatsApp).
    const f = msgFont();
    if (f) {
      box.style.setProperty("--wav-msg-size", f.size);
      box.style.setProperty("--wav-msg-line", f.line);
    }
  }

  let fontCache = null;
  let fontAt = -1e9;
  function msgFont() {
    if (performance.now() - fontAt < 5000) return fontCache;
    fontAt = performance.now();
    const t = [...document.querySelectorAll("#main span.selectable-text")].find((n) => !n.closest(".wav-tr") && n.textContent.trim());
    if (!t) return fontCache;
    const cs = getComputedStyle(t);
    fontCache = { size: cs.fontSize, line: cs.lineHeight === "normal" ? "1.35" : cs.lineHeight };
    return fontCache;
  }

  function makeBox(id) {
    const box = document.createElement("div");
    box.className = "wav-tr";
    box.dataset.wavId = id;
    box.innerHTML =
      `<button type="button" class="wav-tr-btn" title="Envia este áudio ao Groq para virar texto">${ICON_TR}<span>Transcrever</span></button>` +
      `<div class="wav-tr-text" hidden><span class="wav-tr-body"></span><small class="wav-tr-note" role="status" hidden></small><div class="wav-tr-tools">` +
      `<button type="button" class="wav-tr-full wav-tr-redo" title="Refazer a transcrição" aria-label="Refazer a transcrição">${ICON_REDO}</button>` +
      `<button type="button" class="wav-tr-full wav-tr-del" title="Excluir a transcrição" aria-label="Excluir a transcrição">${ICON_DEL}</button>` +
      `<button type="button" class="wav-tr-full wav-tr-read" title="Ler em tela cheia" aria-label="Ler a transcrição em tela cheia">${ICON_FULL}</button>` +
      `<button type="button" class="wav-tr-full wav-tr-fold" title="Recolher a transcrição" aria-label="Recolher a transcrição">${ICON_UP}</button></div></div>` +
      `<button type="button" class="wav-tr-btn wav-tr-open" hidden>${ICON_DOWN}<span>Ver transcrição</span></button>`;
    // O WhatsApp não deve ver estes cliques (abriria/selecionaria a mensagem).
    ["click", "mousedown", "pointerdown", "mouseup", "pointerup", "dblclick", "contextmenu", "keydown"].forEach((ev) =>
      box.addEventListener(ev, (e) => e.stopPropagation())
    );
    box.querySelector(".wav-tr-btn:not(.wav-tr-open)").addEventListener("click", () => run(box));
    box.querySelector(".wav-tr-redo").addEventListener("click", () => run(box, true));
    box.querySelector(".wav-tr-del").addEventListener("click", () => forget(box.dataset.wavId));
    box.querySelector(".wav-tr-read").addEventListener("click", (e) => openReader(box, e.currentTarget));
    box.querySelector(".wav-tr-fold").addEventListener("click", () => {
      setFold(box, true);
      box.querySelector(".wav-tr-open").focus();
    });
    box.querySelector(".wav-tr-open").addEventListener("click", () => {
      setFold(box, false);
      box.querySelector(".wav-tr-fold").focus();
    });
    return box;
  }

  function show(box, text, kind = "done") {
    const btn = box.querySelector(".wav-tr-btn:not(.wav-tr-open)");
    const out = box.querySelector(".wav-tr-text");
    box.querySelector(".wav-tr-open").hidden = true;
    box.dataset.state = kind;
    box.querySelector(".wav-tr-note").hidden = true;
    if (W.fx && W.fx.listen) W.fx.listen(box, kind === "loading" ? text : null);
    if (kind === "idle") {
      btn.hidden = false;
      btn.disabled = false;
      btn.querySelector("span").textContent = "Transcrever";
      out.hidden = true;
    } else if (kind === "done") {
      btn.hidden = true;
      out.hidden = false;
      out.classList.remove("wav-tr-err");
      out.querySelector(".wav-tr-body").textContent = text || "(áudio sem fala)";
      out.querySelector(".wav-tr-tools").hidden = false;
      out.querySelector(".wav-tr-read").hidden = !text;
      applyFold(box);
    } else if (kind === "loading") {
      btn.hidden = false;
      btn.disabled = true;
      btn.querySelector("span").textContent = `${text}…`;
      out.hidden = true;
    } else {
      btn.hidden = false;
      btn.disabled = false;
      btn.querySelector("span").textContent = "Tentar de novo";
      out.hidden = false;
      out.classList.add("wav-tr-err");
      out.querySelector(".wav-tr-body").textContent = text;
      out.querySelector(".wav-tr-tools").hidden = true;
    }
  }

  function toB64(u8) {
    let s = "";
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }

  const ERRORS = {
    "no-key": "Para transcrever, cole sua chave grátis do Groq no menu da extensão (ícone na barra do Chrome).",
    "no-perm": "Falta liberar o Groq: abra o menu da extensão, aba Transcrição, e clique em Liberar o Groq.",
    network: "Sem conexão com o Groq. Confira a internet e tente de novo.",
    401: "A chave do Groq não funcionou. Confira no menu da extensão.",
    413: "Áudio grande demais para o Groq.",
    429: "Limite grátis do Groq atingido por agora. Tente de novo daqui a pouco.",
  };

  const log = (level, msg, data) => { try { W.log && W.log(level, "transcrição", msg, data); } catch (e) {} };

  const boxOf = (id) => document.querySelector(`.wav-tr[data-wav-id="${CSS.escape(id)}"]`);
  const working = new Map(); // data-id -> frase da etapa (áudios sendo transcritos agora)

  // Liga/desliga o estado "transcrevendo" de um áudio, mesmo que a bolha seja redesenhada.
  function setWorking(id, label) {
    if (label) working.set(id, label);
    else working.delete(id);
    const b = boxOf(id);
    if (!b) return;
    if (label) show(b, label, "loading");
    else if (b.dataset.state === "loading") memo.has(id) ? show(b, memo.get(id)) : show(b, "", "idle");
  }

  // redo: refazer uma transcrição que já existe. Busca o arquivo de novo e usa o
  // modelo maior. Se falhar, o texto antigo fica.
  async function run(box, redo = false) {
    const id = box.dataset.wavId;
    if (working.has(id)) return;
    log("info", redo ? "Refazer clicado" : "Transcrever clicado");
    const failed = (msg) => {
      setWorking(id, null);
      const b = boxOf(id) || box;
      if (redo && memo.has(id)) note(b, msg);
      else show(b, msg, "error");
    };
    if (!hasKey) return failed(ERRORS["no-key"]);
    const msgEl = [...document.querySelectorAll("#main [data-id]")].find((m) => m.getAttribute("data-id") === id);
    if (!msgEl) {
      log("erro", "a mensagem do áudio não está na tela");
      return failed("Role até o áudio e tente de novo.");
    }
    setWorking(id, "Pegando o áudio");
    const file = await W.grabAudio(msgEl, redo);
    if (!file || file.failed) {
      log("erro", "não consegui pegar o arquivo do áudio (detalhes nas linhas de áudio/página acima)");
      const why = file && file.failed !== "error" && W.mediaReason(file.failed);
      if (why) return failed(`Não deu: ${why}.`);
      return failed("Não consegui pegar o áudio. Toque nele uma vez e tente de novo. O motivo fica no Registro do menu da extensão.");
    }
    log("info", "áudio pego, mandando para o Groq", { tipo: file.type, bytes: file.data.length });
    setWorking(id, "Transcrevendo");
    const r = await transcribeFile(file, redo);
    if (r.error) return failed(r.error);
    if (redo) setFold(box, false);
    remember(id, r.text, true);
  }

  // Aviso curto embaixo do texto, sem apagar a transcrição.
  function note(box, msg) {
    const n = box.querySelector(".wav-tr-note");
    n.textContent = msg;
    n.hidden = false;
    clearTimeout(n.wavTimer);
    n.wavTimer = setTimeout(() => { n.hidden = true; }, 8000);
  }

  function forget(id) {
    memo.delete(id);
    asked.add(id);
    folded.delete(id);
    try {
      chrome.storage.local.remove(`tr:${id}`);
      chrome.storage.local.set({ trFolded: [...folded].slice(-2000) });
    } catch (e) {}
    log("info", "transcrição excluída");
    const b = boxOf(id);
    if (b) {
      show(b, "", "idle");
      b.querySelector(".wav-tr-btn:not(.wav-tr-open)").focus();
    }
  }

  // Manda um arquivo de áudio para o Groq. Devolve { text } ou { error, status, retryAfter }.
  async function transcribeFile(file, best = false) {
    let r;
    try {
      r = await chrome.runtime.sendMessage({ wav: "transcribe", b64: toB64(file.data), type: file.type, lang: audioLang(), best });
    } catch (e) {
      log("erro", "sem resposta do service worker", String((e && e.message) || e));
      // Sem runtime.id, este script é de uma versão que já foi trocada. Com ele, o Chrome
      // só encerrou o envio no meio.
      let alive = false;
      try { alive = !!chrome.runtime.id; } catch (err) {}
      return { error: alive ? "O envio foi interrompido antes da resposta. Tente de novo." : "A extensão foi atualizada. Recarregue o WhatsApp e tente de novo." };
    }
    if (!r || r.error) {
      const msg = (r && (ERRORS[r.error] || ERRORS[r.status])) || `O Groq recusou o áudio${r && r.detail ? `: ${r.detail}` : ""}.`;
      log("erro", "o Groq não transcreveu", r || "sem resposta");
      return { error: msg, status: r && r.status, code: r && r.error, retryAfter: r && r.retryAfter };
    }
    log("info", "transcrito", { caracteres: (r.text || "").length });
    return { text: r.text };
  }

  // Guarda a transcrição (memória + navegador) e mostra na bolha, se estiver na tela.
  function remember(id, text, reveal = false) {
    working.delete(id);
    memo.set(id, text);
    try { chrome.storage.local.set({ [`tr:${id}`]: text }); } catch (e) {}
    const b = boxOf(id);
    if (!b) return;
    show(b, text);
    if (reveal && text && W.fx && W.fx.words) W.fx.words(b.querySelector(".wav-tr-body"));
  }

  // Usados pela exportação ("Transcrever os áudios" ligado).
  W.transcribeFile = transcribeFile;
  W.rememberTranscript = (id, text) => remember(id, text, true);
  W.markTranscribing = (id, on) => setWorking(id, on ? "Transcrevendo" : null);
  W.hasGroqKey = () => hasKey;

  // Coloca a caixa em cada áudio visível (e devolve a transcrição já feita).
  function scan() {
    const main = document.querySelector("#main");
    if (!main) return;
    for (const msgEl of main.querySelectorAll("[data-id]")) {
      const bubble = bubbleOf(msgEl);
      const existing = bubble.querySelector(":scope > .wav-tr");
      if (existing) { paint(existing, msgEl); continue; } // tema pode ter mudado
      if (performance.now() - (checked.get(bubble) || -1e9) < 3000) continue;
      if (!W.isRendered(msgEl)) continue;
      if (!W.isAudioMsg(msgEl)) { checked.set(bubble, performance.now()); continue; }
      const id = msgEl.getAttribute("data-id");
      if (!id) continue;
      const box = makeBox(id);
      bubble.appendChild(box);
      paint(box, msgEl);
      if (working.has(id)) show(box, working.get(id), "loading");
      else if (memo.has(id)) show(box, memo.get(id));
      else if (!asked.has(id)) {
        asked.add(id);
        try {
          chrome.storage.local.get(`tr:${id}`, (v) => {
            const t = v && v[`tr:${id}`];
            if (t == null) return;
            memo.set(id, t);
            const b = document.querySelector(`.wav-tr[data-wav-id="${CSS.escape(id)}"]`);
            if (b && b.dataset.state !== "loading") show(b, t);
          });
        } catch (e) {}
      }
    }
  }

  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; scan(); });
  }
  const obs = new MutationObserver(schedule);
  const start = () => { obs.observe(document.body, { childList: true, subtree: true }); schedule(); };
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();
