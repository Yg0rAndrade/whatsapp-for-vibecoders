// Interface. Regra de ouro: NÃO inserir nada dentro dos menus do WhatsApp
// (são React e decidem a ação pela posição do item — inserir lá fazia clicar
// em "Conversar com…" e sair do grupo). Tudo nosso flutua por cima, no <body>.
// Visual: padrão do WhatsApp Web (claro e escuro), ver DESIGN.md.
(() => {
  const W = window.WAV;
  const selected = new Map(); // data-id -> item capturado (modo seleção)
  // Preferências salvas (as mesmas do menu da extensão na barra do Chrome).
  // trExport: transcrever os áudios (Groq) antes de montar o arquivo. Começa desligado.
  const DEFAULTS = { audio: true, video: true, docs: true, trExport: false };
  const prefs = { ...DEFAULTS };
  const savePrefs = () => { try { chrome.storage.sync.set({ ...prefs }); } catch (e) {} };
  let groqKey = false; // a transcrição só funciona com a chave salva no menu
  // Transcrever na exportação manda muitos áudios de uma vez para o Groq: só depois de
  // a pessoa ler o aviso e concordar (uma vez por navegador; o menu da barra usa o mesmo).
  let trConsent = false;
  const canTranscribe = () => prefs.trExport && groqKey && trConsent;
  try {
    chrome.storage.sync.get(DEFAULTS, (v) => Object.assign(prefs, v));
    chrome.storage.local.get({ groqKey: "", trConsent: false }, (v) => { groqKey = !!v.groqKey; trConsent = !!v.trConsent; });
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === "sync") for (const k of Object.keys(DEFAULTS)) if (ch[k]) prefs[k] = ch[k].newValue ?? DEFAULTS[k];
      if (area === "local" && ch.groqKey) groqKey = !!ch.groqKey.newValue;
      if (area === "local" && ch.trConsent) trConsent = !!ch.trConsent.newValue;
    });
    // O menu da extensão pede para abrir a janela de exportação nesta aba.
    chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
      if (msg && msg.wav === "open-export") {
        const ok = !!document.querySelector("#main header");
        if (ok) openModal();
        reply({ ok });
      }
    });
  } catch (e) {}
  // Extensão (re)carregada: se uma versão anterior morreu no meio de uma
  // exportação, o mudo pode ter ficado ligado na página. Desfaz.
  window.postMessage({ wav: "mute", reset: true }, "*");
  let menuMsg = null;
  let menuAt = 0;
  let busy = null; // AbortController da coleta em andamento

  const el = (html) => {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  };
  // Impede que o WhatsApp receba teclas/cliques dos nossos elementos.
  const shield = (node, events = ["keydown", "keyup", "keypress", "mousedown", "pointerdown", "click"]) =>
    events.forEach((ev) => node.addEventListener(ev, (e) => e.stopPropagation()));

  // Ícones no estilo dos do WhatsApp (Material Symbols, Apache 2.0).
  const svg = (path, size = 24) =>
    `<svg class="wav-ic" width="${size}" height="${size}" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>`;
  // Mascote da extensão: balão de mensagem verde (com a pontinha embaixo, à
  // esquerda) sorrindo, o mesmo desenho do ícone na barra do Chrome. Em SVG para
  // o GSAP poder animar: pisca enquanto lê e dá um pulinho quando termina.
  // Fonte do desenho: scripts/build-logo.mjs. Bola e pontinha são um contorno só
  // (a pontinha nasce da bola com uma curva suave), com o degradê contínuo.
  const MASCOT_BUBBLE = "M27.47 56.2A27 27 0 1 0 9.15 40.55Q10.62 43.5 9.96 47L7.84 58.13Q7.6 59.4 8.9 59.05L20.31 55.99Q23.89 55.03 27.47 56.2Z";
  let mascotSeq = 0;
  const mascot = (size = 24) => {
    const id = `wav-mg${mascotSeq++}`;
    return `<span class="wav-mascot" style="width:${size}px;height:${size}px" aria-hidden="true"><svg viewBox="0 0 64 64" width="${size}" height="${size}">
      <defs><linearGradient id="${id}" x1="60" y1="4" x2="8" y2="60" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#1e8c78"/><stop offset="1" stop-color="#5bd884"/></linearGradient></defs>
      <g class="wav-m-body">
        <path d="${MASCOT_BUBBLE}" fill="url(#${id})"/>
        <g class="wav-m-eyes" fill="none" stroke="#174f43" stroke-width="3" stroke-linecap="round"><path d="M21 28 Q25.5 22.5 30 28"/><path d="M38 28 Q42.5 22.5 47 28"/></g>
        <ellipse cx="19.5" cy="35" rx="3.3" ry="2" fill="#f2909f" opacity="0.9"/><ellipse cx="48.5" cy="35" rx="3.3" ry="2" fill="#f2909f" opacity="0.9"/>
        <path class="wav-m-smile" d="M27 36 Q34 43.5 41 36" fill="none" stroke="#174f43" stroke-width="3" stroke-linecap="round"/>
      </g></svg></span>`;
  };
  const brand = mascot;
  W.mascot = mascot;
  const ICON_X = "m256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z";

  // ---------- toast (a margem carimba a hora) ----------
  const toast = el(`<div id="wav-toast" role="status" aria-live="polite"><span class="wav-msg"></span></div>`);
  let toastTimer;
  function notify(msg, ms = 3800) {
    toast.querySelector(".wav-msg").textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), ms);
  }

  const fail = (e, fallback) => {
    console.error("[Zap Dump]", e);
    if (W.log) W.log("erro", "exportação", String((e && e.message) || e), e && e.stack ? String(e.stack).slice(0, 300) : null);
    notify((e && e.message) || fallback, 8000);
  };

  async function copy(items, chat) {
    notify("Copiando…", 120000);
    const r = await W.copyItems(items, chat);
    const lost = blankNote(items);
    notify(`${r.count} mensage${r.count === 1 ? "m copiada" : "ns copiadas"} como Markdown${lost ? `. ${lost}` : ""}.`, lost ? 9000 : 3800);
  }
  // Mensagens que o WhatsApp não chegou a desenhar nem na segunda tentativa.
  function blankNote(items) {
    const { blank = 0, older = false } = items.stats || {};
    return [
      blank && `${blank} não carrega${blank === 1 ? "u" : "ram"}: role até elas e exporte de novo`,
      older && "Há mensagens mais antigas só no celular, e elas ficaram de fora. Abra o WhatsApp no celular, espere sincronizar e exporte de novo",
    ].filter(Boolean).join(". ");
  }

  // ---------- cartão de exportação (src/stage.js) ----------
  function stopExport() {
    if (!busy) return;
    busy.abort();
    if (W.abortPlayer) W.abortPlayer();
    W.fx.stop(true);
    W.stage.hide();
  }

  // Contadores do cartão. Cada mensagem e cada mídia contam uma vez só, mesmo que a
  // mensagem seja capturada de novo (imagem que terminou de carregar).
  function makeCounter() {
    const counts = { text: 0, image: 0, video: 0, audio: 0, document: 0 };
    const messages = new Set();
    const medias = new Set();
    let lastFly = 0;
    const bump = (kind) => W.stage.count(kind, ++counts[kind]);
    return (it, msg) => {
      W.fx.captured(msg);
      if (!messages.has(it.id)) {
        messages.add(it.id);
        // Cada mensagem lida vira uma bolhinha voando até o contador (no máx. ~8 por
        // segundo, para não virar enxame; as demais só contam).
        if (performance.now() - lastFly > 120) {
          lastFly = performance.now();
          W.fx.media(msg, "text", true, () => bump("text"));
        } else bump("text");
      }
      it.media.then((list) => {
        for (const [i, m] of list.entries()) {
          const key = `${it.id}|${m.role}|${i}`; // um álbum tem várias fotos na mesma mensagem
          if (!(m.role in counts) || !m.file || medias.has(key)) continue;
          medias.add(key);
          // Álbum grande: só as primeiras voam; as outras entram direto no contador.
          if (i >= 8) bump(m.role);
          else W.fx.media(msg, m.role, true, () => bump(m.role));
        }
      }).catch(() => {});
    };
  }

  // Liga o que o extract.js conta (arquivo começou, andou, terminou) ao cartão e à bolha.
  function wirePlayer(on) {
    W.onPlayer = !on ? null : (state, info) => {
      if (state === "start") {
        W.stage.item(info);
        W.fx.take(info.msgEl, "Exportando…");
        return null;
      }
      const hold = W.stage.itemDone(info.ok);
      return Promise.resolve(hold).then(() => { W.fx.takeEnd(info.ok); W.stage.idle(); });
    };
    W.onBytes = !on ? null : (p) => {
      W.stage.bytes(p);
      if (p.got && p.total) W.fx.takeProgress(`Baixando ${Math.round((p.got / p.total) * 100)}%`);
      else if (p.stage === "reupload") W.fx.takeProgress("Pedindo ao celular…");
    };
    W.onAlbumStep = !on ? null : (i, n) => { W.stage.albumStep(i, n); W.fx.takeProgress(`${i} de ${n}`); };
  }

  // A página fica muda do começo ao fim da exportação, e não só durante cada arquivo:
  // no plano B o WhatsApp abre vídeos e toca áudios, e ainda pode emendar no seguinte.
  // O sinal de vida evita que a página desfaça o mudo numa exportação longa. Devolve a
  // função que religa o som, com uma folga para o que ainda estiver fechando.
  function silence() {
    const say = (m) => window.postMessage({ wav: "mute", ...m }, "*");
    say({ on: true });
    const beat = setInterval(() => window.postMessage({ wav: "mute-beat" }, "*"), 20000);
    return () => setTimeout(() => { clearInterval(beat); say({ on: false }); }, 1000);
  }

  // Transcreve (se ligado), monta e baixa o arquivo, com o cartão aberto.
  async function build(items, signal, chat) {
    const r = await W.exportItems(items, { chat, keepAudio: prefs.audio, transcribe: canTranscribe(), signal, onStep: (s) => W.stage.step(s) });
    if (!r) return notify("Exportação cancelada.");
    W.stage.done({ ...r, note: blankNote(items) });
  }

  // ---------- trava de conversa durante a exportação ----------
  // A coleta lê o que está em #main. Se a pessoa abrir outra conversa no meio,
  // a extensão passaria a ler (e exportar) a conversa errada. Então:
  // 1) enquanto exporta, cliques na lista de conversas ficam bloqueados;
  // 2) se a conversa trocar mesmo assim (atalho de teclado, notificação…), a
  //    exportação é interrompida e nada é baixado.
  const SIDE = '#side, #pane-side, [aria-label="Lista de conversas"], [aria-label="Chat list"]';
  let lockedChat = null; // nome da conversa sendo exportada
  let lockHintAt = 0;
  const blockSide = (e) => {
    if (!busy || !e.isTrusted || !e.target || !e.target.closest) return;
    if (e.target.closest("#main, [id^='wav-'], .wav-header-btn") || !e.target.closest(SIDE)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (e.type === "pointerdown" && Date.now() - lockHintAt > 1500) {
      lockHintAt = Date.now();
      notify(`Exportando “${lockedChat}”. Espere terminar ou cancele antes de trocar de conversa.`, 4500);
    }
  };
  ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "auxclick"].forEach((ev) =>
    window.addEventListener(ev, blockSide, true)
  );

  // Para a exportação se a conversa aberta mudar. Devolve { stop, switched }.
  function guardChat() {
    lockedChat = W.chatName();
    const lockedKey = W.chatKey();
    const guard = { switched: false, stop: () => clearInterval(timer) };
    let strikes = 0;
    const timer = setInterval(() => {
      const main = document.querySelector("#main header");
      const key = main ? W.chatKey() : null;
      // Pelo endereço da conversa nas mensagens; sem ele (conversa nova ainda
      // carregando), pelo nome no topo.
      const changed = !main || (lockedKey && key ? key !== lockedKey : W.chatName() !== lockedChat);
      // Duas leituras seguidas, para não confundir com um redesenho rápido.
      strikes = changed ? strikes + 1 : 0;
      if (strikes >= 2 && busy && !busy.signal.aborted) {
        guard.switched = true;
        stopExport();
      }
    }, 300);
    return guard;
  }
  const stoppedMsg = (guard) =>
    notify(guard.switched ? `Você trocou de conversa, então parei a exportação de “${lockedChat}”. Nada foi baixado.` : "Exportação cancelada.", guard.switched ? 8000 : 3800);

  async function collectAndRun(opts, mode) {
    if (busy) return notify("Já tem uma exportação em andamento.");
    busy = new AbortController();
    const guard = guardChat();
    const chat = lockedChat;
    document.body.classList.add("wav-busy");
    if (W.setAbortSignal) W.setAbortSignal(busy.signal);
    if (W.log) W.log("info", "exportação", "começou", { modo: mode || "baixar", audios: !!prefs.audio, videos: !!prefs.video, arquivos: !!prefs.docs, transcrever: canTranscribe() });
    const copying = mode === "copy";
    const unmute = silence();
    if (W.clearMediaCaches) W.clearMediaCaches();
    W.stage.open({ subtitle: opts.fromEl ? "Da mensagem escolhida até o fim" : "Rolando até carregar tudo", cancel: stopExport });
    W.fx.start(W.stage.el, opts.fromEl ? "down" : "up");
    wirePlayer(true);
    try {
      const items = await W.collect(
        {
          // Para transcrever é preciso pegar o arquivo do áudio, mesmo sem incluí-lo no .zip.
          audio: !copying && (prefs.audio || canTranscribe()),
          video: !copying && prefs.video,
          docs: !copying && prefs.docs,
          album: !copying,
          media: !copying, // copiar só o texto não baixa nem as fotos
          ...opts,
        },
        {
          signal: busy.signal,
          onItem: makeCounter(),
          onPause: (paused) => W.stage.idle(paused ? "Pausado: volte para a aba do WhatsApp" : ""),
          onProgress: ({ count, oldest }) =>
            W.stage.sub(`${count} mensage${count === 1 ? "m lida" : "ns lidas"}` + (oldest && !opts.fromEl ? ` · desde ${W.dayLabel(oldest)}` : "")),
        }
      );
      guard.stop(); // a leitura acabou: daqui em diante só monta o arquivo
      W.fx.stop();
      if (W.log) W.log("info", "exportação", items === null ? (guard.switched ? "parada: trocou de conversa" : "cancelada") : `leu ${items.length} mensagens`);
      if (!items || !items.length || copying) W.stage.hide();
      if (items === null) return stoppedMsg(guard);
      if (!items.length) {
        const s = items.stats || {};
        return notify(
          s.read
            ? `Li ${s.read} mensagens, nenhuma no período (${s.withDay ? `${W.dayLabel(s.first)} a ${W.dayLabel(s.last)}` : "sem datas"}). Escolha outro período.`
            : "Não consegui ler esta conversa. Role um pouco e tente de novo.",
          9000
        );
      }
      if (copying) await copy(items, chat);
      else await build(items, busy.signal, chat);
    } catch (e) {
      W.fx.stop();
      W.stage.hide();
      fail(e, "Não consegui exportar. Tente de novo.");
    } finally {
      guard.stop();
      document.body.classList.remove("wav-busy");
      if (W.closeViewer) await W.closeViewer().catch(() => {});
      wirePlayer(false);
      unmute();
      if (W.setAbortSignal) W.setAbortSignal(null);
      busy = null;
    }
  }

  // ---------- janela "Exportar" (topo do chat) ----------
  // Um caminho só: 1) quais mensagens  2) quais mídias  3) um botão principal que
  // diz exatamente o que vai acontecer. Os períodos são uma escolha (rádio), não
  // botões que já exportam; "copiar o texto" é a ação secundária, não uma opção.
  const RANGES = [
    { q: "today", label: "Hoje", verb: "Exportar hoje" },
    { q: "yesterday", label: "Ontem", verb: "Exportar ontem" },
    { q: "week", label: "Esta semana", verb: "Exportar esta semana" },
    { q: "all", label: "Tudo", verb: "Exportar tudo" },
    { q: "custom", label: "Escolher datas", verb: "Exportar período" },
  ];
  const SWITCHES = [
    { name: "audio", icon: "audio", label: "Áudios", hint: "Os arquivos de voz, sem marcar como ouvidos." },
    { name: "video", icon: "video", label: "Vídeos", hint: "Inteiros, na qualidade enviada." },
    { name: "docs", icon: "document", label: "Arquivos", hint: "PDF, MOV, fotos enviadas como documento…" },
    { name: "trExport", icon: "transcribe", label: "Transcrever os áudios" },
  ];
  const modal = el(`
    <div id="wav-modal" tabindex="-1">
      <div class="wav-dialog" role="dialog" aria-modal="true" aria-labelledby="wav-title" aria-describedby="wav-chat">
        <div class="wav-titlebar">
          <span class="wav-brand-lg">${mascot(34)}</span>
          <div class="wav-titles">
            <h3 id="wav-title">Exportar conversa</h3>
            <p class="wav-chat" id="wav-chat"></p>
          </div>
          <button type="button" class="wav-x" data-act="close" aria-label="Fechar">${svg(ICON_X, 22)}</button>
        </div>

        <fieldset class="wav-step">
          <legend>Quais mensagens?</legend>
          <div class="wav-seg">
            ${RANGES.map((r) => `<label class="wav-opt"><input type="radio" name="range" value="${r.q}"><span>${W.icon(r.q, 34)}<span><b>${r.label}</b><small data-hint="${r.q}"></small></span></span></label>`).join("")}
          </div>
          <div class="wav-range" hidden>
            <label><span>De</span><input type="date" name="start" autocomplete="off"></label>
            <label><span>Até</span><input type="date" name="end" autocomplete="off"></label>
            <small class="wav-range-help">Deixe “De” vazio para começar do início da conversa.</small>
          </div>
        </fieldset>

        <fieldset class="wav-step">
          <legend>O que vai junto?</legend>
          <p class="wav-note">Texto e fotos sempre entram.</p>
          ${SWITCHES.map((w) => `<label class="wav-switch">
            ${W.icon(w.icon, 34)}
            <span><b>${w.label}</b><small${w.name === "trExport" ? ' class="wav-tr-hint"' : ""}>${w.hint || ""}</small></span>
            <input type="checkbox" name="${w.name}" role="switch">
          </label>`).join("")}
          <div class="wav-consent" role="alertdialog" aria-labelledby="wav-consent-t" aria-describedby="wav-consent-d" hidden>
            <b id="wav-consent-t">Enviar os áudios ao Groq?</b>
            <p id="wav-consent-d">Para virar texto, cada áudio exportado será enviado aos servidores do Groq, uma empresa externa, com a sua chave. Isso inclui os áudios das outras pessoas da conversa.</p>
            <div>
              <button type="button" class="wav-secondary" data-act="consent-no">Agora não</button>
              <button type="button" class="wav-primary" data-act="consent-yes">Concordo, transcrever</button>
            </div>
          </div>
        </fieldset>

        <p class="wav-summary" aria-live="polite"></p>
        <div class="wav-actions">
          <button type="button" class="wav-secondary" data-act="copy">Copiar só o texto</button>
          <button type="button" class="wav-primary" data-act="export">Exportar hoje</button>
        </div>
      </div>
    </div>`);
  shield(modal, ["keydown", "keyup", "keypress", "mousedown", "pointerdown"]);
  let lastRange = "today";
  const $m = (sel) => modal.querySelector(sel);
  const fmt = (d) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

  function currentRange() {
    const q = ($m('[name="range"]:checked') || {}).value || "today";
    if (q !== "custom") return { q, ...W.presetRange(q) };
    let startDay = $m('[name="start"]').value || null;
    let endDay = $m('[name="end"]').value || null;
    if (startDay && endDay && startDay > endDay) [startDay, endDay] = [endDay, startDay];
    return { q, startDay, endDay };
  }

  // Atualiza o botão principal e a frase de resumo conforme as escolhas.
  function refreshModal() {
    const r = currentRange();
    $m(".wav-range").hidden = r.q !== "custom";
    $m('[data-act="export"]').textContent = RANGES.find((x) => x.q === r.q).verb;
    const audio = $m('[name="audio"]').checked;
    const video = $m('[name="video"]').checked;
    const docs = $m('[name="docs"]').checked;
    const what =
      r.q === "all" ? "a conversa inteira"
      : r.q === "custom" ? (r.startDay ? `de ${W.dayLabel(r.startDay)} ` : "do início ") + `até ${r.endDay ? W.dayLabel(r.endDay) : "hoje"}`
      : r.startDay === r.endDay ? `as mensagens de ${W.dayLabel(r.startDay)}`
      : `as mensagens de ${W.dayLabel(r.startDay)} a ${W.dayLabel(r.endDay)}`;
    const tr = $m('[name="trExport"]').checked && groqKey;
    const media = ["fotos", audio && "áudios", tr && "a transcrição dos áudios", video && "vídeos", docs && "arquivos"].filter(Boolean);
    const list = media.length > 1 ? `${media.slice(0, -1).join(", ")} e ${media[media.length - 1]}` : media[0];
    $m(".wav-summary").textContent = `Baixa ${what}, com texto, ${list}, num .zip pronto para a IA ler.`;
  }

  function openModal() {
    const now = new Date();
    const today = W.dayKey(now);
    const start = $m('[name="start"]');
    const end = $m('[name="end"]');
    if (!end.value) end.value = today;
    start.max = end.max = today;
    // Datas de cada atalho, para não ter que adivinhar o que é "esta semana".
    const wk = W.presetRange("week");
    const y = W.presetRange("yesterday");
    const ymd = (k) => { const [a, b, c] = k.split("-").map(Number); return new Date(a, b - 1, c); };
    $m('[data-hint="today"]').textContent = fmt(now);
    $m('[data-hint="yesterday"]').textContent = fmt(ymd(y.startDay));
    $m('[data-hint="week"]').textContent = `desde ${fmt(ymd(wk.startDay))}`;
    $m('[data-hint="all"]').textContent = "a conversa inteira";
    $m('[data-hint="custom"]').textContent = "de um dia até outro";
    $m(`[name="range"][value="${lastRange}"]`).checked = true;
    $m('[name="audio"]').checked = prefs.audio;
    $m('[name="video"]').checked = prefs.video;
    $m('[name="docs"]').checked = prefs.docs;
    $m('[name="trExport"]').checked = canTranscribe();
    $m(".wav-consent").hidden = true;
    $m('[name="trExport"]').disabled = !groqKey;
    $m(".wav-tr-hint").textContent = groqKey
      ? "Os áudios são enviados ao Groq e o texto vai no arquivo."
      : "Cole a chave grátis do Groq no menu da extensão.";
    $m(".wav-chat").textContent = W.chatName();
    refreshModal();
    modal.classList.add("show");
    W.fx.enter(modal.querySelector(".wav-dialog"), modal.querySelectorAll(".wav-opt, .wav-switch"));
    $m('[name="range"]:checked').focus();
  }
  const closeModal = () => modal.classList.remove("show");

  modal.addEventListener("input", refreshModal);
  modal.addEventListener("change", (e) => {
    if (e.target.name === "trExport") {
      const ask = e.target.checked && !trConsent;
      $m(".wav-consent").hidden = !ask;
      if (ask) {
        e.target.checked = false; // só liga depois do "Concordo"
        $m(".wav-consent").scrollIntoView({ block: "nearest" });
        $m('[data-act="consent-yes"]').focus();
      }
    }
    prefs.audio = $m('[name="audio"]').checked;
    prefs.video = $m('[name="video"]').checked;
    prefs.docs = $m('[name="docs"]').checked;
    if (groqKey) prefs.trExport = $m('[name="trExport"]').checked;
    savePrefs();
    refreshModal();
  });
  modal.addEventListener("click", (e) => {
    e.stopPropagation();
    if (e.target === modal) return closeModal();
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.dataset.act === "close") return closeModal();
    if (btn.dataset.act.startsWith("consent-")) {
      const tr = $m('[name="trExport"]');
      $m(".wav-consent").hidden = true;
      if (btn.dataset.act === "consent-yes") {
        trConsent = true;
        try { chrome.storage.local.set({ trConsent: true }); } catch (err) {}
        tr.checked = prefs.trExport = true;
        savePrefs();
      }
      refreshModal();
      return tr.focus();
    }
    const r = currentRange();
    lastRange = r.q;
    closeModal();
    collectAndRun({ startDay: r.startDay, endDay: r.endDay }, btn.dataset.act === "copy" ? "copy" : "download");
  });
  modal.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return closeModal();
    if (e.key === "Enter" && e.target.matches('input[type="radio"]')) return $m('[data-act="export"]').click();
    // Tab não escapa da janela para o WhatsApp por trás.
    if (e.key === "Tab") {
      const f = [...modal.querySelectorAll("button, input")].filter((n) => n.offsetParent && !(n.type === "radio" && !n.checked));
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === modal)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  function injectHeaderButton() {
    const header = document.querySelector("#main header");
    if (!header || header.querySelector(".wav-header-btn")) return;
    const btn = el(`<button type="button" class="wav-header-btn" title="Exportar mensagens (Zap Dump)">${brand(26)}<span>Exportar</span></button>`);
    shield(btn);
    btn.addEventListener("click", openModal);
    btn.addEventListener("mouseenter", () => W.fx.hop(btn.querySelector(".wav-mascot")));
    const right = header.lastElementChild;
    if (right && right !== header.firstElementChild) header.insertBefore(btn, right);
    else header.append(btn);
  }

  // ---------- "Exportar daqui para baixo" no topo do menu da mensagem ----------
  // Não inserimos nada no menu (o WhatsApp decide o clique pela posição do item).
  // Abrimos um espaço no COMEÇO da lista (só padding, sem mudar a ordem nem a posição
  // dos itens dele) e encaixamos a nossa opção flutuando nesse espaço.
  const menuPanel = el(`
    <div id="wav-menu" role="menu" aria-label="Exportar (Zap Dump)">
      <button type="button" role="menuitem" data-act="down" title="Exporta esta mensagem e todas as seguintes (Zap Dump)">${W.icon("down", 28)}<span>Exportar daqui para baixo</span></button>
      <span class="wav-sep" aria-hidden="true"></span>
    </div>`);
  const EDGE = 8; // folga mínima entre o menu e a borda da janela
  let panel = null; // { menu, msg, list, first, scroll, card, pad, height, x, y, reactions }
  // Age no pointerdown e deixa o evento seguir: o WhatsApp entende como
  // "clique fora" e fecha o próprio menu sozinho.
  menuPanel.addEventListener("pointerdown", (e) => {
    if (!panel || !e.target.closest("button") || e.button !== 0) return;
    const { msg } = panel;
    hidePanel();
    if (msg && msg.isConnected) collectAndRun({ fromEl: msg }, "download");
  });

  function hidePanel() {
    menuPanel.classList.remove("show");
    if (!panel) return;
    panel.list.style.paddingTop = panel.list.style.minWidth = "";
    panel.card.style.translate = "";
    if (panel.reactions) panel.reactions.style.translate = "";
    panel = null;
  }

  // A barrinha de reações (👍 ❤️ 😂…) abre colada no menu, em cima ou embaixo dele.
  function findReactions(menu) {
    const thumb = [...document.querySelectorAll('button img[alt="👍"], [role="button"] img[alt="👍"], button [data-emoji="👍"]')].find(
      (n) => n.getClientRects().length && !n.closest("#main [data-id]") && !menu.contains(n)
    );
    if (!thumb) return null;
    let bar = null;
    for (let n = thumb.parentElement; n && n !== document.body && !n.contains(menu); n = n.parentElement) {
      const r = n.getBoundingClientRect();
      if (r.height > 90 || r.width > 480) break;
      if (r.width > 150) bar = n;
    }
    return bar;
  }

  // Quanto mover para [start, end] caber em [EDGE, size - EDGE]; o começo tem prioridade.
  const fit = (start, end, size) => Math.max(Math.min(0, size - EDGE - end), EDGE - start);

  // Acompanha o menu a cada quadro (animação de abertura, rolagem do menu).
  function placePanel() {
    if (!panel) return;
    const p = panel;
    if (!p.menu.isConnected || !p.first.isConnected || !p.menu.getClientRects().length) return hidePanel();
    if (!p.reactions && performance.now() - p.at < 1200) p.reactions = findReactions(p.menu);
    // O WhatsApp posicionou o menu antes de ele crescer. Com as reações embaixo, o menu
    // sobe para não cobrir; com elas em cima, sobe só o que passou da janela, e elas junto.
    const card = p.card.getBoundingClientRect();
    const bar = p.reactions && p.reactions.isConnected ? p.reactions.getBoundingClientRect() : null;
    const top = card.top - p.y;
    const bottom = card.bottom - p.y;
    const below = bar && bar.top - (p.moved ? p.y : 0) > top + 40;
    let y = below ? -p.height : 0;
    const head = bar && !below ? Math.min(top, bar.top - (p.moved ? p.y : 0)) : top;
    y += fit(head + y, bottom + y, innerHeight);
    y = Math.round(y);
    const x = Math.round(fit(card.left - p.x, card.right - p.x, innerWidth));
    if (x !== p.x || y !== p.y) {
      p.x = x;
      p.y = y;
      p.card.style.translate = x || y ? `${x}px ${y}px` : "";
    }
    const along = !!bar && !below;
    if (along !== p.moved || along) p.reactions.style.translate = along && y ? `0 ${y}px` : "";
    p.moved = along;
    const list = p.list.getBoundingClientRect();
    const item = p.first.getBoundingClientRect();
    // Menu que rola: a opção fica presa no topo visível dele.
    const at = Math.max(list.top, p.scroll.getBoundingClientRect().top) + p.pad;
    menuPanel.style.left = `${item.left}px`;
    menuPanel.style.top = `${at}px`;
    menuPanel.style.width = `${item.width}px`;
    requestAnimationFrame(placePanel);
  }

  // Lembra em qual mensagem foi o último clique ("Menu de contexto…" nas dos
  // outros, "Abrir opções de mensagem" nas suas, ou clique direito).
  const rememberMenuTarget = (e) => {
    const msg = W.messageElFrom(e.target);
    if (!msg) return;
    menuMsg = msg;
    menuAt = Date.now();
  };
  document.addEventListener("pointerdown", rememberMenuTarget, true);
  document.addEventListener("contextmenu", rememberMenuTarget, true);

  // Só o menu de MENSAGEM (tem Responder/Copiar/Reagir…), nunca o do topo do chat.
  const MSG_MENU_RE = /^(responder|reply|copiar|copy|reagir|react|encaminhar|forward)$/i;
  const isMessageMenu = (menu) =>
    menu !== menuPanel && [...menu.querySelectorAll('[role="menuitem"]')].some((i) => MSG_MENU_RE.test(i.innerText.trim()));

  function syncPanel() {
    if (panel && (!panel.menu.isConnected || !panel.menu.getClientRects().length)) hidePanel();
    if (panel || !menuMsg || Date.now() - menuAt > 2500 || W.quietMenu) return;
    const menu = [...document.querySelectorAll('[role="menu"]')].find((m) => m.getClientRects().length && isMessageMenu(m));
    if (!menu) return;
    const first = [...menu.querySelectorAll('[role="menuitem"]')].find((i) => i.getClientRects().length);
    if (!first) return;
    const list = first.parentElement;
    let scroll = menu;
    for (let n = list; n && n !== menu.parentElement; n = n.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(n).overflowY)) { scroll = n; break; }
    }
    // A caixa do menu pode ser um elemento por fora do role="menu", do mesmo tamanho.
    let card = menu;
    const size = menu.getBoundingClientRect();
    for (let n = menu.parentElement; n && n !== document.body; n = n.parentElement) {
      const r = n.getBoundingClientRect();
      if (r.width < size.width || r.width > size.width + 40 || r.height < size.height || r.height > size.height + 40) break;
      card = n;
    }
    const button = menuPanel.querySelector("button");
    button.style.height = `${(first.offsetHeight || 36) + 6}px`;
    button.style.fontSize = getComputedStyle(first).fontSize;
    menuPanel.classList.add("show");
    // Largura para o texto caber sem cortar.
    menuPanel.style.width = "max-content";
    const need = Math.ceil(menuPanel.offsetWidth) + (list.offsetWidth - first.offsetWidth);
    if (need > list.offsetWidth) {
      list.style.minWidth = `${need}px`;
      // O menu não cresceu junto: desfaz, e o texto corta com "…".
      if (list.offsetWidth > card.offsetWidth) list.style.minWidth = "";
    }
    const pad = parseFloat(getComputedStyle(list).paddingTop) || 0;
    const height = menuPanel.offsetHeight;
    list.style.paddingTop = `${pad + height}px`;
    panel = { menu, msg: menuMsg, list, first, scroll, card, pad, height, x: 0, y: 0, reactions: null, moved: false, at: performance.now() };
    menuMsg = null;
    placePanel();
    W.fx.hop(button.querySelector(".wav-ico"));
  }

  // ---------- botão "exportar dia" nos separadores de data ----------
  const dayBtn = el(`<button type="button" id="wav-day">${W.icon("day", 20)}<span>Exportar dia</span></button>`);
  shield(dayBtn);
  let dayKey = null;
  let dayHideTimer;
  dayBtn.addEventListener("click", () => {
    dayBtn.classList.remove("show");
    if (dayKey) collectAndRun({ startDay: dayKey, endDay: dayKey }, "download");
  });
  dayBtn.addEventListener("mouseenter", () => clearTimeout(dayHideTimer));

  // Etiqueta de dia ("Hoje", "quinta-feira", "12/11/2026") — o mouse pode estar
  // no texto ou na "pílula" em volta dele.
  function separatorAt(target) {
    if (!target || !target.closest || target.closest("[data-id], header, footer, #wav-day") || !target.closest("#main")) return null;
    let n = target;
    for (let i = 0; i < 3 && n && n.id !== "main"; i++, n = n.parentElement) {
      if (n.querySelector("[data-id]")) return null;
      const text = n.textContent.trim();
      if (text.length > 30) return null;
      const d = W.parseSeparator(text);
      if (d) return { day: W.dayKey(d), el: n };
    }
    return null;
  }

  document.addEventListener(
    "mouseover",
    (e) => {
      if (e.target.closest?.("#wav-day")) return;
      const sep = separatorAt(e.target);
      if (sep) {
        clearTimeout(dayHideTimer);
        dayKey = sep.day;
        dayBtn.setAttribute("aria-label", `Exportar as mensagens de ${W.dayLabel(sep.day)}`);
        const r = sep.el.getBoundingClientRect();
        dayBtn.classList.add("show");
        dayBtn.style.top = `${r.top + r.height / 2 - dayBtn.offsetHeight / 2}px`;
        dayBtn.style.left = `${r.right + 10}px`;
      } else if (dayBtn.classList.contains("show")) {
        clearTimeout(dayHideTimer);
        dayHideTimer = setTimeout(() => dayBtn.classList.remove("show"), 700);
      }
    },
    true
  );
  document.addEventListener("scroll", () => dayBtn.classList.remove("show"), true);

  // ---------- barra do modo de seleção ----------
  const bar = el(`
    <div id="wav-bar">
      <span class="wav-count"><b class="wav-n">0</b> selecionadas</span>
      <button type="button" class="wav-secondary" data-act="copy">Copiar texto</button>
      <button type="button" class="wav-primary" data-act="download">Exportar</button>
    </div>`);
  shield(bar);
  bar.addEventListener("click", (e) => {
    const act = e.target.closest("button")?.dataset.act;
    if (act) runSelected([...selected.values()], act === "copy");
  });

  async function runSelected(items, copying) {
    if (!items.length) return notify("Nenhuma mensagem selecionada.");
    if (copying) return copy(items).catch((e) => fail(e, "Não consegui copiar. Tente de novo."));
    if (busy) return notify("Já tem uma exportação em andamento.");
    const unmute = silence();
    let guard = null;
    try {
      busy = new AbortController();
      const { signal } = busy;
      guard = guardChat();
      const chat = lockedChat;
      W.selecting = true; // não clicar em nada: marcaria ou desmarcaria mensagens
      if (W.setAbortSignal) W.setAbortSignal(signal);
      if (W.clearMediaCaches) W.clearMediaCaches();
      W.stage.open({ subtitle: `${items.length} mensage${items.length === 1 ? "m escolhida" : "ns escolhidas"}`, cancel: stopExport });
      W.fx.start(W.stage.el, "down");
      wirePlayer(true);
      const count = makeCounter();
      for (const it of items) {
        if (signal.aborted) break;
        W.completeMedia(it, { audio: prefs.audio || canTranscribe(), video: prefs.video, docs: prefs.docs });
        count(it, it.el);
        await it.media;
      }
      guard.stop();
      W.fx.stop();
      if (signal.aborted) return stoppedMsg(guard);
      await build(items, signal, chat);
    } catch (e) {
      W.fx.stop();
      W.stage.hide();
      fail(e, "Não consegui exportar. Tente de novo.");
    } finally {
      if (guard) guard.stop();
      W.selecting = false;
      unmute();
      wirePlayer(false);
      if (W.setAbortSignal) W.setAbortSignal(null);
      busy = null;
    }
  }

  function checkboxMessage(cb, main) {
    let n = cb;
    while (n && n !== main) {
      if (n.matches?.("[data-id]")) return n;
      const m = n.querySelector?.("[data-id]");
      if (m) return m;
      n = n.parentElement;
    }
    return null;
  }

  // As caixinhas do modo de seleção: uma por mensagem. As opções de uma enquete também
  // são caixinhas, mas ficam dentro da bolha e vêm sempre de duas para cima.
  function selectionBoxes(main) {
    const byMsg = new Map();
    for (const cb of main.querySelectorAll('input[type="checkbox"], [role="checkbox"]')) {
      const msgEl = checkboxMessage(cb, main);
      if (!msgEl) continue;
      if (!byMsg.has(msgEl)) byMsg.set(msgEl, []);
      byMsg.get(msgEl).push(cb);
    }
    const out = [];
    for (const [msgEl, list] of byMsg) {
      const outer = list.filter((cb) => !cb.closest('[data-testid="msg-container"]'));
      // Um <input> dentro de um role="checkbox" é a mesma caixinha.
      const inner = list.filter((cb) => !outer.includes(cb) && !list.some((o) => o !== cb && o.contains(cb)));
      if (outer.length) out.push({ msgEl, cb: outer[0] });
      else if (inner.length === 1) out.push({ msgEl, cb: inner[0] });
    }
    return out;
  }

  function scanSelection() {
    const main = document.querySelector("#main");
    const cbs = main ? selectionBoxes(main) : [];
    if (!cbs.length) {
      selected.clear();
      bar.classList.remove("show");
      return;
    }
    for (const { cb, msgEl } of cbs) {
      const id = msgEl.getAttribute("data-id");
      const checked = cb.checked || cb.getAttribute("aria-checked") === "true";
      // No modo seleção clicar na mensagem marca/desmarca, então não dá play em áudio.
      if (checked && !selected.has(id)) selected.set(id, W.capture(msgEl, { pending: false }));
      else if (!checked) selected.delete(id);
    }
    bar.querySelector(".wav-n").textContent = String(selected.size);
    bar.querySelector(".wav-count").lastChild.textContent = selected.size === 1 ? " selecionada" : " selecionadas";
    bar.classList.toggle("show", selected.size > 0);
  }

  // ---------- loop de observação ----------
  let scheduled = false;
  const obs = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      scanSelection();
      syncPanel();
      injectHeaderButton();
    });
  });

  function init() {
    document.body.append(toast, modal, menuPanel, dayBtn, bar);
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-checked", "checked"] });
    document.addEventListener("change", scanSelection, true);
    injectHeaderButton();
    console.log("[Zap Dump] ativo");
  }
  if (document.body) init();
  else document.addEventListener("DOMContentLoaded", init);
})();
