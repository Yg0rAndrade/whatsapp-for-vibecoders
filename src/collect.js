// Coleta mensagens rolando a conversa como uma pessoa faria.
// O WhatsApp mantém no máximo ~100 mensagens na tela de cada vez, então a
// coleta rola em passos, espera carregar e vai guardando cada mensagem vista.
(() => {
  const W = window.WAV;
  const sleep = (ms, signal) =>
    new Promise((r) => {
      if (signal && signal.aborted) return r();
      const t = setTimeout(r, ms);
      if (signal) {
        signal.addEventListener("abort", () => { clearTimeout(t); r(); }, { once: true });
      }
    });

  const WEEKDAYS = {
    domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6,
    sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  };

  function startOfToday() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  // Pelo calendário, não por "menos 24 horas": no dia da mudança de horário de verão
  // o dia tem 23 ou 25 horas e a conta caía no dia errado.
  function dayBeforeToday() {
    const d = startOfToday();
    d.setDate(d.getDate() - 1);
    return d;
  }

  // Aviso no topo da conversa quando o resto do histórico só está no celular
  // ("Clique aqui para carregar mensagens mais antigas do seu celular", "Use o
  // WhatsApp no celular para ver mensagens anteriores…"). Nunca olha dentro de uma
  // mensagem. Devolve { button } (button null = só o aviso, sem o que clicar).
  const OLDER_RE = /(mensagens (mais )?antigas|mensagens anteriores|older messages|earlier messages)/i;
  const PHONE_RE = /(celular|telefone|phone|sincroniz|syncing)/i;
  W.olderPrompt = function olderPrompt(sc) {
    for (const n of sc.querySelectorAll('button, [role="button"], div, span')) {
      if (n.closest("[data-id], [id^='wav-'], .wav-tr") || n.querySelector("[data-id]")) continue;
      const text = (n.textContent || "").trim();
      if (!text || text.length > 220 || !OLDER_RE.test(text) || !PHONE_RE.test(text)) continue;
      const button = n.closest('button, [role="button"]') || n.querySelector('button, [role="button"]');
      return { button: button && !button.disabled && sc.contains(button) ? button : null };
    }
    return null;
  };

  // Separadores de data do chat: "Hoje", "Ontem", "quinta-feira", "12/11/2026"...
  W.parseSeparator = function parseSeparator(text) {
    const t = (text || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (!t || t.length > 30) return null;
    const today = startOfToday();
    if (t === "hoje" || t === "today") return today;
    if (t === "ontem" || t === "yesterday") return dayBeforeToday();
    const wd = WEEKDAYS[t.replace(/-feira$/, "")];
    if (wd != null) {
      const d = new Date(today);
      d.setDate(d.getDate() - ((today.getDay() - wd + 7) % 7 || 7));
      return d;
    }
    if (/^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}$/.test(t)) return W.parseDay(t);
    return null;
  };

  W.listEl = () => document.querySelector('#main [data-tab="8"]');

  W.scroller = function scroller() {
    const list = W.listEl();
    let n = list || document.querySelector("#main [data-id]");
    while (n && n !== document.body) {
      const oy = getComputedStyle(n).overflowY;
      if (/(auto|scroll)/.test(oy) && n.scrollHeight > n.clientHeight) return n;
      n = n.parentElement;
    }
    return null;
  };

  // Junta a sequência vista nesta passada com a ordem global já conhecida.
  function merge(order, pass, direction) {
    const known = new Set(order);
    const anchor = pass.findIndex((id) => known.has(id));
    if (anchor === -1) return direction === "up" ? [...pass, ...order] : [...order, ...pass];
    const result = [...order];
    const before = pass.slice(0, anchor).filter((id) => !known.has(id));
    result.splice(result.indexOf(pass[anchor]), 0, ...before);
    let cur = result.indexOf(pass[anchor]);
    for (let i = anchor + 1; i < pass.length; i++) {
      const ix = result.indexOf(pass[i]);
      if (ix >= 0) cur = ix;
      else result.splice(++cur, 0, pass[i]);
    }
    return result;
  }

  // Mensagens e separadores na ordem em que aparecem.
  function readList() {
    const list = W.listEl();
    const out = [];
    if (!list) return out;
    for (const child of list.children) {
      const msgs = child.matches("[data-id]") ? [child] : child.querySelectorAll("[data-id]");
      if (msgs.length) msgs.forEach((m) => out.push({ msg: m }));
      else {
        const d = W.parseSeparator(child.innerText);
        if (d) out.push({ day: W.dayKey(d) });
      }
    }
    return out;
  }

  // opts: { fromEl } = daqui para baixo; { startDay, endDay } (YYYY-MM-DD ou null) = período.
  //       { audio } = incluir os áudios.
  //       { docs } = baixar os arquivos enviados como documento (PDF, MOV, JPG…).
  //       { album } = incluir todas as fotos de cada álbum ("+20").
  //       { video } = incluir os vídeos.
  //       { media: false } = só o texto (copiar): não baixa nem as fotos.
  W.collect = async function collect(opts, { onProgress, onItem, onPause, signal }) {
    const sc = W.scroller();
    if (!sc) throw new Error("Abra uma conversa primeiro.");
    const items = new Map();
    let order = [];
    const direction = opts.fromEl ? "down" : "up";
    const fromId = opts.fromEl ? opts.fromEl.getAttribute("data-id") : null;
    // "Daqui para baixo": só entra a mensagem escolhida e as que vêm depois dela.
    // Quem já apareceu acima dela fica guardado em `above` e nunca é "desejado",
    // mesmo nas passadas seguintes (antes, depois da 1ª passada tudo o que
    // ainda estava na tela virava desejado e a extensão abria áudios/vídeos de cima).
    let seenFrom = false;
    const above = new Set();

    const inRange = (day) =>
      (!opts.startDay || !day || day >= opts.startDay) && (!opts.endDay || !day || day <= opts.endDay);

    // Com a aba escondida (alt+tab, outra janela por cima, minimizado) o Chrome
    // congela o desenho do WhatsApp: as mensagens ficam em branco e os separadores
    // de dia somem, e a coleta passava do ponto (ex.: lia a conversa inteira).
    // Então ela pausa até a aba voltar a aparecer.
    const waitVisible = () =>
      document.visibilityState === "visible" || signal.aborted
        ? Promise.resolve()
        : new Promise((r) => {
            if (onPause) try { onPause(true); } catch (e) {}
            const done = () => {
              if (document.visibilityState !== "visible" && !signal.aborted) return;
              document.removeEventListener("visibilitychange", done);
              signal.removeEventListener("abort", done);
              if (onPause) try { onPause(false); } catch (e) {}
              setTimeout(r, 600); // dá tempo de o WhatsApp redesenhar
            };
            document.addEventListener("visibilitychange", done);
            signal.addEventListener("abort", done, { once: true });
          });

    // Espera o WhatsApp desenhar as mensagens visíveis (ele desenha só perto da tela).
    const waitRendered = async () => {
      const view = sc.getBoundingClientRect();
      for (let t = 0; t < 12; t++) {
        if (signal.aborted) return;
        const blank = [...(W.listEl() || sc).querySelectorAll("[data-id]")].filter((m) => {
          const r = m.getBoundingClientRect();
          return r.bottom > view.top && r.top < view.bottom && !W.isRendered(m);
        });
        if (!blank.length) return;
        await sleep(200, signal);
      }
    };

    const pass = async () => {
      if (signal.aborted) return;
      await waitVisible();
      if (signal.aborted) return;
      await waitRendered();
      if (signal.aborted) return;
      let curDay = null;
      const ids = [];
      const pending = [];
      const entries = readList();
      // Se a mensagem escolhida já saiu da tela (rolando para baixo), tudo nesta
      // passada que não estava acima dela vem depois dela.
      let afterFrom = seenFrom && !entries.some((e) => e.msg && e.msg.getAttribute("data-id") === fromId);
      for (const entry of entries) {
        if (signal.aborted) return;
        if (entry.day) { curDay = entry.day; continue; }
        const msg = entry.msg;
        const id = msg.getAttribute("data-id");
        if (!id || ids.includes(id)) continue;
        if (id === fromId) seenFrom = afterFrom = true;
        if (opts.fromEl && !afterFrom) above.add(id);
        ids.push(id);
        if (!W.isRendered(msg)) continue; // ainda em branco: pega numa próxima passada
        let it = items.get(id);
        const blobs = msg.querySelectorAll('[data-testid="msg-container"] img[src^="blob:"]').length;
        const wanted = opts.fromEl ? afterFrom && !above.has(id) : inRange(it ? it.day || curDay : curDay);
        // Captura nova, ou de novo se a imagem terminou de carregar / entrou no período.
        if (!it || (wanted && (!it.withMedia || (it.kind !== "video" && it.kind !== "document" && !it.album && blobs > it.blobCount)))) {
          const prevDay = it && it.day;
          it = W.capture(msg, { media: wanted && opts.media !== false, audio: wanted && opts.audio, video: wanted && opts.video, album: wanted && opts.album, docs: wanted && opts.docs });
          it.withMedia = wanted;
          if (!it.day && prevDay) it.day = prevDay;
          items.set(id, it);
          if (wanted) {
            pending.push(it.media);
            if (onItem) try { onItem(it, msg); } catch (e) {}
          }
        }
        if (it.day) curDay = it.day;
        else if (curDay) it.day = curDay;
      }
      order = merge(order, ids, direction);
      if (signal.aborted) return;
      await Promise.all(pending); // garante mídia/áudio pegos antes de rolar
    };

    const minDay = () => {
      let min = null;
      for (const it of items.values()) if (it.day && (!min || it.day < min)) min = it.day;
      return min;
    };
    const report = () => onProgress && onProgress({ count: items.size, oldest: minDay() });

    // Quem estava lendo mensagens antigas começa longe do fim: o WhatsApp só tem um
    // trecho carregado e cada descida traz mais um. Desce até o fim parar de mudar.
    const goToEnd = async () => {
      let same = 0;
      let last = "";
      while (same < 3 && !signal.aborted) {
        await waitVisible();
        sc.scrollTop = sc.scrollHeight;
        await sleep(400, signal);
        const all = (W.listEl() || sc).querySelectorAll("[data-id]");
        const newest = all.length ? all[all.length - 1].getAttribute("data-id") : "";
        const key = `${sc.scrollHeight}:${newest}`;
        const atEnd = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4;
        same = atEnd && key === last ? same + 1 : 0;
        last = key;
      }
    };
    let older = false; // sobrou histórico que só existe no celular

    if (opts.fromEl) {
      opts.fromEl.scrollIntoView({ block: "start" });
      await sleep(700, signal);
      let stuck = 0;
      while (!signal.aborted) {
        await pass();
        if (signal.aborted) break;
        report();
        const atBottom = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4;
        if (atBottom) { if (++stuck >= 3) break; } else stuck = 0;
        sc.scrollTop += sc.clientHeight * 0.75;
        await sleep(550, signal);
      }
      const fromIx = order.indexOf(fromId);
      // Nunca cair para "tudo": sem achar a mensagem escolhida, não exporta nada.
      if (fromIx === -1) throw new Error("Não achei a mensagem escolhida na conversa. Role até ela e tente de novo.");
      order = order.slice(fromIx);
    } else {
      await goToEnd();
      await sleep(400, signal);
      let stuck = 0;
      let lastH = 0;
      let asks = 0; // vezes seguidas que pediu mais ao celular sem vir nada
      while (!signal.aborted) {
        await pass();
        if (signal.aborted) break;
        report();
        const oldest = minDay();
        if (opts.startDay && oldest && oldest < opts.startDay) break;
        if (sc.scrollTop <= 2) {
          if (sc.scrollHeight === lastH) stuck++;
          else { stuck = 0; asks = 0; }
          lastH = sc.scrollHeight;
          const prompt = stuck >= 2 ? W.olderPrompt(sc) : null;
          if (prompt && prompt.button && asks < 2) {
            asks++;
            prompt.button.click();
            // O celular pode demorar a mandar.
            for (let t = 0; t < 30 && sc.scrollHeight === lastH && !signal.aborted; t++) await sleep(500, signal);
            if (sc.scrollHeight !== lastH) stuck = 0;
          }
          if (stuck >= 6) { older = !!prompt; break; }
          await sleep(900, signal);
        }
        sc.scrollTop = Math.max(0, sc.scrollTop - sc.clientHeight * 0.75);
        await sleep(550, signal);
      }
    }
    if (signal.aborted) return null;

    // Mensagens que passaram "em branco" (o WhatsApp não chegou a desenhar enquanto
    // estavam na tela): volta nelas, uma a uma, espera desenhar e captura. Só dá
    // para as que ainda estão na página; as outras entram no aviso do resultado.
    const dayBefore = (id) => {
      for (let i = order.indexOf(id) - 1; i >= 0; i--) {
        const it = items.get(order[i]);
        if (it && it.day) return it.day;
      }
      return null;
    };
    const fromIx = fromId ? order.indexOf(fromId) : -1;
    for (const id of order.filter((x) => !items.has(x)).slice(0, 60)) {
      if (signal.aborted) return null;
      await waitVisible();
      if (signal.aborted) return null;
      const msg = [...(W.listEl() || sc).querySelectorAll("[data-id]")].find((m) => m.getAttribute("data-id") === id);
      if (!msg) continue;
      msg.scrollIntoView({ block: "center" });
      for (let t = 0; t < 10 && !W.isRendered(msg); t++) await sleep(200);
      if (!W.isRendered(msg)) continue;
      const day = dayBefore(id);
      const wanted = opts.fromEl ? order.indexOf(id) >= fromIx : inRange(day);
      const it = W.capture(msg, { media: wanted && opts.media !== false, audio: wanted && opts.audio, video: wanted && opts.video, album: wanted && opts.album, docs: wanted && opts.docs });
      it.withMedia = wanted;
      if (!it.day) it.day = day;
      items.set(id, it);
      if (wanted) {
        if (onItem) try { onItem(it, msg); } catch (e) {}
        await it.media;
      }
      report();
    }

    // Preenche dias faltantes com o da mensagem anterior e filtra o período.
    let lastDay = null;
    const result = [];
    let blank = 0;
    order.forEach((id, i) => {
      const it = items.get(id);
      if (!it) return void blank++;
      if (!it.day) it.day = lastDay;
      lastDay = it.day || lastDay;
      it.order = i;
      it.ts = W.toTimestamp(it.day, it.time);
      if (!opts.fromEl && !inRange(it.day)) return;
      if (!opts.fromEl && (opts.startDay || opts.endDay) && !it.day) return;
      result.push(it);
    });
    const days = order.map((id) => items.get(id)?.day).filter(Boolean).sort();
    // (Sem console.warn: o Chrome lista avisos como "erros" da extensão. Quem não
    // carregou vai para stats.blank, que a interface mostra no aviso final.)
    result.stats = { read: order.length, blank, older, withDay: days.length, first: days[0], last: days[days.length - 1] };
    return result;
  };

  W.presetRange = function presetRange(key) {
    const today = startOfToday();
    const k = W.dayKey;
    if (key === "today") return { startDay: k(today), endDay: k(today) };
    if (key === "yesterday") {
      const y = dayBeforeToday();
      return { startDay: k(y), endDay: k(y) };
    }
    if (key === "week") {
      const mon = new Date(today);
      mon.setDate(mon.getDate() - ((today.getDay() + 6) % 7));
      return { startDay: k(mon), endDay: k(today) };
    }
    return { startDay: null, endDay: null };
  };
})();
