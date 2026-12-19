// Roda no contexto da página (world: MAIN), antes do WhatsApp carregar.
// Faz duas coisas: quando a extensão "arma" a captura e dá play num áudio,
// pega o arquivo que o próprio WhatsApp carregou (blob:) e devolve para a
// extensão; e, enquanto a exportação roda, deixa todo áudio/vídeo mudo.
// Não chama nada interno do WhatsApp.
(() => {
  if (window.__wavHook) return;
  window.__wavHook = true;

  let armed = null; // id da captura em andamento
  let lastEl = null;
  // O que a página fez desde o "arm" (para o registro, se a captura falhar).
  let armInfo = null;
  const diag = (level, msg, data) => { try { window.postMessage({ wav: "diag", level, msg, data }, "*"); } catch (e) {} };
  const scheme = (url) => (typeof url === "string" && url ? url.split(":")[0] : "vazio");

  // ---------- mudo durante a exportação ----------
  // Enquanto muteAll vale, todo <audio>/<video> fica mudo de verdade, mas o
  // WhatsApp continua "vendo" o valor que ele mesmo pediu (wanted). No fim, cada
  // elemento volta exatamente ao que o WhatsApp quer — não a um "false" genérico.
  const mutedDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "muted");
  const rawMuted = (el) => mutedDesc.get.call(el);
  const setRawMuted = (el, v) => mutedDesc.set.call(el, v);

  let muteAll = false;
  let muteDepth = 0;
  let lastBeat = 0;
  const touched = new Map(); // el -> { muted: valor antes do mudo, playing: tocava antes? }
  const wanted = new WeakMap(); // el -> muted que o WhatsApp pediu durante o mudo
  const seen = new Set(); // WeakRef de todo elemento de mídia visto (inclusive fora do DOM)

  const remember = (el) => {
    if (!(el instanceof HTMLMediaElement)) return;
    if (seen.size > 500) for (const r of seen) if (!r.deref()) seen.delete(r);
    for (const r of seen) if (r.deref() === el) return;
    seen.add(new WeakRef(el));
  };

  const hush = (el, playingBefore = false) => {
    if (!muteAll || !(el instanceof HTMLMediaElement)) return;
    try {
      if (!touched.has(el)) touched.set(el, { muted: rawMuted(el), playing: playingBefore && !el.paused });
      if (!rawMuted(el)) setRawMuted(el, true);
    } catch (e) {}
  };

  Object.defineProperty(HTMLMediaElement.prototype, "muted", {
    configurable: true,
    enumerable: mutedDesc.enumerable,
    get() {
      if (muteAll && wanted.has(this)) return wanted.get(this);
      return rawMuted(this);
    },
    set(v) {
      if (muteAll) {
        hush(this);
        wanted.set(this, !!v); // o WhatsApp acha que mudou; o som continua desligado
        return;
      }
      return setRawMuted(this, v);
    },
  });

  // Pega também o vídeo que começa sozinho (autoplay / <source>), sem passar por src ou play().
  ["loadstart", "play", "playing"].forEach((type) =>
    window.addEventListener(type, (e) => { remember(e.target); hush(e.target); }, true)
  );
  // O "volumechange" que o mudo forçado provoca não chega ao WhatsApp, para ele
  // não gravar "mudo" como preferência do player.
  window.addEventListener("volumechange", (e) => { if (muteAll) e.stopImmediatePropagation(); }, true);
  // Idem para a velocidade 16× usada na captura de vídeo (o player tem botão "1×").
  window.addEventListener("ratechange", (e) => { if (fastMode || fastEls.has(e.target)) e.stopImmediatePropagation(); }, true);

  // ---------- vídeo em streaming (MediaSource) ----------
  // Alguns vídeos o WhatsApp não baixa inteiro: ele toca por streaming e só busca o
  // próximo pedaço conforme o vídeo avança. Aí não existe arquivo pronto até o vídeo
  // ter tocado todo. Durante a exportação, a extensão guarda os pedaços que o
  // WhatsApp entrega ao player e acelera o vídeo (16×, mudo) para eles chegarem logo.
  const fastEls = new Set();

  // ---------- vídeo acelerado durante a captura ----------
  // Enquanto a extensão abre um vídeo para pegar o arquivo, todo vídeo que tocar vai
  // a 16× (máximo do Chrome; mudo). Se o WhatsApp só entrega o arquivo depois de o
  // vídeo tocar todo, isso termina 16 vezes mais rápido. O arquivo exportado não muda:
  // a velocidade é só da reprodução. O WhatsApp continua "vendo" a velocidade dele.
  const FAST = 16;
  let fastMode = false;
  const rateDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "playbackRate");
  const rateWanted = new WeakMap();
  const speedUp = (el) => {
    if (!fastMode || !(el instanceof HTMLVideoElement)) return;
    try {
      if (!rateWanted.has(el)) rateWanted.set(el, rateDesc.get.call(el));
      fastEls.add(el);
      if (rateDesc.get.call(el) !== FAST) rateDesc.set.call(el, FAST);
    } catch (e) {}
  };
  Object.defineProperty(HTMLMediaElement.prototype, "playbackRate", {
    configurable: true,
    enumerable: rateDesc.enumerable,
    get() {
      if (fastEls.has(this) && rateWanted.has(this)) return rateWanted.get(this);
      return rateDesc.get.call(this);
    },
    set(v) {
      if (fastMode && this instanceof HTMLVideoElement) {
        rateWanted.set(this, v); // o WhatsApp acha que mudou (ex.: aplica o "1×" dele)
        return speedUp(this);
      }
      return rateDesc.set.call(this, v);
    },
  });
  ["loadstart", "loadedmetadata", "play", "playing"].forEach((type) =>
    window.addEventListener(type, (e) => speedUp(e.target), true)
  );
  const mseByUrl = new Map(); // blob: URL -> { chunks, types, ended }
  const mseUrls = new Set(); // todo blob: URL que é MediaSource (para o registro)
  const recByMs = new WeakMap();
  const recBySb = new WeakMap();
  if (typeof MediaSource !== "undefined") {
    const origCreate = URL.createObjectURL;
    URL.createObjectURL = function (obj) {
      const url = origCreate.apply(this, arguments);
      try {
        if (obj instanceof MediaSource) {
          mseUrls.add(url);
          if (mseUrls.size > 50) mseUrls.delete(mseUrls.values().next().value);
        }
        if (muteAll && obj instanceof MediaSource) {
          const rec = { chunks: [], types: [], ended: false };
          recByMs.set(obj, rec);
          mseByUrl.set(url, rec);
          obj.addEventListener("sourceended", () => { rec.ended = true; });
        }
      } catch (e) {}
      return url;
    };
    const origAdd = MediaSource.prototype.addSourceBuffer;
    MediaSource.prototype.addSourceBuffer = function (type) {
      const sb = origAdd.apply(this, arguments);
      try {
        const rec = recByMs.get(this);
        if (rec) { rec.types.push(String(type)); recBySb.set(sb, rec); }
      } catch (e) {}
      return sb;
    };
    const origAppend = SourceBuffer.prototype.appendBuffer;
    SourceBuffer.prototype.appendBuffer = function (data) {
      try {
        const rec = recBySb.get(this);
        if (rec) {
          const u8 = data instanceof ArrayBuffer
            ? new Uint8Array(data.slice(0))
            : new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
          rec.chunks.push(u8);
        }
      } catch (e) {}
      return origAppend.apply(this, arguments);
    };
  }

  // Terminou de chegar? (o WhatsApp encerrou o stream, ou o buffer cobre o vídeo todo)
  function mseDone(rec, el) {
    if (rec.ended) return true;
    if (!el || !isFinite(el.duration) || !el.buffered.length) return false;
    // Um trecho só, do começo ao fim: pular para o fim não pode deixar buraco no meio.
    const b = el.buffered;
    return b.length === 1 && b.start(0) <= 0.3 && b.end(0) >= el.duration - 0.3;
  }

  function mseGet(id, url) {
    const rec = mseByUrl.get(url);
    const el = [...document.querySelectorAll("video")].find((v) => v.currentSrc === url || v.src === url);
    // Um SourceBuffer só (vídeo e áudio juntos) dá um .mp4 que toca; separados, não.
    if (!rec || rec.types.length !== 1) return window.postMessage({ wav: "mse", id, blob: null, reason: "no-mse" }, "*");
    if (el) {
      fastMode = true;
      speedUp(el);
      try { if (el.paused) el.play().catch(() => {}); } catch (e) {}
    }
    const t0 = Date.now();
    const tick = () => {
      if (mseDone(rec, el)) {
        const type = rec.types[0].split(";")[0].trim() || "video/mp4";
        return window.postMessage({ wav: "mse", id, blob: new Blob(rec.chunks, { type }) }, "*");
      }
      if (Date.now() - t0 > 85000) return window.postMessage({ wav: "mse", id, blob: null, reason: "timeout" }, "*");
      setTimeout(tick, 200);
    };
    tick();
  }

  function slowDown() {
    fastMode = false;
    fastEls.forEach((el) => {
      try { rateDesc.set.call(el, rateWanted.has(el) ? rateWanted.get(el) : 1); } catch (e) {}
      rateWanted.delete(el);
    });
    fastEls.clear();
  }

  function startMute() {
    muteAll = true;
    const els = new Set(document.querySelectorAll("audio, video"));
    for (const r of seen) { const el = r.deref(); if (el) els.add(el); }
    els.forEach((el) => hush(el, true));
  }

  function endMute() {
    muteAll = false;
    slowDown();
    mseByUrl.clear(); // solta os pedaços de vídeo guardados
    touched.forEach((before, el) => {
      try {
        const target = wanted.has(el) ? wanted.get(el) : before.muted;
        // Se ia voltar a ter som e não estava tocando antes da exportação (foi a
        // extensão que deu play), pausa antes, para não sair barulho.
        if (!target && !before.playing) el.pause();
        setRawMuted(el, target);
      } catch (err) {}
      wanted.delete(el);
    });
    touched.clear();
  }

  // Se a extensão morrer no meio (recarregada/atualizada), o "desligar" nunca chega.
  // Sem sinal de vida por 2 min, o mudo se desfaz sozinho.
  setInterval(() => {
    if (muteAll && Date.now() - lastBeat > 120000) {
      muteDepth = 0;
      endMute();
    }
  }, 15000);

  // Tipo do arquivo pelos primeiros bytes (o blob pode vir sem tipo).
  function sniff(u8, fallback) {
    const at = (i, str) => [...str].every((c, k) => u8[i + k] === c.charCodeAt(0));
    if (at(0, "OggS")) return "audio/ogg";
    if (at(4, "ftyp")) return "audio/mp4";
    if (u8[0] === 0x1a && u8[1] === 0x45 && u8[2] === 0xdf && u8[3] === 0xa3) return "audio/webm";
    if (at(0, "ID3") || (u8[0] === 0xff && (u8[1] & 0xe0) === 0xe0)) return "audio/mpeg";
    if (at(0, "RIFF")) return "audio/wav";
    return fallback || "audio/ogg";
  }

  function send(id, blob, how) {
    diag("info", `áudio pego (${how})`, { tipo: blob && blob.type, bytes: blob && blob.size });
    window.postMessage({ wav: "audio", id, blob }, "*");
  }
  function fail(id, msg, data) {
    diag("erro", msg, data);
    window.postMessage({ wav: "audio", id, blob: null }, "*");
  }

  function deliver(el, url, how) {
    if (!armed || !(el instanceof HTMLMediaElement)) return;
    if (typeof url !== "string" || !url) {
      // O play veio antes do endereço: espera o elemento começar a carregar.
      if (!el.__wavWait) {
        el.__wavWait = true;
        const retry = () => { el.__wavWait = false; deliver(el, el.currentSrc || el.src, `${how}+loadstart`); };
        el.addEventListener("loadstart", retry, { once: true });
        el.addEventListener("loadedmetadata", retry, { once: true });
      }
      return;
    }
    const id = armed;
    armed = null;
    lastEl = el;
    if (muteAll) hush(el);
    else try { setRawMuted(el, true); } catch (e) {}

    const rec = mseByUrl.get(url);
    if (rec) return deliverMse(id, el, rec, how);
    if (mseUrls.has(url)) return fail(id, "o áudio toca por streaming (MediaSource) e começou antes da gravação", { how });
    if (!/^(blob|data|https?):/.test(url)) return fail(id, "endereço de áudio de tipo desconhecido", { how, esquema: scheme(url) });
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.blob();
      })
      .then(async (blob) => {
        if (!blob.size) throw new Error("arquivo vazio");
        if (!blob.type || /octet/.test(blob.type)) {
          const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
          blob = new Blob([blob], { type: sniff(head) });
        }
        send(id, blob, how);
      })
      .catch((err) => fail(id, "não deu para ler o arquivo do áudio", { how, esquema: scheme(url), erro: String((err && err.message) || err) }));
  }

  // Áudio em streaming: guarda os pedaços que o WhatsApp entrega ao player e
  // acelera (16×, mudo) até o áudio todo ter chegado.
  function deliverMse(id, el, rec, how) {
    if (rec.types.length > 1) return fail(id, "áudio em streaming com várias trilhas", { how, tipos: rec.types });
    window.postMessage({ wav: "audio-wait", id }, "*"); // avisa a extensão para esperar mais
    try {
      if (!rateWanted.has(el)) rateWanted.set(el, rateDesc.get.call(el));
      fastEls.add(el);
      rateDesc.set.call(el, FAST);
    } catch (e) {}
    const t0 = Date.now();
    const tick = () => {
      if (rec.types.length && mseDone(rec, el)) {
        const type = rec.types[0].split(";")[0].trim() || "audio/ogg";
        return send(id, new Blob(rec.chunks, { type }), `${how}, streaming`);
      }
      if (Date.now() - t0 > 85000) return fail(id, "áudio em streaming não terminou de chegar em 85 s", { how, pedacos: rec.chunks.length });
      setTimeout(tick, 200);
    };
    tick();
  }

  // Alguns jeitos de tocar não usam <audio>: decodificam o arquivo (Web Audio).
  // O que entra no decodeAudioData é o próprio arquivo (ogg/opus).
  const AC = window.BaseAudioContext || window.AudioContext;
  if (AC && AC.prototype.decodeAudioData) {
    const origDecode = AC.prototype.decodeAudioData;
    AC.prototype.decodeAudioData = function (buf) {
      try {
        if (armInfo) armInfo.decodes++;
        if (armed && buf instanceof ArrayBuffer && buf.byteLength > 1000) {
          const id = armed;
          armed = null;
          const copy = buf.slice(0); // o decode "consome" o buffer original
          send(id, new Blob([copy], { type: sniff(new Uint8Array(copy, 0, 16)) }), "decodeAudioData");
        }
      } catch (e) {}
      return origDecode.apply(this, arguments);
    };
  }

  const desc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "src");
  Object.defineProperty(HTMLMediaElement.prototype, "src", {
    configurable: true,
    enumerable: desc.enumerable,
    get: desc.get,
    set(v) {
      remember(this);
      hush(this);
      const r = desc.set.call(this, v);
      try {
        if (armInfo) armInfo.srcs.push(scheme(String(v)));
        deliver(this, String(v), "src");
      } catch (e) {}
      return r;
    },
  });

  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    try {
      remember(this);
      hush(this);
      speedUp(this);
      if (armInfo) armInfo.plays.push(`${this.tagName.toLowerCase()}:${scheme(this.currentSrc || this.src)}`);
      if (armed) {
        // `currentSrc` só muda depois: no play ele ainda é o do áudio ANTERIOR. Vale o
        // `src`. E, se o WhatsApp deu play antes de trocar o arquivo, espera a troca
        // (que passa pelo setter de src); sem troca, é o mesmo áudio de novo.
        const id = armed;
        const now = () => desc.get.call(this) || this.currentSrc;
        if (!now()) deliver(this, "", "play");
        else setTimeout(() => { if (armed === id) deliver(this, now(), "play"); }, 500);
      }
    } catch (e) {}
    return origPlay.apply(this, arguments);
  };

  // ---------- documento (ex.: foto enviada como arquivo .HEIC) ----------
  // O WhatsApp salva documento criando um <a download href="blob:…"> e clicando
  // nele. Com a captura armada, a extensão fica com o arquivo e o Chrome não
  // salva nada na pasta Downloads.
  let docArmed = null;
  function takeDoc(a) {
    const href = a.href || "";
    if (!docArmed || !a.hasAttribute("download") || !/^(blob|data):/.test(href)) return false;
    const id = docArmed;
    docArmed = null;
    const name = a.getAttribute("download") || "";
    fetch(href)
      .then((r) => r.blob())
      .then((blob) => {
        diag("info", "documento pego", { tipo: blob.type, bytes: blob.size });
        window.postMessage({ wav: "doc", id, blob, name }, "*");
      })
      .catch((err) => {
        diag("erro", "não deu para ler o documento", { erro: String((err && err.message) || err) });
        window.postMessage({ wav: "doc", id, blob: null, name }, "*");
      });
    return true;
  }
  const origAClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    try { if (takeDoc(this)) return; } catch (e) {}
    return origAClick.apply(this, arguments);
  };
  const origDispatch = EventTarget.prototype.dispatchEvent;
  EventTarget.prototype.dispatchEvent = function (ev) {
    try {
      if (docArmed && this instanceof HTMLAnchorElement && ev && ev.type === "click" && takeDoc(this)) return false;
    } catch (e) {}
    return origDispatch.apply(this, arguments);
  };
  window.addEventListener("click", (e) => {
    const a = docArmed && e.target && e.target.closest ? e.target.closest("a[download]") : null;
    if (a && takeDoc(a)) e.preventDefault();
  }, true);

  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || typeof e.data.wav !== "string") return;
    if (e.data.wav === "arm") {
      armed = e.data.id;
      armInfo = { plays: [], srcs: [], decodes: 0 };
    }
    if (e.data.wav === "mute-beat") lastBeat = Date.now();
    if (e.data.wav === "doc-arm") docArmed = e.data.id;
    if (e.data.wav === "doc-disarm") docArmed = null;
    if (e.data.wav === "mse-get") mseGet(e.data.id, e.data.url);
    if (e.data.wav === "mse-slow") slowDown();
    if (e.data.wav === "fast-video") {
      fastMode = true;
      document.querySelectorAll("video").forEach(speedUp);
    }
    if (e.data.wav === "mute") {
      lastBeat = Date.now();
      // Contador: a exportação inteira liga o mudo, e cada vídeo também liga/desliga
      // por dentro. O som só volta quando todos desligarem.
      muteDepth = e.data.reset ? 0 : Math.max(0, muteDepth + (e.data.on ? 1 : -1));
      if (muteDepth > 0 && !muteAll) startMute();
      if (muteDepth === 0 && muteAll) endMute();
    }
    if (e.data.wav === "disarm") {
      // Ainda armado = o clique no play não fez a página carregar áudio nenhum.
      if (armed && armInfo) {
        diag("erro", "o play não entregou nenhum arquivo de áudio", {
          plays: armInfo.plays.slice(0, 5),
          srcs: armInfo.srcs.slice(0, 5),
          decodes: armInfo.decodes,
          audiosNaPagina: document.querySelectorAll("audio").length,
        });
      }
      armInfo = null;
      armed = null;
      const el = lastEl;
      lastEl = null;
      if (el) {
        try { el.pause(); } catch (err) {}
        if (fastEls.has(el) && !fastMode) {
          try { rateDesc.set.call(el, rateWanted.has(el) ? rateWanted.get(el) : 1); } catch (err) {}
          rateWanted.delete(el);
          fastEls.delete(el);
        }
        // Com o mudo da exportação ligado, quem devolve o som é o endMute.
        if (!muteAll) setTimeout(() => { if (!muteAll) try { setRawMuted(el, false); } catch (err) {} }, 300);
      }
    }
  });
})();
