// Efeitos (GSAP) que mostram, dentro do WhatsApp, que a extensão está mesmo lendo:
// - um feixe verde varre a conversa na direção em que ela rola;
// - cada mensagem capturada pisca com um contorno verde;
// - cada mídia que chega de verdade (imagem, vídeo, áudio) "voa" da bolha para o
//   cartão de progresso, e o contador dela pula.
// Tudo fica numa camada própria no <body>, sem cliques (pointer-events: none).
// Com "reduzir movimento" ligado no sistema, vira só um fade discreto.
// Regras de GSAP seguidas: só transform/opacity, fromTo com pontos explícitos.
(() => {
  const W = (window.WAV = window.WAV || {});
  const gsap = window.gsap;
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let layer = null;
  let beam = null;
  let beamTl = null;
  let glow = null;
  let target = null; // elemento para onde as mídias voam
  let flashes = 0; // quantos contornos estão na tela (limite para não pesar)
  let top = null; // camada acima do cartão, para o que voa até ele
  let taking = null; // bolha cujo arquivo está saindo agora


  function panelRect() {
    const p = document.querySelector('[data-testid="conversation-panel-messages"]') || document.querySelector("#main");
    return p ? p.getBoundingClientRect() : null;
  }

  function place(node, r) {
    node.style.left = `${r.left}px`;
    node.style.top = `${r.top}px`;
    node.style.width = `${r.width}px`;
    node.style.height = `${r.height}px`;
  }

  // Piscadas de tempos em tempos no mascote do cartão de progresso e da janela.
  setInterval(() => {
    if (!W.fx || document.hidden) return;
    document.querySelectorAll("#wav-stage.show .wav-mascot, #wav-modal.show .wav-mascot").forEach((m) => {
      if (Math.random() < 0.7) W.fx.blink(m);
    });
  }, 2600);

  // direction: "up" (período: rola para cima) ou "down" (daqui para baixo)
  // ---------- "Transcrevendo" por cima do áudio ----------
  // Um véu da cor da bolha cobre o player: a onda dança, um feixe de luz varre, as
  // letras pulam e palavrinhas saem da onda e caem onde o texto vai aparecer.
  // Mora dentro da caixa da extensão (.wav-tr), então rola junto com a conversa.
  const WORDS = ["oi", "então", "olha só", "aí", "beleza", "tipo assim", "né?", "pois é", "certo", "e aí", "tá bom", "sabe?"];
  const listening = new WeakMap(); // caixa -> { node, ctx }

  function stopListen(box) {
    const cur = listening.get(box);
    if (!cur) return;
    listening.delete(box);
    if (cur.ctx) cur.ctx.revert();
    if (!gsap || reduced() || !cur.node.isConnected) return cur.node.remove();
    gsap.to(cur.node, { opacity: 0, duration: 0.25, ease: "power1.out", onComplete: () => cur.node.remove() });
    setTimeout(() => cur.node.remove(), 600); // aba escondida: o GSAP para, o véu não fica
  }

  function startListen(box, label) {
    const cur = listening.get(box);
    if (cur) { // só mudou a etapa
      if (cur.node.dataset.label !== label) setLabel(cur.node, label);
      return;
    }
    const player = box.parentElement && box.parentElement.firstElementChild;
    const h = player && player !== box ? player.getBoundingClientRect().height : 0;
    if (h < 30) return;
    const node = document.createElement("div");
    node.className = "wav-live";
    node.setAttribute("aria-hidden", "true"); // o botão já diz a etapa para o leitor de tela
    node.style.height = `${Math.round(h)}px`;
    node.innerHTML =
      `<span class="wav-live-beam"></span><span class="wav-live-label"></span>` +
      `<span class="wav-live-wave">${"<i></i>".repeat(30)}</span>` +
      `<span class="wav-live-words">${"<b></b>".repeat(4)}</span>`;
    box.append(node);
    setLabel(node, label);
    const state = { node, ctx: null };
    listening.set(box, state);
    if (!gsap || reduced()) return;
    state.ctx = gsap.context(() => {
      const q = (s) => [...node.querySelectorAll(s)];
      const w = node.clientWidth;
      gsap.fromTo(node, { opacity: 0 }, { opacity: 1, duration: 0.25 });
      q(".wav-live-wave i").forEach((bar, i) => {
        gsap.fromTo(bar, { scaleY: 0.18 }, { scaleY: () => gsap.utils.random(0.45, 1), duration: 0.32, ease: "sine.inOut", yoyo: true, repeat: -1, repeatRefresh: true, delay: i * 0.035 });
      });
      gsap.fromTo(node.querySelector(".wav-live-beam"), { x: -90 }, { x: w + 20, duration: 1.5, ease: "sine.inOut", repeat: -1, repeatDelay: 0.15 });
      q(".wav-live-words b").forEach((word, i, all) => {
        const tl = gsap.timeline({ repeat: -1, delay: i * 0.55, onRepeat: () => next() });
        const next = () => {
          const free = WORDS.filter((t) => !all.some((o) => o.textContent === t)); word.textContent = free[Math.floor(Math.random() * free.length)];
          word.style.left = `${Math.round(((i + 0.15 + Math.random() * 0.4) / all.length) * 88 + 2)}%`;
        };
        next();
        tl.fromTo(word, { y: 0, scale: 0.4, opacity: 0, rotation: i % 2 ? 8 : -8 }, { y: 14, scale: 1, opacity: 1, rotation: 0, duration: 0.5, ease: "back.out(2.2)" })
          .to(word, { y: 40, opacity: 0, duration: 0.7, ease: "power1.in" }, "+=0.5")
          .to({}, { duration: 0.5 });
      });
    });
  }

  function setLabel(node, label) {
    node.dataset.label = label;
    const el = node.querySelector(".wav-live-label");
    el.textContent = "";
    for (const ch of `${label}…`) {
      const s = document.createElement("span");
      s.textContent = ch === " " ? "\u00a0" : ch;
      el.append(s);
    }
    if (!gsap || reduced()) return;
    const run = () => gsap.fromTo(el.children, { y: 0 }, { y: -4, duration: 0.28, ease: "sine.out", yoyo: true, repeat: -1, repeatDelay: 0.7, stagger: { each: 0.045 } });
    const cur = listening.get(node.parentElement);
    if (cur && cur.ctx) cur.ctx.add(run);
    else requestAnimationFrame(() => { const c = listening.get(node.parentElement); if (c && c.ctx) c.ctx.add(run); });
  }

  W.fx = {
    // label: etapa ("Transcrevendo"); null tira a animação.
    listen(box, label) {
      if (label) startListen(box, label);
      else stopListen(box);
    },

    // O texto pronto aparece palavra por palavra e depois volta a ser texto puro.
    words(body) {
      if (!gsap || reduced() || !body) return;
      const text = body.textContent;
      const parts = text.split(/(\s+)/);
      if (parts.length > 400) return;
      body.textContent = "";
      const spans = [];
      for (const p of parts) {
        if (!p.trim()) { body.append(p); continue; }
        const s = document.createElement("span");
        s.className = "wav-word";
        s.textContent = p;
        body.append(s);
        spans.push(s);
      }
      const done = () => { if (spans[0] && spans[0].parentNode === body) body.textContent = text; };
      gsap.fromTo(spans, { opacity: 0, y: -8, scale: 0.8 }, { opacity: 1, y: 0, scale: 1, duration: 0.35, ease: "back.out(2)", stagger: { amount: Math.min(1.4, spans.length * 0.07) }, onComplete: done });
      setTimeout(done, 2500);
    },

    start(targetEl, direction = "up") {
      this.stop(true);
      target = targetEl;
      const r = panelRect();
      if (!r || !gsap) return;
      layer = document.createElement("div");
      layer.id = "wav-fx";
      glow = document.createElement("div");
      glow.className = "wav-fx-glow";
      place(glow, r);
      layer.append(glow);
      top = document.createElement("div");
      top.id = "wav-fx-top";
      document.body.append(layer, top);
      if (reduced()) {
        gsap.fromTo(glow, { opacity: 0 }, { opacity: 0.6, duration: 0.4 });
        return;
      }
      // O feixe fica DENTRO do contorno da conversa (que corta o que sobra).
      beam = document.createElement("div");
      beam.className = "wav-fx-beam" + (direction === "down" ? " down" : "");
      glow.append(beam);
      gsap.fromTo(glow, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power2.out" });
      gsap.to(glow, { "--wav-glow": 0.35, duration: 1.4, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 0.5 });
      const from = direction === "down" ? -140 : r.height;
      const to = direction === "down" ? r.height : -140;
      beamTl = gsap.timeline({ repeat: -1, repeatDelay: 0.25 });
      beamTl.fromTo(beam, { y: from, opacity: 0 }, { y: (from + to) / 2, opacity: 1, duration: 0.7, ease: "sine.in" }, 0);
      beamTl.fromTo(beam, { y: (from + to) / 2, opacity: 1 }, { y: to, opacity: 0, duration: 0.7, ease: "sine.out" }, 0.7);
    },

    // Mensagem acabou de ser lida.
    captured(msgEl) {
      if (!layer || !gsap || flashes > 10 || !msgEl || !msgEl.isConnected) return;
      const bubble = msgEl.querySelector('[data-testid="msg-container"]') || msgEl;
      const r = bubble.getBoundingClientRect();
      const view = panelRect();
      if (!r.width || !view || r.bottom < view.top || r.top > view.bottom) return;
      const box = document.createElement("div");
      box.className = "wav-fx-flash";
      place(box, r);
      layer.append(box);
      flashes++;
      const done = () => { box.remove(); flashes--; };
      if (reduced()) {
        gsap.fromTo(box, { opacity: 0.8 }, { opacity: 0, duration: 0.6, onComplete: done });
        return;
      }
      gsap.timeline({ onComplete: done })
        .fromTo(box, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.22, ease: "back.out(2)" }, 0)
        .to(box, { opacity: 0, duration: 0.7, ease: "power1.in" }, 0.6);
    },

    // Uma mídia chegou de verdade: voa da bolha até o cartão de progresso.
    // onArrive é chamado quando ela chega (para o contador pular).
    media(msgEl, kind, ok, onArrive) {
      let arrived = false;
      const finish = () => {
        if (!arrived) {
          arrived = true;
          onArrive && onArrive();
        }
      };

      if (!layer || !gsap || !target || !target.isConnected) return finish();

      const toEl = target.querySelector(`.wav-pm[data-kind="${kind}"]`) || target;
      const to = toEl.getBoundingClientRect();
      const view = panelRect();

      let from = null;
      // Procura a bolha conectada atual no DOM (o React pode ter re-renderizado o componente da mensagem)
      let el = msgEl;
      if (!el || !el.isConnected) {
        const id = msgEl && msgEl.getAttribute && msgEl.getAttribute("data-id");
        if (id) {
          el =
            document.querySelector(`[data-id="${CSS.escape ? CSS.escape(id) : id}"]`) ||
            [...document.querySelectorAll("[data-id]")].find((m) => m.getAttribute("data-id") === id);
        }
      }

      if (el && el.isConnected) {
        const bubble = el.querySelector('[data-testid="msg-container"]') || el;
        const r = bubble.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          const vTop = view ? view.top : 0;
          const vBottom = view ? view.bottom : window.innerHeight;
          // Se a bolha estiver na área visível da conversa
          if (r.bottom > vTop - 30 && r.top < vBottom + 30) {
            from = r;
          } else if (view) {
            // A bolha realmente rolou para fora: sai da borda superior ou inferior por onde rolou
            const topBoundary = r.bottom <= vTop - 30;
            from = {
              left: Math.max(view.left + 20, Math.min(view.right - 60, r.left)),
              top: topBoundary ? vTop + 10 : vBottom - 30,
              width: 30,
              height: 30,
            };
          }
        }
      }

      // Se não encontrou de forma alguma, sai discretamente próximo ao topo da lista
      if (!from && view && view.width) {
        from = {
          left: view.left + 40,
          top: Math.max(120, view.top + 30),
          width: 30,
          height: 30,
        };
      }

      if (!from || reduced()) return finish();

      const chip = document.createElement("div");
      chip.className = `wav-fx-chip${ok ? "" : " fail"}${kind === "text" ? " text" : ""}`;
      chip.style.setProperty("--c", W.COLOR[kind] || "#25d366");
      chip.innerHTML = W.icon(kind, 26);
      top.append(chip);

      const sx = from.left + from.width / 2 - 14;
      const sy = from.top + from.height / 2 - 14;
      const ex = (to.width ? to.left + to.width / 2 : window.innerWidth / 2) - 14;
      const ey = (to.height ? to.top + to.height / 2 : 90) - 14;

      // Timer de segurança: nunca deixa o chip preso na tela se houver interrupção
      const timer = setTimeout(() => {
        if (chip.isConnected) {
          chip.remove();
          finish();
        }
      }, 1400);

      const done = () => {
        clearTimeout(timer);
        chip.remove();
        finish();
      };

      gsap.set(chip, { x: sx, y: sy, scale: 0, opacity: 0 });

      const tl = gsap.timeline({ onComplete: done });

      // 1. Surge na origem com pulinho
      tl.to(chip, {
        scale: 1.25,
        opacity: 1,
        duration: 0.2,
        ease: "back.out(2)",
      });

      // 2. Voa até o ícone correspondente no cartão de progresso
      tl.to(chip, {
        x: ex,
        y: ey,
        scale: ok ? 0.6 : 0.35,
        opacity: ok ? 0.95 : 0.2,
        duration: 0.6,
        ease: "power2.inOut",
      });

      // 3. Absorve no ícone
      tl.to(chip, {
        scale: 0.1,
        opacity: 0,
        duration: 0.12,
        ease: "power1.in",
      });
    },

    // Janela abrindo: o cartão sobe e as opções entram uma atrás da outra.
    enter(box, items) {
      if (!gsap || reduced()) return;
      gsap.fromTo(box, { y: 18, scale: 0.97, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.32, ease: "back.out(1.5)", clearProps: "transform" });
      gsap.fromTo(items, { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.32, ease: "power2.out", stagger: 0.035, delay: 0.06, clearProps: "transform,opacity" });
    },

    // Faz um elemento "pular" (contador que acabou de subir).
    pop(node) {
      if (!gsap || !node || reduced()) return;
      gsap.fromTo(node, { scale: 1.35 }, { scale: 1, duration: 0.45, ease: "elastic.out(1, 0.45)" });
    },

    // Fim da leitura: apaga o contorno e o feixe.
    stop(immediate = false) {
      if (taking && taking.ctx) taking.ctx.kill();
      taking = null;
      if (beamTl) beamTl.kill();
      if (glow && gsap) gsap.killTweensOf(glow);
      const old = [layer, top].filter(Boolean);
      beamTl = layer = beam = glow = top = null;
      if (immediate || !gsap || document.hidden) return old.forEach((n) => n.remove());
      gsap.to(old, { opacity: 0, duration: 0.35, onComplete: () => old.forEach((n) => n.remove()) });
    },

    // Mascote pisca (os olhos fecham e abrem).
    blink(root) {
      const eyes = root && root.querySelector(".wav-m-eyes");
      if (!gsap || !eyes || reduced()) return;
      gsap.timeline()
        .to(eyes, { scaleY: 0.1, transformOrigin: "50% 60%", duration: 0.08, ease: "power1.in" })
        .to(eyes, { scaleY: 1, duration: 0.14, ease: "power1.out" });
    },

    // Pulinho feliz (fim da leitura, passar o mouse no botão).
    hop(root) {
      const body = root && (root.querySelector("svg") || root);
      if (!gsap || !body || reduced()) return;
      gsap.timeline()
        .to(body, { y: -5, scaleY: 1.06, scaleX: 0.95, transformOrigin: "50% 100%", duration: 0.18, ease: "power2.out" })
        .to(body, { y: 0, scaleY: 0.92, scaleX: 1.06, duration: 0.16, ease: "power2.in" })
        .to(body, { scaleY: 1, scaleX: 1, duration: 0.35, ease: "elastic.out(1, 0.4)" });
      this.blink(root);
    },

    // ---------- mensagem cujo arquivo está saindo agora ----------
    // Moldura e feixe em cima da bolha, uma etiqueta com o andamento, e um cabo de luz
    // levando os dados da bolha até o cartão.
    take(msgEl, label) {
      this.takeEnd(true);
      const live = W.liveMsg ? W.liveMsg(msgEl) : msgEl;
      const view = panelRect();
      if (!layer || !gsap || !live || !view) return;
      const r = (live.querySelector('[data-testid="msg-container"]') || live).getBoundingClientRect();
      const top = Math.max(r.top, view.top + 2);
      const bottom = Math.min(r.bottom, view.bottom - 2);
      if (!r.width || bottom - top < 16) return;
      const node = document.createElement("div");
      node.className = "wav-fx-take";
      node.innerHTML = `<div class="wav-fx-box"><span class="wav-fx-scan"></span></div><span class="wav-fx-tag"></span>`;
      const box = { left: r.left, top, width: r.width, height: bottom - top };
      place(node, box);
      const card = target && target.isConnected ? target.getBoundingClientRect() : null;
      const tag = node.querySelector(".wav-fx-tag");
      tag.textContent = label;
      tag.style.left = `${this.freeCenter(box, card)}px`;
      layer.append(node);
      taking = { node, ctx: null, label };
      if (reduced()) return;
      taking.ctx = gsap.context(() => {
        gsap.fromTo(node, { opacity: 0, scale: 1.04 }, { opacity: 1, scale: 1, duration: 0.25, ease: "power2.out" });
        gsap.fromTo(node.querySelector(".wav-fx-scan"), { x: -90 }, { x: r.width + 20, duration: 0.95, ease: "sine.inOut", repeat: -1 });
      });
      if (card) this.cable(box, card);
    },
    // Meio da parte da bolha que o cartão não cobre, para a etiqueta não sumir atrás dele.
    freeCenter(box, card) {
      const end = box.left + box.width;
      if (!card || box.top > card.bottom || box.top + box.height < card.top || end <= card.left || box.left >= card.right) return box.width / 2;
      const before = card.left - box.left;
      const after = end - card.right;
      return before >= after ? Math.max(0, before) / 2 : box.width - Math.max(0, after) / 2;
    },
    // Curva entre a lateral da bolha e a lateral mais próxima do cartão.
    cable(from, card) {
      const right = from.left >= card.right - 12;
      const left = from.left + from.width <= card.left + 12;
      if (!right && !left) return; // a bolha está atrás do cartão
      const x1 = right ? from.left : from.left + from.width;
      const x2 = right ? card.right : card.left;
      const y1 = from.top + from.height / 2;
      const y2 = Math.max(card.top + 30, Math.min(card.bottom - 30, y1));
      const mid = (x1 + x2) / 2;
      const d = `M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
      taking.node.insertAdjacentHTML("beforeend",
        `<svg class="wav-fx-cable" style="left:${-from.left}px;top:${-from.top}px" width="${innerWidth}" height="${innerHeight}"><path d="${d}"/><path class="on" d="${d}" pathLength="100"/></svg>`);
      const on = taking.node.querySelector(".on");
      taking.ctx.add(() => gsap.fromTo(on, { strokeDashoffset: 30 }, { strokeDashoffset: -100, duration: 0.8, ease: "none", repeat: -1 }));
    },
    takeProgress(text) {
      if (taking && text) taking.node.querySelector(".wav-fx-tag").textContent = text;
    },
    takeEnd(ok) {
      const t = taking;
      taking = null;
      if (!t) return;
      if (t.ctx) t.ctx.kill(); // para onde está; o sumiço é abaixo
      const { node } = t;
      node.classList.toggle("fail", !ok);
      node.querySelector(".wav-fx-tag").textContent = ok ? "Pronto" : "Não veio";
      if (reduced() || document.hidden) return node.remove();
      gsap.to(node, { opacity: 0, duration: 0.3, delay: ok ? 0.12 : 0.9, onComplete: () => node.remove() });
    },
  };
})();
