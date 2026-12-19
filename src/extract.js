// Lê uma mensagem do DOM do WhatsApp Web e devolve dados estruturados.
// Seletores conferidos no WhatsApp Web (nov/2026): [data-id] por mensagem,
// [data-testid="msg-container"], [data-pre-plain-text], span.selectable-text.
(() => {
  const W = (window.WAV = window.WAV || {});
  let captureSeq = 0;

  const TIME_RE = /^\d{1,2}:\d{2}(\s?[AaPp]\.?[Mm]\.?)?$/;
  const pad = (n) => String(n).padStart(2, "0");

  W.dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  W.dayLabel = (key) => (key ? key.split("-").reverse().join("/") : null);

  // Nesse idioma a data começa pelo mês? ("11/16/2026" nos EUA, "16/11/2026" no resto.)
  // Página só com "en" não diz o país: aí vale o idioma do Chrome, se também for inglês.
  function monthFirstFor(page, browser) {
    const base = page.split("-")[0];
    const locale = !page || (!page.includes("-") && browser.startsWith(base)) ? browser : page;
    try {
      const order = new Intl.DateTimeFormat(locale || "pt-BR").formatToParts(new Date()).map((p) => p.type);
      return order.indexOf("month") < order.indexOf("day");
    } catch (e) {
      return false;
    }
  }

  // Data no formato do WhatsApp ("16/11/2026", "11/16/2026" em en-US, "2026/11/16") -> Date
  W.parseDay = function parseDay(str) {
    const raw = String(str || "").trim().split(/[./-]/);
    const parts = raw.map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    let y, m, d;
    if (raw[0].length === 4) {
      [y, m, d] = parts;
    } else {
      const [a, b, c] = parts;
      y = c < 100 ? c + 2000 : c;
      let monthFirst = monthFirstFor((document.documentElement.lang || "").toLowerCase(), (navigator.language || "").toLowerCase());
      if (a > 12) monthFirst = false;
      else if (b > 12) monthFirst = true;
      [m, d] = monthFirst ? [a, b] : [b, a];
    }
    const dt = new Date(y, m - 1, d);
    return isNaN(dt) ? null : dt;
  };

  W.toTimestamp = function toTimestamp(dayKey, time) {
    if (!dayKey || !time) return null;
    const t = time.match(/(\d{1,2}):(\d{2})\s*([AaPp])?/);
    if (!t) return null;
    const [y, m, d] = dayKey.split("-").map(Number);
    let h = +t[1];
    if (t[3]) h = (h % 12) + (/p/i.test(t[3]) ? 12 : 0);
    return new Date(y, m - 1, d, h, +t[2]).getTime();
  };

  W.chatName = function chatName() {
    const header = document.querySelector("#main header");
    if (!header) return "conversa";
    // O 1º span[dir=auto] é o nome; o de title é a lista de participantes.
    const el = [...header.querySelectorAll('span[dir="auto"]')].find((s) => s.textContent.trim());
    return (el && el.textContent.trim()) || "conversa";
  };

  // Identidade da conversa aberta: o data-id de cada mensagem leva o endereço
  // da conversa (ex.: "false_5511…@c.us_3EB0…", "true_1203…@g.us_…"). Pega o
  // mais comum entre as mensagens na tela; sem mensagens, cai no nome do topo.
  W.chatKey = function chatKey() {
    const counts = new Map();
    for (const m of document.querySelectorAll("#main [data-id]")) {
      const part = (m.getAttribute("data-id") || "").split("_").find((p) => /@[a-z.]+$/i.test(p));
      if (part) counts.set(part, (counts.get(part) || 0) + 1);
    }
    let best = null;
    for (const [k, n] of counts) if (!best || n > counts.get(best)) best = k;
    return best;
  };

  W.messageElFrom = function messageElFrom(node) {
    return node && node.closest ? node.closest("#main [data-id]") : null;
  };

  // O WhatsApp deixa mensagens longe da tela "em branco" até chegarem perto.
  W.isRendered = (msgEl) =>
    !!msgEl.querySelector('[data-testid="msg-meta"], [data-pre-plain-text], img') || msgEl.innerText.trim().length > 0;

  const bubbleOf = (msgEl) => msgEl.querySelector('[data-testid="msg-container"]') || msgEl;

  function quotedContainer(bubble) {
    const q = bubble.querySelector('.quoted-mention, [data-testid="quoted-message"]');
    return q ? q.closest('[role="button"]') || q.parentElement : null;
  }

  // Converte o conteúdo de um span.selectable-text em Markdown simples.
  function nodeToMarkdown(node) {
    let out = "";
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) out += child.textContent;
      else if (child.nodeType === Node.ELEMENT_NODE) {
        const tag = child.tagName;
        if (tag === "IMG") out += child.getAttribute("alt") || "";
        else if (tag === "BR") out += "\n";
        else if (tag === "STRONG" || tag === "B") out += `**${nodeToMarkdown(child)}**`;
        else if (tag === "EM" || tag === "I") out += `_${nodeToMarkdown(child)}_`;
        else if (tag === "DEL" || tag === "S") out += `~~${nodeToMarkdown(child)}~~`;
        else if (tag === "CODE") out += "`" + nodeToMarkdown(child) + "`";
        else if (tag === "A") {
          const text = nodeToMarkdown(child);
          const href = child.getAttribute("href") || "";
          out += href && href !== text ? `[${text}](${href})` : text;
        } else out += nodeToMarkdown(child);
      }
    }
    return out;
  }

  // "[19:53, 16/11/2026] Paula Zanatta: "
  function parsePrePlain(s) {
    const m = s && s.match(/^\[(.+?),\s*(.+?)\]\s*(.*?):\s*$/);
    return m ? { time: m[1].trim(), date: m[2].trim(), author: m[3].trim() } : null;
  }

  function findTime(bubble) {
    const meta = bubble.querySelector('[data-testid="msg-meta"]') || bubble;
    const spans = [...meta.querySelectorAll("span")].reverse();
    const s = spans.find((x) => !x.children.length && TIME_RE.test(x.textContent.trim()));
    return s ? s.textContent.trim() : null;
  }

  function isOutgoing(msgEl, bubble) {
    if (bubble.querySelector('[data-icon="tail-out"]')) return true;
    if (bubble.querySelector('[data-icon="tail-in"]')) return false;
    if (bubble.querySelector('[aria-label="Você:"], [aria-label="You:"]')) return true;
    const list = msgEl.closest('[data-tab="8"]') || msgEl.parentElement;
    const r = bubble.getBoundingClientRect();
    const L = list.getBoundingClientRect();
    return r.width > 0 && r.left - L.left > L.right - r.right;
  }

  function findAuthor(bubble) {
    const a = bubble.querySelector('[data-testid="author"]');
    if (a && a.textContent.trim()) return a.textContent.trim();
    const lab = [...bubble.querySelectorAll("[aria-label]")]
      .map((x) => x.getAttribute("aria-label").trim())
      .find((t) => /^[^:]{1,60}:$/.test(t));
    return lab ? lab.slice(0, -1) : null;
  }

  const has = (bubble, labels) =>
    labels.some((l) => bubble.querySelector(`[aria-label*="${l}" i]`));

  // Nomes dos ícones: o WhatsApp usava data-icon; desde nov/2026 usa <svg><title>.
  const iconNames = (root, outside = () => true) =>
    [...root.querySelectorAll("[data-icon], svg title")]
      .filter(outside)
      .map((n) => (n.getAttribute("data-icon") || n.textContent || "").toLowerCase());

  // Bolha de vídeo: identifica botão ou container de reproduzir vídeo
  const videoButton = (bubble, outside = () => true) => {
    // 1. Seletores diretos de vídeo no WhatsApp Web
    const direct = [
      ...bubble.querySelectorAll(
        '[data-testid="video-content"], [data-testid="media-video"], [data-testid="video-thumb"], [data-testid="media-play"], [data-testid="play"]'
      ),
    ].filter(outside)[0];
    if (direct) return direct.closest('[role="button"], button') || direct;

    // 2. Elemento <video>
    const vid = bubble.querySelector("video");
    if (vid) return vid.closest('[role="button"], button') || vid;

    // 3. Botão com aria-label ou title de vídeo/reproduzir
    const byLabel = [...bubble.querySelectorAll('[role="button"], button')].filter(outside).find((b) => {
      const label = (b.getAttribute("aria-label") || b.getAttribute("title") || "").toLowerCase();
      return /vídeo|video|reproduzir.*vídeo|play.*video/i.test(label);
    });
    if (byLabel) return byLabel;

    // 4. Botão com ícones de vídeo / play
    const byIcon = [...bubble.querySelectorAll('[role="button"], button')].filter(outside).find((b) =>
      iconNames(b).some((n) => /videocam|video-pip|media-play|^play$|^video/.test(n))
    );
    if (byIcon) return byIcon;

    // 5. Botão que contém duração de vídeo (ex: 0:15) sobre uma imagem (não sendo áudio)
    const isAudio = has(bubble, ["mensagem de voz", "voice message", "áudio", "audio"]) || bubble.querySelector('[data-icon*="ptt"], [data-icon*="audio"]');
    if (!isAudio) {
      const time = findTime(bubble);
      const durations = [...bubble.querySelectorAll("span, div")]
        .filter(outside)
        .filter((x) => !x.children.length && /^\d{1,2}:\d{2}$/.test(x.textContent.trim()) && x.textContent.trim() !== time);
      if (durations.length && (bubble.querySelector("img") || videoThumbUrl(bubble))) {
        return (
          durations[0].closest('[role="button"], button') ||
          [...bubble.querySelectorAll('[role="button"], button')].filter(outside)[0] ||
          bubble
        );
      }
    }

    return null;
  };

  // Anexo enviado como arquivo (PDF, MOV, JPG…): a bolha traz [data-testid="document-thumb"].
  const documentEl = (bubble, outside = () => true) => [...bubble.querySelectorAll('[data-testid="document-thumb"]')].filter(outside)[0] || null;
  // O title é a frase do botão (Baixar "IMG_7141.JPG.jpeg"), não só o nome.
  W.documentName = function documentName(title) {
    const t = String(title || "").trim();
    const quoted = t.match(/["“”«](.+)["“”»]\s*$/);
    return (quoted ? quoted[1] : t).trim() || null;
  };

  function detectKind(bubble, images, outside) {
    // Antes de tudo: um .MOV ou .JPG enviado como arquivo é documento, não vídeo nem imagem.
    if (documentEl(bubble, outside)) return "document";
    if (videoButton(bubble, outside) || bubble.querySelector("video")) return "video";
    if (has(bubble, ["mensagem de voz", "voice message", "áudio", "audio"]) || bubble.querySelector('[data-icon*="ptt"], [data-icon*="audio"]')) return "audio";
    if (has(bubble, ["abrir vídeo", "open video", "reproduzir vídeo", "play video", "vídeo", "video"]) || iconNames(bubble, outside).some((n) => /videocam|^video|media-play/.test(n))) return "video";

    // Se a bolha tem imagem E duração mm:ss diferente do horário da mensagem (e não é áudio), é um vídeo!
    const time = findTime(bubble);
    const hasMediaDuration = [...bubble.querySelectorAll("span, div")]
      .filter(outside)
      .some((x) => !x.children.length && /^\d{1,2}:\d{2}$/.test(x.textContent.trim()) && x.textContent.trim() !== time);
    if (hasMediaDuration && (images.length || videoThumbUrl(bubble))) return "video";

    if (has(bubble, ["documento", "document"]) || bubble.querySelector('[data-icon*="document"], [data-icon*="doc-"]')) return "document";
    if (images.length) return "image";
    return "text";
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // timeout: o blob de um vídeo em streaming (MediaSource) pode nunca responder.
  async function fetchMedia(url, timeout = 0) {
    try {
      const get = fetch(url).then((r) => r.blob());
      const blob = await (timeout ? Promise.race([get, sleep(timeout).then(() => { throw new Error("timeout"); })]) : get);
      return { type: blob.type || "application/octet-stream", data: new Uint8Array(await blob.arrayBuffer()) };
    } catch (e) {
      return null;
    }
  }

  // ---------- caminho principal: o baixador do próprio WhatsApp (page-media.js) ----------
  // Não clica, não toca e não abre nada. Devolve { file } ou { reason }.
  // "unavailable" = o WhatsApp mudou por dentro: aí valem os jeitos antigos, abaixo.
  const WHY = {
    phone: "o arquivo já saiu do servidor do WhatsApp e o celular não respondeu ao pedido de reenvio. Deixe o celular ligado e com internet e tente de novo",
    gone: "o arquivo já saiu do servidor do WhatsApp e o celular não conseguiu reenviar (deve ter sido apagado dele). Só enviando de novo",
    timeout: "o download parou no meio. Confira a internet e tente de novo",
    error: "o WhatsApp não conseguiu baixar o arquivo",
  };
  W.mediaReason = (reason) => WHY[reason] || null;

  // Pergunta algo ao script da página e espera a resposta (ou null).
  function ask(request, answer, { timeout = 0, onProgress } = {}) {
    const id = Math.random().toString(36).slice(2);
    return new Promise((resolve) => {
      let timer = null;
      const finish = (v) => {
        window.removeEventListener("message", onMsg);
        clearTimeout(timer);
        resolve(v);
      };
      const onMsg = (e) => {
        if (e.source !== window || !e.data || e.data.id !== id) return;
        if (e.data.wav === answer) finish(e.data);
        else if (e.data.wav === "media-progress") {
          clearTimeout(timer); // a página está viva: quem controla a demora é ela
          if (onProgress) onProgress(e.data);
        }
      };
      window.addEventListener("message", onMsg);
      if (timeout) timer = setTimeout(() => finish(null), timeout);
      window.postMessage({ ...request, id }, "*");
    });
  }

  async function grabDirect(msgId, fallbackName) {
    if (aborted()) return { reason: "cancel" };
    const r = await ask({ wav: "media-get", msgId }, "media-got", { timeout: 4000, onProgress: (p) => bytes(p) });
    if (!r) return { reason: "unavailable" };
    if (!r.blob) {
      if (r.reason !== "cancel") log(r.reason === "unavailable" ? "info" : "erro", `arquivo não veio pelo baixador do WhatsApp (${r.reason})`, r.detail);
      return { reason: r.reason || "error" };
    }
    const name = r.name || fallbackName || null;
    const type = r.type && !/octet/.test(r.type) ? r.type : guessType(name || "");
    return { file: { type, name, size: r.blob.size, blob: r.blob } };
  }
  // Com os bytes na memória (para transcrever ou conferir). Os grandes ficam só como Blob.
  const withData = async (file) => ({ ...file, data: new Uint8Array(await file.blob.arrayBuffer()) });

  // ---------- plano B do áudio: dá play (mudo) como uma pessoa faria ----------
  // Áudios e vídeos dividem a mesma fila: o WhatsApp só toca uma coisa por vez.
  let playerQueue = Promise.resolve();
  let currentAbortSignal = null;

  W.setAbortSignal = function setAbortSignal(sig) {
    currentAbortSignal = sig;
  };

  W.abortPlayer = function abortPlayer() {
    window.postMessage({ wav: "media-cancel" }, "*");
    playerQueue = Promise.resolve();
    audioJobs.clear();
    videoJobs.clear();
    docJobs.clear();
    imgJobs.clear();
    albumJobs.clear();
    window.postMessage({ wav: "doc-disarm" }, "*");
    closeViewer();
    document.querySelectorAll("audio, video").forEach((el) => {
      try { el.pause(); } catch (e) {}
    });
    window.postMessage({ wav: "disarm" }, "*");
    window.postMessage({ wav: "mse-slow" }, "*");
    // O mudo não é desfeito aqui: cada um que ligou desliga o seu ao terminar.
  };

  // O WhatsApp redesenha a bolha a toda hora (principalmente a última mensagem:
  // fechar o menu, confirmação de leitura…). O elemento guardado na captura pode
  // já ter saído da página: busca o atual pelo data-id.
  const liveMsg = (msgEl) => {
    if (!msgEl) return null;
    if (msgEl.isConnected) return msgEl;
    const id = msgEl.getAttribute("data-id");
    if (!id) return null;
    return [...document.querySelectorAll("#main [data-id]")].find((m) => m.getAttribute("data-id") === id) || null;
  };
  const aborted = () => !!(currentAbortSignal && currentAbortSignal.aborted);

  // Menu de mensagem ainda aberto (ex.: "Exportar" saiu do menu da própria
  // mensagem) pode engolir o clique no play. Espera ele fechar.
  async function waitMenusClosed() {
    const open = () => [...document.querySelectorAll('[role="menu"]')].some((m) => m.id !== "wav-menu" && m.getClientRects().length);
    if (!open()) return;
    // (Sem Escape: no WhatsApp ele pode fechar a conversa.)
    for (let t = 0; t < 15 && open(); t++) await sleep(100);
  }

  const PLAY_SEL =
    '[aria-label*="Reproduzir mensagem de voz" i], [aria-label*="Reproduzir áudio" i], [aria-label*="Play voice message" i], [aria-label*="Play audio" i], [aria-label^="Reproduzir" i], [aria-label^="Play" i]';
  const DOWNLOAD_SEL = '[aria-label*="Baixar" i], [aria-label*="Download" i], [data-icon*="download" i]';

  const PAUSE_SEL = '[aria-label*="Pausar" i], [aria-label*="Pause" i]';

  // ---------- conferência: o arquivo é mesmo desta mensagem? ----------
  // O WhatsApp usa um player só para todos os áudios e, quando um termina, toca o
  // seguinte sozinho. Sem conferir, o arquivo de um áudio ia parar em outro.
  const audioOwners = new Map(); // impressão do arquivo -> data-id de quem ele é
  const playingMsgs = () =>
    [...document.querySelectorAll("#main [data-id]")].filter((m) => [...m.querySelectorAll(PAUSE_SEL)].some((n) => !n.closest(".wav-tr")));
  function pausePlaying() {
    for (const m of playingMsgs()) {
      const b = m.querySelector(PAUSE_SEL);
      if (b) (b.closest('[role="button"], button') || b).click();
    }
  }
  // Duração que a própria mensagem informa (barra do áudio), em segundos.
  function audioLength(msgEl) {
    const bar = [...msgEl.querySelectorAll("[aria-valuemax]")].find((n) => !n.closest(".wav-tr"));
    if (!bar) return 0;
    const max = parseFloat(bar.getAttribute("aria-valuemax"));
    const m = (bar.getAttribute("aria-valuetext") || "").match(/(?:(\d+):)?(\d+):(\d{2})\s*$/);
    const text = m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : 0;
    // Só vale se for em segundos (há barras de 0 a 100).
    if (max > 0 && (!text || Math.abs(max - text) <= 1.1)) return max;
    return text;
  }
  // Duração real de um ogg/opus (mensagem de voz): posição da última página.
  function oggSeconds(u8) {
    if (String.fromCharCode(...u8.subarray(0, 4)) !== "OggS") return 0;
    const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const head = String.fromCharCode(...u8.subarray(0, 200));
    const h = head.indexOf("OpusHead");
    if (h < 0) return 0;
    for (let i = u8.length - 14; i >= 0; i--) {
      if (u8[i] === 79 && u8[i + 1] === 103 && u8[i + 2] === 103 && u8[i + 3] === 83) {
        const end = Number(d.getBigInt64(i + 6, true));
        if (end > 0) return Math.max(0, end - d.getUint16(h + 10, true)) / 48000;
      }
    }
    return 0;
  }
  function fingerprint(u8) {
    let h = 2166136261;
    for (let i = 0; i < u8.length; i++) h = Math.imul(h ^ u8[i], 16777619);
    return `${u8.length}:${h >>> 0}`;
  }

  // Tenta de novo (bolha redesenhada no meio, áudio ainda baixando, arquivo trocado…).
  async function grabAudioByPlaying(msgEl) {
    await waitMenusClosed();
    window.postMessage({ wav: "mute", on: true }, "*");
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        if (aborted()) return null;
        const el = liveMsg(msgEl);
        if (!el) return null;
        const file = await grabAudioOnce(el);
        if (file) return file;
        await sleep(600);
      }
      return null;
    } finally {
      window.postMessage({ wav: "mute", on: false }, "*");
    }
  }
  async function grabAudioNow(msgEl) {
    const r = await grabDirect(idOf(msgEl));
    if (r.file) return withData(r.file);
    return orPlanB(r, () => grabAudioByPlaying(msgEl));
  }

  const log = (level, msg, data) => { try { W.log && W.log(level, "áudio", msg, data); } catch (e) {} };
  // O registro é feito para ser copiado e enviado a outra pessoa: nada de nome de
  // contato nem de arquivo. De um rótulo, só sai a parte que é vocabulário conhecido do
  // WhatsApp; o resto vira "outro". De um arquivo, só a extensão.
  const KNOWN_LABEL =
    /^(reproduzir|play|pausar|pause|baixar|download|fazer download|cancelar|cancel|mensagem de voz|voice message|áudio|audio|vídeo|video|controle deslizante|velocidade|playback speed|menu de contexto|context menu|abrir opções|reagir|react|responder|reply|copiar|copy|encaminhar|forward|fixar|pin|favoritar|star|denunciar|report|apagar|delete|salvar|save|lida|read|entregue|delivered|enviada|sent|slider|button)(?![\p{L}\p{N}])/iu;
  const safeLabel = (t) => ((String(t || "").trim().match(KNOWN_LABEL) || [])[0] || "outro").toLowerCase();
  const extOf = (name) => (String(name || "").match(/\.([a-z0-9]{1,8})$/i) || [])[1] || "sem extensão";
  // Rótulos de botões da bolha, para o registro entender o que o WhatsApp mudou.
  const labelsOf = (bubble) =>
    [...bubble.querySelectorAll("[aria-label], [data-icon]")]
      .filter((n) => !n.closest(".wav-tr"))
      .map((n) => (n.hasAttribute("aria-label") ? safeLabel(n.getAttribute("aria-label")) : `icon:${n.getAttribute("data-icon")}`))
      .slice(0, 12);

  // Barra de progresso do áudio (a ondinha). Clica perto do fim dela.
  const SEEK_SEL = '[role="slider"], input[type="range"], [aria-valuemax]';
  function seekToEnd(bubble) {
    const bar = [...bubble.querySelectorAll(SEEK_SEL)].find((n) => !n.closest(".wav-tr") && n.getClientRects().length);
    if (!bar) {
      log("info", "não achei a barra do áudio para clicar no fim; vou só dar play", { rotulos: labelsOf(bubble) });
      return false;
    }
    const r = bar.getBoundingClientRect();
    const x = r.right - Math.max(2, r.width * 0.015);
    const y = r.top + r.height / 2;
    const opt = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0, buttons: 1, pointerId: 1, pointerType: "mouse", isPrimary: true };
    const fire = (T, type, extra = {}) => bar.dispatchEvent(new T(type, { ...opt, ...extra }));
    fire(PointerEvent, "pointerover"); fire(MouseEvent, "mouseover"); fire(MouseEvent, "mousemove");
    fire(PointerEvent, "pointerdown"); fire(MouseEvent, "mousedown");
    fire(PointerEvent, "pointerup", { buttons: 0 }); fire(MouseEvent, "mouseup", { buttons: 0 }); fire(MouseEvent, "click", { buttons: 0 });
    if (bar instanceof HTMLInputElement && bar.type === "range") {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      set.call(bar, bar.max || "100");
      bar.dispatchEvent(new Event("input", { bubbles: true }));
      bar.dispatchEvent(new Event("change", { bubbles: true }));
    }
    log("info", "cliquei no fim da barra do áudio", { barra: bar.getAttribute("role") || bar.tagName });
    return true;
  }

  async function grabAudioOnce(msgEl) {
    if (aborted()) return null;
    const msgId = msgEl.getAttribute("data-id");
    if (playingMsgs().length) {
      pausePlaying(); // outro áudio tocando (ou emendado pelo WhatsApp) atrapalharia
      await sleep(200);
      msgEl = liveMsg(msgEl) || msgEl;
    }
    const expectedBefore = audioLength(msgEl);
    let streaming = false;
    let bubble = bubbleOf(msgEl);
    let play = bubble.querySelector(PLAY_SEL);
    // Já tocando (a pessoa deu play): pausa para o botão voltar a ser "play".
    if (!play) {
      const pausing = bubble.querySelector('[aria-label*="Pausar" i], [aria-label*="Pause" i]');
      if (pausing) {
        (pausing.closest('[role="button"], button') || pausing).click();
        await sleep(300);
        const el = liveMsg(msgEl);
        if (el) bubble = bubbleOf(el);
        play = bubble.querySelector(PLAY_SEL);
      }
    }
    // Áudio ainda não baixado: o botão é de download. Baixa e espera o play aparecer.
    if (!play) {
      const dl = bubble.querySelector(DOWNLOAD_SEL);
      if (!dl) {
        log("erro", "não achei o botão de play nem o de baixar no áudio", { rotulos: labelsOf(bubble) });
        return null;
      }
      log("info", "áudio ainda não baixado: clicando em baixar");
      (dl.closest('[role="button"], button') || dl).click();
      for (let t = 0; t < 50 && !play && !aborted(); t++) {
        await sleep(200);
        const el = liveMsg(msgEl);
        if (!el) return null;
        bubble = bubbleOf(el);
        play = bubble.querySelector(PLAY_SEL);
      }
      if (!play) {
        log("erro", "baixei o áudio mas o botão de play não apareceu em 10 s", { rotulos: labelsOf(bubble) });
        return null;
      }
    }
    log("info", "dando play", { botao: safeLabel(play.getAttribute("aria-label")) });
    const id = Math.random().toString(36).slice(2);
    const got = new Promise((resolve) => {
      let timer = null;
      const onMsg = (e) => {
        if (e.source !== window || !e.data || e.data.id !== id) return;
        if (e.data.wav === "audio") {
          cleanup();
          resolve(e.data);
        } else if (e.data.wav === "audio-wait") {
          // Áudio em streaming: a página avisa que vai demorar mais.
          streaming = true;
          clearTimeout(timer);
          timer = setTimeout(() => { cleanup(); log("erro", "o áudio em streaming não chegou em 90 s"); resolve(null); }, 90000);
        }
      };
      const onAbort = () => {
        cleanup();
        resolve(null);
      };
      const cleanup = () => {
        window.removeEventListener("message", onMsg);
        if (timer) clearTimeout(timer);
        if (currentAbortSignal) currentAbortSignal.removeEventListener("abort", onAbort);
      };
      timer = setTimeout(() => { cleanup(); log("erro", "o áudio não chegou em 12 s depois do play"); resolve(null); }, 12000);
      window.addEventListener("message", onMsg);
      if (currentAbortSignal) currentAbortSignal.addEventListener("abort", onAbort, { once: true });
    });
    window.postMessage({ wav: "arm", id }, "*");
    (play.closest('[role="button"], button') || play).click();
    // O arquivo costuma chegar em milissegundos. Se demorar, aí sim clica no
    // finalzinho da barra (dica do Ygor), que faz o WhatsApp baixar o áudio inteiro.
    // Não dá para clicar antes: o áudio acaba na hora e o WhatsApp emenda no próximo.
    let data = await Promise.race([got, sleep(5000).then(() => undefined)]);
    if (data === undefined && !streaming && !aborted()) {
      const el = liveMsg(msgEl);
      if (el) seekToEnd(bubbleOf(el));
    }
    if (data === undefined) data = await got;
    // Confere ANTES de pausar: quem está tocando tem que ser esta mensagem.
    const mine = () => { const el = liveMsg(msgEl); return el && el.querySelector(PAUSE_SEL); };
    const playing = data && data.blob ? await waitFor(mine, 1200) : mine();
    const other = !playing && playingMsgs().some((m) => m.getAttribute("data-id") !== msgId);
    const expected = audioLength(liveMsg(msgEl) || msgEl) || expectedBefore;
    pausePlaying();
    window.postMessage({ wav: "disarm" }, "*");
    await sleep(150);
    pausePlaying(); // o WhatsApp pode ter emendado no áudio seguinte
    if (!data || !data.blob) return null;
    const file = { type: data.blob.type || "audio/ogg", data: new Uint8Array(await data.blob.arrayBuffer()) };
    const real = oggSeconds(file.data);
    // Com o áudio carregado a barra traz a duração exata (3.3465); antes, só os segundos cheios.
    const slack = Number.isInteger(expected) ? 1.1 : 0.4;
    const wrongLength = !!(real && expected && Math.abs(real - expected) > slack);
    const print = fingerprint(file.data);
    const owner = audioOwners.get(print);
    const repeated = !playing && owner && owner !== msgId;
    if (other || wrongLength || repeated) {
      log("erro", "veio o arquivo de outro áudio: descartei", { esperado: expected, veio: real && +real.toFixed(2), outroTocando: other, repetido: !!repeated });
      return null;
    }
    audioOwners.set(print, msgId);
    return file;
  }

  // Avisa a interface do que está sendo pego agora, se ela quiser ouvir (ver src/stage.js).
  const notify = (fn, ...args) => { try { if (W[fn]) return W[fn](...args); } catch (e) {} };
  const bytes = (p) => notify("onBytes", p);
  const idOf = (msgEl) => (msgEl && msgEl.getAttribute("data-id")) || "";
  const failed = (reason) => ({ failed: reason });
  // Plano B (clicar na página) só quando o baixador do WhatsApp não existe mais. No modo
  // de seleção nunca: clicar numa mensagem marcaria ou desmarcaria ela.
  const orPlanB = (r, work) => (r.reason === "unavailable" && !W.selecting ? work() : failed(r.reason));
  const audioJobs = new Map();
  const videoJobs = new Map();

  // Um arquivo por vez, na ordem. Cada mensagem é pega uma vez só por exportação
  // (jobs guarda a promessa); se falhar, a próxima tentativa busca de verdade.
  function enqueue(jobs, key, msgEl, info, work) {
    if (key && jobs.has(key)) return jobs.get(key);
    const job = playerQueue
      .then(async () => {
        if (aborted()) return null;
        notify("onPlayer", "start", { msgEl, ...info });
        let out = null;
        try {
          out = await work();
        } finally {
          await notify("onPlayer", "end", { msgEl, ...info, ok: !!out && !out.failed });
        }
        return out;
      })
      .catch((e) => { log("erro", `falha ao pegar ${info.kind}`, String((e && e.message) || e)); return null; });
    if (key) {
      jobs.set(key, job);
      job.then((r) => { if ((!r || r.failed) && jobs.get(key) === job) jobs.delete(key); });
    }
    playerQueue = job;
    return job;
  }

  W.clearMediaCaches = function clearMediaCaches() {
    audioJobs.clear();
    videoJobs.clear();
    docJobs.clear();
    imgJobs.clear();
    albumJobs.clear();
  };

  // ---------- plano B do documento: clicar em "Baixar" ----------
  // Como uma pessoa faria: clica no ícone de baixar da bolha, espera terminar,
  // abre o menu da mensagem (a setinha) e clica em "Baixar". A página entrega o
  // arquivo para a extensão em vez de salvar na pasta Downloads.
  const MENU_BTN_SEL =
    '[aria-label*="Menu de contexto" i], [aria-label*="Context menu" i], [aria-label*="opções de mensagem" i], [aria-label*="message options" i], [data-icon="down-context"], [data-icon*="chevron-down" i]';
  const DOWNLOAD_ITEM_RE = /^(baixar|download|fazer download|salvar|save)$/i;

  const visibleMenus = () => [...document.querySelectorAll('[role="menu"], [role="application"]')].filter((m) => m.id !== "wav-menu" && m.getClientRects().length);

  async function openMessageMenu(msgEl) {
    const bubble = bubbleOf(msgEl);
    const r = bubble.getBoundingClientRect();
    const at = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + Math.min(20, r.height / 2) };
    // A setinha só aparece com o mouse em cima.
    for (const type of ["pointerover", "mouseover", "pointerenter", "mouseenter", "mousemove"]) bubble.dispatchEvent(new MouseEvent(type, at));
    await sleep(150);
    const btn = msgEl.querySelector(MENU_BTN_SEL);
    if (btn) (btn.closest('[role="button"], button') || btn).click();
    else bubble.dispatchEvent(new MouseEvent("contextmenu", { ...at, button: 2 }));
    for (let t = 0; t < 15; t++) {
      await sleep(100);
      const item = visibleMenus()
        .flatMap((m) => [...m.querySelectorAll('[role="menuitem"], li, [role="button"]')])
        .find((i) => DOWNLOAD_ITEM_RE.test((i.innerText || i.textContent || "").trim()) || DOWNLOAD_ITEM_RE.test((i.getAttribute("aria-label") || "").trim()));
      if (item) return { item };
    }
    const labels = visibleMenus().flatMap((m) => [...m.querySelectorAll('[role="menuitem"], li')].map((i) => (i.innerText || "").trim())).slice(0, 15);
    return { item: null, labels, viaButton: !!btn };
  }

  async function grabDocumentByMenu(msgEl, name) {
    await waitMenusClosed();
    if (aborted()) return null;
    let el = liveMsg(msgEl);
    if (!el) return null;
    const id = Math.random().toString(36).slice(2);
    let timer = null;
    const got = new Promise((resolve) => {
      const onMsg = (e) => {
        if (e.source !== window || !e.data || e.data.wav !== "doc" || e.data.id !== id) return;
        window.removeEventListener("message", onMsg);
        clearTimeout(timer);
        resolve(e.data);
      };
      window.addEventListener("message", onMsg);
      timer = setTimeout(() => { window.removeEventListener("message", onMsg); resolve(null); }, 90000);
    });
    window.postMessage({ wav: "doc-arm", id }, "*");
    W.quietMenu = true; // o painel "Exportar" não aparece neste menu aberto pela extensão
    try {
      // 1) Ainda não baixado no WhatsApp: clica no ícone de baixar e espera sumir.
      const dl = bubbleOf(el).querySelector(DOWNLOAD_SEL);
      if (dl) {
        log("info", "documento ainda não baixado: clicando em baixar", { extensao: extOf(name) });
        (dl.closest('[role="button"], button') || dl).click();
        let done = false;
        for (let t = 0; t < 300 && !aborted(); t++) {
          const res = await Promise.race([got.then((d) => d || "x"), sleep(200)]);
          if (res) break; // a própria página já entregou o arquivo
          el = liveMsg(msgEl);
          if (!el) break;
          if (!bubbleOf(el).querySelector(`${DOWNLOAD_SEL}, [role="progressbar"], [data-icon*="cancel" i]`)) { done = true; break; }
        }
        if (!done && !el) return null;
        await sleep(300);
      }
      // 2) Menu da mensagem → Baixar.
      const ready = await Promise.race([got, sleep(0).then(() => undefined)]);
      if (ready === undefined) {
        el = liveMsg(msgEl);
        if (!el) return null;
        const { item, labels, viaButton } = await openMessageMenu(el);
        if (!item) {
          log("erro", "não achei \"Baixar\" no menu da mensagem", { extensao: extOf(name), setinha: viaButton, itens: (labels || []).map(safeLabel) });
          window.postMessage({ wav: "doc-disarm" }, "*");
          return null;
        }
        item.click();
      }
      const data = await got;
      if (!data || !data.blob) {
        log("erro", "o documento não chegou depois de clicar em Baixar", { extensao: extOf(name) });
        return null;
      }
      const type = data.blob.type && !/octet/.test(data.blob.type) ? data.blob.type : guessType(name || data.name);
      return { type, name: data.name || name, data: new Uint8Array(await data.blob.arrayBuffer()) };
    } finally {
      window.postMessage({ wav: "doc-disarm" }, "*");
      clearTimeout(timer);
      setTimeout(() => { W.quietMenu = false; }, 400);
    }
  }

  function guessType(name) {
    const ext = (String(name).match(/\.([a-z0-9]+)$/i) || [])[1] || "";
    const map = { heic: "image/heic", heif: "image/heif", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", bmp: "image/bmp", tif: "image/tiff", tiff: "image/tiff", avif: "image/avif",
      pdf: "application/pdf", mov: "video/quicktime", mp4: "video/mp4", mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", txt: "text/plain", csv: "text/csv", zip: "application/zip" };
    return map[ext.toLowerCase()] || "application/octet-stream";
  }

  // ---------- imagem ainda não baixada (bolha com "⬇ 99 KB") ----------
  // O WhatsApp só mostra (e só tem) a foto depois do clique em baixar. A
  // extensão clica, espera a foto aparecer na bolha e pega o arquivo.
  const SIZE_RE = /^\d+([.,]\d+)?\s?(B|KB|kB|MB|GB)$/;
  W.pendingDownloadButton = function pendingDownloadButton(bubble, outside = () => true) {
    const bySel = [...bubble.querySelectorAll(DOWNLOAD_SEL)].filter((n) => outside(n) && !n.closest(".selectable-text, .wav-tr"))[0];
    if (bySel) return bySel.closest('[role="button"], button') || bySel;
    const size = [...bubble.querySelectorAll("span, div")].filter(outside).find((x) => !x.children.length && !x.closest(".selectable-text") && SIZE_RE.test(x.textContent.trim()));
    return size ? size.closest('[role="button"], button') || size.parentElement : null;
  };
  const blobImg = (bubble) => [...bubble.querySelectorAll('img[src^="blob:"]')].find((i) => !i.closest(".wav-tr") && i.complete && i.naturalWidth > 0);

  async function grabPendingImageNow(msgEl, fallbackUrl) {
    let el = liveMsg(msgEl);
    if (!el || aborted()) return null;
    let img = blobImg(bubbleOf(el));
    if (!img) {
      const btn = W.pendingDownloadButton(bubbleOf(el));
      if (btn) {
        log("info", "imagem ainda não baixada: clicando em baixar");
        btn.click();
      }
      for (let t = 0; t < 150 && !img && !aborted(); t++) {
        await sleep(200);
        el = liveMsg(msgEl);
        if (!el) break;
        img = blobImg(bubbleOf(el));
      }
    }
    if (img) {
      const file = await fetchMedia(img.src);
      if (file) return { file, preview: false };
    }
    log("erro", "a imagem não terminou de baixar em 30 s", { prévia: !!fallbackUrl });
    if (fallbackUrl) {
      const file = await fetchMedia(fallbackUrl);
      if (file) return { file, preview: true };
    }
    return null;
  }

  const imgJobs = new Map();
  W.grabPendingImage = (msgEl, fallbackUrl) =>
    enqueue(imgJobs, idOf(msgEl), msgEl, { kind: "image", thumb: fallbackUrl }, async () => {
      const r = await grabDirect(idOf(msgEl));
      if (r.file) return { file: r.file, preview: false };
      // Como nas outras mídias: só clica na página se o baixador do WhatsApp sumiu, e
      // nunca no modo de seleção (o clique desmarcaria a mensagem).
      const out = await orPlanB(r, () => grabPendingImageNow(msgEl, fallbackUrl));
      if (!out || !out.failed || !fallbackUrl || aborted()) return out;
      const file = await fetchMedia(fallbackUrl);
      return file ? { file, preview: true } : out;
    });

  const docJobs = new Map();
  W.grabDocument = (msgEl, name, size) =>
    enqueue(docJobs, idOf(msgEl), msgEl, { kind: "document", name, size }, async () => {
      const r = await grabDirect(idOf(msgEl), name);
      if (r.file) return r.file;
      return orPlanB(r, () => grabDocumentByMenu(msgEl, name));
    });

  // fresh: ignora o arquivo já pego e busca de novo (Refazer transcrição).
  W.grabAudio = function grabAudio(msgEl, fresh = false) {
    if (fresh) audioJobs.delete(idOf(msgEl));
    return enqueue(audioJobs, idOf(msgEl), msgEl, { kind: "audio" }, () => grabAudioNow(msgEl));
  };

  // ---------- plano B do vídeo: abre no visualizador (mudo), pega o arquivo e fecha ----------
  // O arquivo do vídeo só existe depois de aberto: o WhatsApp baixa, decifra e
  // põe num <video src="blob:..."> dentro de [data-testid="media-viewer-modal"].
  const viewer = () => document.querySelector('[data-testid="media-viewer-modal"]');

  function clickEl(node) {
    if (!node) return;
    const opts = { bubbles: true, cancelable: true, view: window };
    node.dispatchEvent(new PointerEvent("pointerdown", opts));
    node.dispatchEvent(new MouseEvent("mousedown", opts));
    node.dispatchEvent(new PointerEvent("pointerup", opts));
    node.dispatchEvent(new MouseEvent("mouseup", opts));
    node.click();
  }

  function findCloseButton(v) {
    if (!v) return null;
    const direct = v.querySelector(
      '[data-testid="x-viewer"], [data-icon="x-viewer"], [data-testid="media-viewer-close"], [data-testid="btn-close"]'
    );
    if (direct) return direct.closest('button, [role="button"]') || direct;

    const candidates = [...v.querySelectorAll('button, [role="button"]')];
    for (const b of candidates) {
      const label = (b.getAttribute("aria-label") || b.getAttribute("title") || "").trim().toLowerCase();
      if (/fechar|close|cerrar|chiudi|fermer/i.test(label)) return b;
      const ic = b.querySelector('[data-icon], svg title');
      if (ic) {
        const name = (ic.getAttribute("data-icon") || ic.textContent || "").trim().toLowerCase();
        if (/^(x-viewer|x|close|fechar)$/i.test(name) || /fechar|close/i.test(name)) return b;
      }
    }

    const anyX = v.querySelector('[data-icon="x-viewer"], [data-icon="x"]');
    if (anyX) return anyX.closest('button, [role="button"]') || anyX;

    return null;
  }

  // Fecha pelo botão "Fechar" do visualizador ou por Escape.
  async function closeViewer() {
    for (let t = 0; t < 12 && viewer(); t++) {
      const v = viewer();
      if (!v) break;
      const btn = findCloseButton(v);
      if (btn) clickEl(btn);

      const ev = new KeyboardEvent("keydown", {
        key: "Escape",
        code: "Escape",
        keyCode: 27,
        which: 27,
        bubbles: true,
        cancelable: true,
        view: window,
      });
      v.dispatchEvent(ev);
      document.dispatchEvent(ev);
      window.dispatchEvent(ev);

      for (let w = 0; w < 4 && viewer(); w++) await sleep(100);
    }
    let waited = 0;
    while (viewer() && waited < 6) {
      await sleep(100);
      waited++;
    }
    return !viewer();
  }
  W.closeViewer = closeViewer;

  const VIDEO_WAIT = 90000; // vídeo ainda não baixado: o WhatsApp baixa ao abrir

  // Vídeo ainda baixando dentro da bolha (spinner / "cancelar").
  // (Só sinais de "em andamento"; um ícone de "baixar" parado não conta.)
  const BUSY_RE = /cancel|baixando|downloading|spinner|progress|loading|carregando/i;
  const videoBusy = (btn) =>
    [...btn.querySelectorAll("[aria-label], svg title, [role='progressbar']")].some(
      (n) => n.getAttribute("role") === "progressbar" || BUSY_RE.test(n.getAttribute("aria-label") || n.textContent || "")
    );

  // Baixa uma URL servida em pedaços (Range), juntando até o tamanho total.
  async function fetchRanges(url, onProgress) {
    try {
      const parts = [];
      let got = 0;
      let total = null;
      let type = "";
      for (let step = 0; step < 2000 && (total === null || got < total); step++) {
        const r = await fetch(url, { headers: { Range: `bytes=${got}-` } });
        if (!r.ok) return null;
        const b = new Uint8Array(await r.arrayBuffer());
        if (!b.length) break;
        parts.push(b);
        got += b.length;
        type = type || (r.headers.get("content-type") || "").split(";")[0];
        const m = (r.headers.get("content-range") || "").match(/\/(\d+)\s*$/);
        total = m ? +m[1] : r.status === 200 ? got : total;
        if (onProgress) onProgress(got, total || got);
        if (r.status === 200) break; // servidor mandou tudo de uma vez
      }
      if (!got || (total && got < total)) return null;
      const data = new Uint8Array(got);
      let off = 0;
      for (const p of parts) { data.set(p, off); off += p.length; }
      // O service worker responde "application/octet-stream"; o conteúdo é MP4 ("ftyp").
      if (!/^video\//.test(type)) type = "video/mp4";
      return { type, data };
    } catch (e) {
      return null;
    }
  }

  function grabStreamed(url, wait) {
    const id = Math.random().toString(36).slice(2);
    return new Promise((resolve) => {
      const done = (v) => { window.removeEventListener("message", onMsg); clearTimeout(t); resolve(v); };
      const onMsg = async (e) => {
        if (e.source !== window || !e.data || e.data.wav !== "mse" || e.data.id !== id) return;
        const b = e.data.blob;
        done(b && b.size ? { type: b.type || "video/mp4", data: new Uint8Array(await b.arrayBuffer()) } : null);
      };
      const t = setTimeout(() => done(null), Math.max(1000, wait));
      window.addEventListener("message", onMsg);
      window.postMessage({ wav: "mse-get", id, url }, "*");
    });
  }

  async function grabVideoByViewer(msgEl) {
    await waitMenusClosed();
    msgEl = liveMsg(msgEl);
    if (!msgEl) return null;
    const bubble = bubbleOf(msgEl);
    if (!videoButton(bubble)) return null;

    await closeViewer();
    await sleep(200);

    window.postMessage({ wav: "mute", on: true }, "*");
    // Desde já: o vídeo que abrir toca a 16× (mudo) até a extensão pegar o arquivo.
    window.postMessage({ wav: "fast-video" }, "*");
    let file = null;
    try {
      try { msgEl.scrollIntoView({ block: "center", behavior: "instant" }); } catch (e) {}
      await sleep(150);

      // Vídeo que ainda não foi baixado: o 1º clique só baixa na bolha, sem abrir
      // o visualizador. Espera o download terminar e clica de novo (no máx. 4 vezes).
      const click = () => {
        const b = videoButton(bubble);
        if (b) clickEl(b);
        lastClick = Date.now();
        clicks++;
      };
      let lastClick = 0;
      let clicks = 0;
      click();
      const start = Date.now();
      let fails = 0;
      while (Date.now() - start < VIDEO_WAIT) {
        if (currentAbortSignal && currentAbortSignal.aborted) break;
        await sleep(250);
        if (currentAbortSignal && currentAbortSignal.aborted) break;
        const box = viewer();
        if (!box) {
          if (!msgEl.isConnected) break;
          const b = videoButton(bubble);
          if (b && videoBusy(b)) continue; // baixando: espera
          if (Date.now() - lastClick > 3000) {
            if (clicks >= 4) break; // não abriu
            click();
          }
          continue;
        }
        const v = box.querySelector("video");
        if (!v) continue; // o mudo fica por conta do page-hook
        const src = v.currentSrc || v.src || "";
        if (!src) continue;
        if (/^https?:/.test(src) && new URL(src).origin === location.origin) {
          // Desde nov/2026 o WhatsApp serve o vídeo por /stream/video (service worker),
          // em pedaços ("206 parcial"). Pedindo os pedaços por faixa de bytes, o arquivo
          // inteiro chega em milissegundos, sem precisar assistir.
          file = await fetchRanges(src, (got, total) => bytes({ got, total }));
          if (file) break;
          if (++fails >= 3) break;
          continue;
        }
        if (src.startsWith("blob:") && v.readyState >= 1) {
          file = await fetchMedia(src, 2500);
          if (file && /^video\//.test(file.type) && file.data.length) break;
          // Não dá para ler o blob: é vídeo em streaming (MediaSource). Pede ao page-hook
          // os pedaços que o WhatsApp entregou ao player (ele acelera o vídeo a 16×).
          file = await grabStreamed(src, VIDEO_WAIT - (Date.now() - start));
          break;
        }
        // Nunca fica preso: vídeo acabou ou 20 s com o vídeo aberto sem arquivo -> desiste.
        if (v.ended || Date.now() - start > 20000) break;
      }
    } finally {
      window.postMessage({ wav: "mse-slow" }, "*"); // volta a 1× antes de fechar
      const v = viewer() && viewer().querySelector("video");
      if (v) try { v.pause(); } catch (e) {}
      window.postMessage({ wav: "mute", on: false }, "*");
      await closeViewer();
      await sleep(150);
    }
    return file;
  }

  // ---------- álbum: várias fotos/vídeos enviados de uma vez ----------
  // A bolha desenha no máximo 4 ("+20" por cima da última). As outras só existem
  // no visualizador, que mostra a posição ("5 de 23") e o botão Avançar. A extensão
  // abre o álbum, passa por todas, pega cada arquivo e fecha.
  const CELL_SEL = '[data-testid="media-album-grid-cell"]';
  const albumOf = (bubble, outside = () => true) => [...bubble.querySelectorAll('[data-testid="media-album"]')].filter(outside)[0] || null;

  // Quantas mídias o álbum tem e se tudo já está na própria bolha.
  function albumInfo(album) {
    const cells = [...album.querySelectorAll(CELL_SEL)];
    const over = album.querySelector('[data-testid="media-album-overflow-count-container"]');
    const extra = over ? parseInt((over.textContent.match(/\d+/) || ["0"])[0], 10) : 0;
    // "+20" fica por cima da 4ª célula e já conta com ela: 3 + 20 = 23.
    const total = extra ? cells.length - 1 + extra : cells.length;
    const complete = !extra && cells.every((c) => c.querySelector('img[src^="blob:"]') && !videoButton(c));
    return { total, complete };
  }

  // Posição no visualizador: "5 de 23" no fim da legenda.
  function albumPos(box) {
    const cap = box && box.querySelector('[data-testid="media-caption"]');
    const m = cap && cap.textContent.match(/(\d+)\s+(?:de|of)\s+(\d+)\s*$/i);
    return m ? { i: +m[1], n: +m[2] } : null;
  }
  const navButton = (box, dir) => {
    const label = dir === "next" ? /^(avançar|próxim[ao]|next)/i : /^(anterior|voltar|previous)/i;
    const icon = dir === "next" ? /chevron-right/ : /chevron-left/;
    const b = [...box.querySelectorAll('button, [role="button"]')].find(
      (x) => label.test(x.getAttribute("aria-label") || "") || iconNames(x).some((n) => icon.test(n))
    );
    return b && !b.disabled && b.getAttribute("aria-disabled") !== "true" ? b : null;
  };

  async function waitFor(fn, ms) {
    const end = Date.now() + ms;
    for (;;) {
      if (aborted()) return null;
      const v = fn();
      if (v) return v;
      if (Date.now() > end) return null;
      await sleep(60);
    }
  }

  // A mídia aberta agora. `last` é o endereço da anterior: enquanto a tela troca,
  // a legenda já pode ter avançado com a foto antiga ainda desenhada.
  async function grabSlide(pos, last, withVideo) {
    let asked = false;
    const start = Date.now();
    const found = await waitFor(() => {
      const box = viewer();
      const p = albumPos(box);
      if (!p || p.i !== pos) return null;
      const v = box.querySelector("video");
      const vsrc = v && (v.currentSrc || v.src);
      if (vsrc && vsrc !== last) return { role: "video", url: vsrc };
      const img = box.querySelector('[data-testid="media-image"] img[src^="blob:"]');
      if (!v && img && img.src !== last && img.complete && img.naturalWidth) return { role: "image", url: img.src };
      // Ainda não baixada: pede para baixar uma vez.
      if (!asked && Date.now() - start > 1500) {
        const area = box.querySelector('[data-testid="media-url-provider"]');
        const dl = area && area.querySelector(DOWNLOAD_SEL);
        if (dl) { asked = true; clickEl(dl.closest('button, [role="button"]') || dl); }
      }
      return null;
    }, 30000);
    if (!found) return null;
    if (found.role === "image") return { ...found, file: await fetchMedia(found.url) };
    if (!withVideo) return { ...found, file: null, skipped: true };
    window.postMessage({ wav: "fast-video" }, "*");
    let file = null;
    try {
      if (/^https?:/.test(found.url) && new URL(found.url).origin === location.origin) {
        for (let t = 0; t < 3 && !file && !aborted(); t++) file = await fetchRanges(found.url);
      } else if (found.url.startsWith("blob:")) {
        file = await fetchMedia(found.url, 2500);
        if (!file || !/^video\//.test(file.type) || !file.data.length) file = await grabStreamed(found.url, VIDEO_WAIT);
      }
    } finally {
      window.postMessage({ wav: "mse-slow" }, "*");
    }
    return { ...found, file };
  }

  async function grabAlbumByViewer(msgEl, withVideo, step) {
    await waitMenusClosed();
    await closeViewer();
    const out = [];
    if (aborted()) return out;
    // Um vídeo do álbum começa a tocar sozinho quando aparece.
    window.postMessage({ wav: "mute", on: true }, "*");
    try {
      let el = liveMsg(msgEl);
      if (!el) return out;
      try { el.scrollIntoView({ block: "center", behavior: "instant" }); } catch (e) {}
      await sleep(150);
      // Mídia não baixada: o 1º clique pode só baixar. Clica de novo, no máx. 4 vezes.
      let pos = null;
      for (let t = 0; t < 4 && !pos && !aborted(); t++) {
        el = liveMsg(msgEl);
        const cell = el && el.querySelector(CELL_SEL);
        if (!cell) break;
        if (!viewer()) clickEl(cell.querySelector('[role="button"], button') || cell);
        pos = await waitFor(() => albumPos(viewer()), 4000);
      }
      if (!pos) {
        if (!aborted()) log("erro", "o álbum não abriu no visualizador");
        return out;
      }
      // Abriu no meio: volta até a primeira.
      while (pos && pos.i > 1) {
        const b = navButton(viewer(), "prev");
        if (!b) break;
        const want = pos.i - 1;
        clickEl(b);
        pos = await waitFor(() => { const p = albumPos(viewer()); return p && p.i === want ? p : null; }, 4000);
      }
      const total = pos ? pos.n : 0;
      let last = null;
      for (let i = pos ? pos.i : 1; i <= total && !aborted(); i++) {
        step(i, total);
        const got = await grabSlide(i, last, withVideo);
        if (aborted()) break;
        if (got) last = got.url;
        if (!got || (!got.file && !got.skipped)) log("erro", `álbum: não consegui pegar a mídia ${i} de ${total}`);
        out.push({ role: got ? got.role : "image", file: got && got.file, skipped: !!(got && got.skipped) });
        if (i === total) break;
        const next = viewer() && navButton(viewer(), "next");
        if (!next) { log("erro", `álbum: parou em ${i} de ${total}`); break; }
        clickEl(next);
        if (!(await waitFor(() => { const p = albumPos(viewer()); return p && p.i === i + 1; }, 5000))) {
          if (!aborted()) log("erro", `álbum: não avançou depois de ${i} de ${total}`);
          break;
        }
      }
    } finally {
      await closeViewer();
      window.postMessage({ wav: "mute", on: false }, "*");
      await sleep(150);
    }
    return out;
  }

  // Cada foto do álbum é uma mensagem própria: pega uma a uma pelo baixador.
  // Se a lista vier incompleta, ou o WhatsApp tiver mudado, abre o visualizador.
  async function grabAlbumNow(msgEl, withVideo, total, step) {
    const list = await ask({ wav: "media-album", msgId: idOf(msgEl) }, "media-album-got", { timeout: 4000 });
    const items = (list && list.items) || [];
    if (items.length < total && !W.selecting) return grabAlbumByViewer(msgEl, withVideo, step);
    const out = [];
    for (const [i, it] of items.entries()) {
      if (aborted()) break;
      step(i + 1, items.length);
      if (it.role === "video" && !withVideo) { out.push({ role: "video", file: null, skipped: true }); continue; }
      const r = await grabDirect(it.id);
      if (r.reason === "unavailable" && !W.selecting) return grabAlbumByViewer(msgEl, withVideo, step);
      out.push({ role: it.role, file: r.file || null, reason: r.reason });
    }
    return out;
  }

  const albumJobs = new Map();
  W.grabAlbum = (msgEl, withVideo, total, thumb) =>
    enqueue(albumJobs, idOf(msgEl), msgEl, { kind: "album", thumb, total }, () =>
      grabAlbumNow(msgEl, withVideo, total, (i, n) => notify("onAlbumStep", i, n))
    ).then((r) => r || []);

  // Resolve quando não houver mais arquivo na fila (para só então devolver o som).
  W.playerIdle = () => playerQueue;

  W.grabVideo = (msgEl, thumb) =>
    enqueue(videoJobs, idOf(msgEl), msgEl, { kind: "video", thumb }, async () => {
      const r = await grabDirect(idOf(msgEl));
      if (r.file) return r.file;
      return orPlanB(r, () => grabVideoByViewer(msgEl));
    });

  // Miniatura do vídeo: agora vem como background-image (data:) dentro da bolha.
  function videoThumbUrl(bubble) {
    const btn = videoButton(bubble);
    if (!btn) return null;
    for (const d of btn.querySelectorAll("div")) {
      const bg = d.style.backgroundImage || getComputedStyle(d).backgroundImage || "";
      const m = bg.match(/url\(["']?(data:image\/[^"')]+|blob:[^"')]+)["']?\)/);
      if (m) return m[1];
    }
    return null;
  }

  // Captura agora (enquanto o elemento está na tela).
  // opts.media: baixar imagens; opts.audio: dar play mudo para pegar o áudio;
  // opts.video: abrir o vídeo (mudo) no visualizador para pegar o arquivo.
  // opts.album: abrir o álbum no visualizador para pegar todas as fotos (e os vídeos, com opts.video).
  // O botão/texto de transcrição (.wav-tr) mora dentro da bolha do áudio. Para
  // não confundir a leitura (texto com "áudio", horários "12:30"…), ele sai da
  // bolha durante a captura e volta logo depois, no mesmo instante.
  function withoutOurs(msgEl, fn) {
    const ours = [...msgEl.querySelectorAll(".wav-tr")].map((n) => [n, n.parentNode, n.nextSibling]);
    ours.forEach(([n]) => n.remove());
    try {
      return fn();
    } finally {
      ours.forEach(([n, parent, next]) => { try { parent.insertBefore(n, next && next.parentNode === parent ? next : null); } catch (e) {} });
    }
  }

  W.liveMsg = liveMsg;

  // É uma mensagem de áudio dela mesma (não uma resposta que cita um áudio)?
  W.isAudioMsg = function isAudioMsg(msgEl) {
    return withoutOurs(msgEl, () => {
      const bubble = bubbleOf(msgEl);
      const quoted = quotedContainer(bubble);
      const outside = (n) => !quoted || !quoted.contains(n);
      if (detectKind(bubble, [], outside) !== "audio") return false;
      // Precisa ter o próprio play/pausa/baixar fora da citação.
      return [...bubble.querySelectorAll(`${PLAY_SEL}, [aria-label*="Pausar" i], [aria-label*="Pause" i], ${DOWNLOAD_SEL}`)].some(outside);
    });
  };

  // Foto que precisou ser baixada: pode ter sobrado só a prévia (fellBack).
  const asImage = (job) =>
    job.then((r) => ({ role: "image", file: (r && r.file) || null, preview: !!(r && r.preview), fellBack: !!(r && r.preview), reason: r && r.failed }));

  // Cada arquivo pedido vira { role, file, reason }: reason explica o que não veio.
  const asMedia = (role, job, extra = {}) =>
    job.then((r) => ({ role, file: r && !r.failed ? r : null, reason: r && r.failed, ...extra }));

  // Modo de seleção: a mensagem é lida ao ser marcada, e os arquivos só na hora de
  // exportar. Funciona mesmo que ela já tenha saído da tela (vai pelo data-id).
  W.completeMedia = function completeMedia(it, { audio, video, docs }) {
    const had = it.media;
    let more = null;
    if (it.kind === "audio" && audio) { it.audioTried = true; more = asMedia("audio", W.grabAudio(it.el)); }
    else if (it.kind === "video" && video) { it.videoTried = true; more = asMedia("video", W.grabVideo(it.el)); }
    else if (it.kind === "document" && docs) { it.docTried = true; more = asMedia("document", W.grabDocument(it.el, it.document), { name: it.document }); }
    else if (it.pendingImage) { it.imageTried = true; more = asImage(W.grabPendingImage(it.el, it.pendingImage.fallback)); }
    else if (it.album) {
      const ok = (l) => l.filter((m) => m.file || m.skipped).length;
      it.media = Promise.all([had, W.grabAlbum(it.el, video, it.album)]).then(([a, b]) => (ok(b) >= ok(a) ? b : a));
      return it.media;
    }
    if (more) it.media = Promise.all([had, more]).then(([a, b]) => [...a, b]);
    return it.media;
  };

  W.capture = function capture(msgEl, opts = {}) {
    return withoutOurs(msgEl, () => captureRaw(msgEl, opts));
  };

  function captureRaw(msgEl, opts = {}) {
    // opts.pending false: foto ainda não baixada fica para depois (completeMedia).
    const { media = true, audio = false, video = false, album = false, docs = false, pending = true } = opts;
    const id = msgEl.getAttribute("data-id") || "";
    const bubble = bubbleOf(msgEl);
    const quoted = quotedContainer(bubble);
    const outside = (n) => !quoted || !quoted.contains(n);

    const copyable = [...bubble.querySelectorAll("[data-pre-plain-text]")].filter(outside)[0];
    const meta = parsePrePlain(copyable && copyable.getAttribute("data-pre-plain-text"));

    const textEls = [...bubble.querySelectorAll("span.selectable-text")].filter(outside);
    const text = textEls.map(nodeToMarkdown).join("\n").trim();

    let quotedText = null;
    if (quoted) {
      const qt = quoted.querySelector(".quoted-mention");
      const qa = [...quoted.querySelectorAll('span[dir="auto"]')].find((s) => !qt || !qt.contains(s));
      quotedText = { author: qa ? qa.textContent.trim() : null, text: qt ? qt.textContent.trim() : quoted.innerText.trim() };
    }

    const allImgs = [...bubble.querySelectorAll("img")].filter(
      (img) => outside(img) && !img.closest(".selectable-text") && !/^https?:/.test(img.src)
    );
    const blobImgs = allImgs.filter((img) => img.src.startsWith("blob:"));
    const images = blobImgs.length ? blobImgs : allImgs.filter((img) => img.src.startsWith("data:image") && (img.naturalWidth || 0) >= 200);
    let kind = detectKind(bubble, images, outside);
    const albumEl = albumOf(bubble, outside);
    const albumData = albumEl ? albumInfo(albumEl) : null;
    if (albumData) kind = "image"; // pode misturar fotos e vídeos: cada arquivo sabe o que é
    // Foto ainda não baixada: só tem o botão "⬇ 99 KB" (e talvez uma prévia borrada).
    const pendingImage =
      !albumData && kind !== "video" && kind !== "audio" && kind !== "document" && !blobImgs.length && !!W.pendingDownloadButton(bubble, outside);
    if (pendingImage) kind = "image";
    const grabVideo = media && video && kind === "video";

    const mediaUrls = [];
    bubble.querySelectorAll("video[src], video source[src]").forEach((v) => {
      if (/^blob:/.test(v.src)) mediaUrls.push({ url: v.src, role: "video" });
    });
    images.forEach((img) =>
      mediaUrls.push({ url: img.src, role: kind === "video" ? "video-thumb" : "image", preview: img.src.startsWith("data:") })
    );
    if (kind === "video" && !images.length) {
      const thumb = videoThumbUrl(bubble);
      if (thumb) mediaUrls.push({ url: thumb, role: "video-thumb", preview: thumb.startsWith("data:") });
    }

    const time = (meta && meta.time) || findTime(bubble);
    let duration = null;
    if (kind === "audio" || kind === "video") {
      const d = [...bubble.querySelectorAll("span, div")].find(
        (x) => !x.children.length && /^\d{1,2}:\d{2}$/.test(x.textContent.trim()) && x.textContent.trim() !== time
      );
      duration = d ? d.textContent.trim() : null;
    }

    const outgoing = isOutgoing(msgEl, bubble);
    const date = meta && meta.date;
    const parsedDay = date ? W.parseDay(date) : null;
    const day = parsedDay ? W.dayKey(parsedDay) : null;

    const visible = () => Promise.all(mediaUrls.map(async (m) => ({ ...m, file: await fetchMedia(m.url) })));
    const tasks = [];
    if (media && albumData && album && !albumData.complete) {
      // Se o visualizador trouxer menos do que a bolha já mostra, fica com o da bolha.
      const shown = visible();
      tasks.push(
        W.grabAlbum(msgEl, video, albumData.total, (images[0] || {}).src).then(async (list) => {
          const fromBubble = await shown;
          const ok = (l) => l.filter((m) => m.file || m.skipped).length;
          return ok(list) >= ok(fromBubble) ? list : fromBubble;
        })
      );
    } else if (media && !pendingImage) tasks.push(visible());
    const fallback = pendingImage ? (mediaUrls.find((m) => m.role === "image") || {}).url || null : null;
    if (media && pendingImage && pending) tasks.push(asImage(W.grabPendingImage(msgEl, fallback)));
    const take = (role, job, extra) => tasks.push(asMedia(role, job, extra));
    if (media && audio && kind === "audio") take("audio", W.grabAudio(msgEl));
    if (grabVideo) take("video", W.grabVideo(msgEl, (mediaUrls.find((m) => m.role === "video-thumb") || {}).url));
    const docEl = kind === "document" ? documentEl(bubble, outside) || bubble : null;
    const docName = docEl ? W.documentName(docEl.getAttribute("title") || (bubble.querySelector("[title]") || {}).title) : null;
    if (media && docs && kind === "document") {
      const size = [...bubble.querySelectorAll("[title]")].map((n) => n.title).find((t) => SIZE_RE.test(t));
      take("document", W.grabDocument(msgEl, docName, size), { name: docName });
    }

    const fwd = bubble.querySelector('[data-testid="forwarded-header"]');
    const forwarded = fwd ? (/frequ|many times/i.test(fwd.textContent) ? "encaminhada com frequência" : "encaminhada") : null;

    return {
      id,
      forwarded,
      seq: captureSeq++,
      el: msgEl,
      outgoing,
      author: outgoing ? "Você" : (meta && meta.author) || findAuthor(bubble),
      date: date || null,
      day,
      time: time || null,
      ts: W.toTimestamp(day, time),
      kind,
      text,
      quoted: quotedText,
      document: docName,
      duration,
      audioTried: media && audio && kind === "audio",
      videoTried: grabVideo,
      docTried: media && docs && kind === "document",
      imageTried: media && kind === "image" && !albumData && (!pendingImage || pending),
      pendingImage: pendingImage && !(media && pending) ? { fallback } : null,
      blobCount: blobImgs.length,
      album: albumData ? albumData.total : null,
      media: Promise.all(tasks).then((list) => list.flat()),
      transcript: (W.transcripts && W.transcripts.get(id)) || null,
    };
  }

  // Ordem: a do coletor (order) quando existe; senão por horário, com o
  // horário "herdado" da mensagem anterior para quem não tem, e desempate estável.
  W.sortItems = function sortItems(items) {
    if (items.every((i) => i.order != null)) return [...items].sort((a, b) => a.order - b.order);
    let last = -Infinity;
    const keyed = [...items].sort((a, b) => a.seq - b.seq).map((it) => {
      if (it.ts != null) last = it.ts;
      return { it, k: it.ts != null ? it.ts : last };
    });
    return keyed
      .sort((a, b) => {
        if (a.k !== b.k) return a.k - b.k;
        if (a.it.el.isConnected && b.it.el.isConnected && a.it.el !== b.it.el)
          return a.it.el.compareDocumentPosition(b.it.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
        return a.it.seq - b.it.seq;
      })
      .map((x) => x.it);
  };
})();
