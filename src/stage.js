// Tela de exportação: um cartão no topo da conversa que mostra, o tempo todo, o que
// está saindo do WhatsApp. À esquerda, o item de agora (foto, vídeo, arquivo, áudio);
// à direita, o pacote; no meio, feixes com os dados correndo de um para o outro.
// Etapas: ler e baixar -> transcrever -> montar o arquivo -> aviso de concluído.
// (O efeito dos feixes é inspirado no "Animated Beam" do Magic UI, refeito em SVG + GSAP.)
(() => {
  const W = (window.WAV = window.WAV || {});
  const gsap = window.gsap;
  const reduced = () => !gsap || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const KINDS = [["text", "mensagens"], ["image", "fotos"], ["video", "vídeos"], ["audio", "áudios"], ["document", "arquivos"]];
  const BEAMS = ["M0 18C70 18 80 60 200 60", "M0 60H200", "M0 102C70 102 80 60 200 60"];

  const size = (n) => {
    const mb = n / 1048576;
    return mb >= 1 ? `${mb.toLocaleString("pt-BR", { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
  };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  let root = null;
  let ctx = null; // animações contínuas (feixes, partículas, anel)
  let tileTl = null;
  let notice = null; // aviso "Exportação concluída"
  let noticeTimer = null;
  let onCancel = () => {};
  let startedAt = 0;
  let shown = 0; // quantos itens já apareceram (só os primeiros seguram a tela um instante)
  const $ = (sel) => root.querySelector(sel);

  function build() {
    const t = document.createElement("template");
    t.innerHTML = `
      <section id="wav-stage" aria-label="Exportação em andamento">
        <div class="wav-st-top">
          <div><b class="wav-st-title" role="status" aria-live="polite"></b><small class="wav-st-sub"></small></div>
          <button type="button" class="wav-st-cancel">Cancelar</button>
        </div>
        <div class="wav-st-scene" aria-hidden="true">
          <div class="wav-st-src"><span class="wav-st-tile"></span></div>
          <svg class="wav-st-beams" viewBox="0 0 200 120" preserveAspectRatio="none">
            <defs><linearGradient id="wav-st-g" x1="0" x2="1"><stop stop-color="#25d366"/><stop offset=".55" stop-color="#53a6fd"/><stop offset="1" stop-color="#a77bff"/></linearGradient></defs>
            ${BEAMS.map((d) => `<path class="wav-st-rail" d="${d}"/>`).join("")}
            ${BEAMS.map((d) => `<path class="wav-st-pulse" d="${d}" pathLength="100"/>`).join("")}
          </svg>
          <div class="wav-st-bits">${"<i></i>".repeat(9)}</div>
          <div class="wav-st-zip"><span class="wav-pring"></span><span class="wav-plogo">${W.mascot(42)}</span><em>.zip</em></div>
        </div>
        <div class="wav-st-now"><b></b><small></small></div>
        <div class="wav-st-bar"><i></i></div>
        <div class="wav-st-counts">${KINDS.map(([k, label]) => `<span class="wav-pm" data-kind="${k}" style="--c:${W.COLOR[k]}">${W.icon(k, 20)}<i>0</i><small>${label}</small></span>`).join("")}</div>
      </section>`;
    root = t.content.firstElementChild;
    ["keydown", "keyup", "keypress", "mousedown", "pointerdown", "click"].forEach((ev) => root.addEventListener(ev, (e) => e.stopPropagation()));
    $(".wav-st-cancel").addEventListener("click", () => onCancel());
    document.body.append(root);
    window.addEventListener("resize", place);
  }

  // No topo da conversa, centralizado nela (e não na janela, que tem a lista do lado):
  // dá para ver as mensagens passando embaixo.
  function panel() {
    const p = document.querySelector('[data-testid="conversation-panel-messages"]') || document.querySelector("#main");
    return p ? p.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
  }
  function place() {
    if (!root || !root.classList.contains("show")) return;
    const r = panel();
    root.style.left = `${Math.round(r.left + r.width / 2)}px`;
    root.style.top = `${Math.round(r.top + 10)}px`;
    root.style.width = `${Math.min(440, r.width - 24)}px`;
  }

  function animate() {
    if (ctx) ctx.revert();
    ctx = null;
    if (reduced()) return;
    ctx = gsap.context(() => {
      root.querySelectorAll(".wav-st-pulse").forEach((p, i) => {
        gsap.fromTo(p, { strokeDashoffset: 26 }, { strokeDashoffset: -100, duration: 1.5, ease: "sine.inOut", repeat: -1, delay: i * 0.4 });
      });
      gsap.to($(".wav-pring"), { rotation: 360, duration: 2.4, ease: "none", repeat: -1 });
      gsap.to($(".wav-st-src"), { y: -3, duration: 1.3, ease: "sine.inOut", yoyo: true, repeat: -1 });
      // Pedacinhos de dados andando por cima dos feixes.
      const paths = [...root.querySelectorAll(".wav-st-rail")];
      const len = paths.map((p) => p.getTotalLength());
      const area = $(".wav-st-bits").getBoundingClientRect();
      root.querySelectorAll(".wav-st-bits i").forEach((bit, i) => {
        const p = paths[i % 3];
        const pos = { t: 0 };
        gsap.to(pos, {
          t: 1, duration: 1.5 + (i % 4) * 0.2, ease: "sine.in", repeat: -1, delay: i * 0.21,
          onUpdate() {
            const at = p.getPointAtLength(pos.t * len[i % 3]);
            const fade = Math.min(1, pos.t * 6, (1 - pos.t) * 8);
            gsap.set(bit, { x: (at.x / 200) * area.width, y: (at.y / 120) * area.height, rotation: pos.t * 200, scale: 1 - pos.t * 0.45, opacity: fade });
          },
        });
      });
    }, root);
  }

  function phase(name, title) {
    root.dataset.phase = name;
    $(".wav-st-title").textContent = title;
  }
  const sub = (text) => { $(".wav-st-sub").textContent = text || ""; };
  function now(title, detail) {
    $(".wav-st-now b").textContent = title || "";
    $(".wav-st-now small").textContent = detail || "";
  }
  // p: 0 a 1; null = sem medida (a barra corre sozinha).
  function bar(p) {
    const b = $(".wav-st-bar");
    b.classList.toggle("loop", p == null);
    $(".wav-st-bar i").style.transform = p == null ? "" : `scaleX(${Math.max(0.02, Math.min(1, p))})`;
  }

  // O item da esquerda. thumb: miniatura da foto/vídeo, se a bolha tiver uma.
  function tile(kind, thumb) {
    const el = $(".wav-st-tile");
    el.dataset.kind = kind;
    el.style.setProperty("--c", W.COLOR[kind] || W.COLOR.text);
    el.innerHTML = kind === "audio" ? `<span class="wav-st-wave">${"<i></i>".repeat(9)}</span>` : thumb ? "" : W.icon(kind, 38);
    if (thumb && kind !== "audio") {
      const img = document.createElement("img");
      img.alt = "";
      img.src = thumb;
      img.onerror = () => { el.innerHTML = W.icon(kind, 38); };
      el.append(img);
      el.insertAdjacentHTML("beforeend", `<span class="wav-st-badge">${W.icon(kind, 22)}</span>`);
    }
    if (tileTl) tileTl.kill();
    if (reduced()) return;
    tileTl = gsap.timeline().fromTo(el, { scale: 0.6, opacity: 0, rotation: -7 }, { scale: 1, opacity: 1, rotation: 0, duration: 0.38, ease: "back.out(2)" });
    if (kind === "audio")
      tileTl.add(gsap.fromTo(el.querySelectorAll(".wav-st-wave i"), { scaleY: 0.2 }, { scaleY: () => gsap.utils.random(0.5, 1), duration: 0.3, ease: "sine.inOut", yoyo: true, repeat: -1, repeatRefresh: true, stagger: 0.05 }), 0);
  }

  const TITLE = { image: "Foto", video: "Vídeo", audio: "Áudio", document: "Arquivo", album: "Álbum" };

  function hide() {
    if (!root) return;
    const node = root;
    const end = () => {
      node.classList.remove("show");
      if (ctx) ctx.revert();
      if (tileTl) tileTl.kill();
      ctx = tileTl = null;
    };
    if (reduced() || document.hidden) return end();
    gsap.to(node, { opacity: 0, y: -16, scale: 0.97, duration: 0.2, ease: "power1.in", onComplete: end });
  }

  // ---------- aviso "Exportação concluída" ----------
  const SPARKS = ["#25d366", "#53a6fd", "#a77bff", "#ffb02e"];

  function dropNotice() {
    clearTimeout(noticeTimer);
    if (!notice) return;
    if (gsap) gsap.killTweensOf([notice, ...notice.querySelectorAll("*")]);
    notice.remove();
    notice = null;
  }

  function celebrate(info, warn) {
    dropNotice();
    const t = document.createElement("template");
    t.innerHTML = `
      <section id="wav-done" role="status">
        <div class="wav-dn-seal" aria-hidden="true">
          <span class="wav-dn-wave"></span><span class="wav-dn-wave"></span>
          ${"<i></i>".repeat(18)}
          <svg viewBox="0 0 100 100">
            <defs><linearGradient id="wav-dn-g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#25d366"/><stop offset=".6" stop-color="#53a6fd"/><stop offset="1" stop-color="#a77bff"/></linearGradient></defs>
            <circle class="wav-dn-disc" cx="50" cy="50" r="38"/>
            <circle class="wav-dn-ring" cx="50" cy="50" r="45" pathLength="100" transform="rotate(-90 50 50)"/>
            <path class="wav-dn-check" d="M33 51.5 45 63 68 38.5" pathLength="100"/>
          </svg>
        </div>
        <b>Exportação concluída</b>
        <p class="wav-dn-info"></p>
        <p class="wav-dn-more"></p>
      </section>`;
    const node = (notice = t.content.firstElementChild);
    node.querySelector(".wav-dn-info").textContent = info;
    node.querySelector(".wav-dn-more").textContent = warn || "Está na pasta Downloads";
    const r = panel();
    node.style.left = `${Math.round(r.left + r.width / 2)}px`;
    node.style.top = `${Math.round(r.top + r.height / 2)}px`;
    document.body.append(node);

    // Some sozinho. O relógio é do navegador, não da animação: some mesmo se ela travar.
    noticeTimer = setTimeout(() => {
      if (reduced() || document.hidden) return dropNotice();
      gsap.to(node, { opacity: 0, scale: 0.9, y: -14, duration: 0.28, ease: "power2.in" });
      noticeTimer = setTimeout(dropNotice, 320);
    }, warn ? 5500 : 2800);

    if (!gsap) return void (node.style.transform = "translate(-50%, -50%)");
    gsap.set(node, { xPercent: -50, yPercent: -50 });
    if (reduced()) return;
    const all = (sel) => node.querySelectorAll(sel);
    gsap.timeline()
      .fromTo(node, { scale: 0.7, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: "back.out(1.8)" }, 0.12)
      .fromTo(all(".wav-dn-ring"), { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: 0.55, ease: "power2.inOut" }, 0.2)
      .fromTo(all(".wav-dn-disc"), { scale: 0, transformOrigin: "50% 50%" }, { scale: 1, duration: 0.45, ease: "back.out(2.2)" }, 0.45)
      .fromTo(all(".wav-dn-check"), { strokeDashoffset: 101 }, { strokeDashoffset: 0, duration: 0.3, ease: "power2.out" }, 0.68)
      .fromTo(all(".wav-dn-wave"), { scale: 0.8, opacity: 0.55 }, { scale: 2.1, opacity: 0, duration: 0.9, ease: "power2.out", stagger: 0.16 }, 0.7)
      .fromTo(all("b, p"), { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: "power2.out", stagger: 0.07 }, 0.55);
    all(".wav-dn-seal i").forEach((bit, i, list) => {
      const a = (i / list.length) * Math.PI * 2 + gsap.utils.random(-0.15, 0.15);
      const far = gsap.utils.random(75, 125);
      gsap.set(bit, { backgroundColor: SPARKS[i % SPARKS.length], opacity: 0 });
      gsap.timeline({ delay: 0.72 })
        .set(bit, { opacity: 1 })
        .to(bit, { x: Math.cos(a) * far, y: Math.sin(a) * far, rotation: gsap.utils.random(-260, 260), duration: 0.85, ease: "power3.out" })
        .to(bit, { y: "+=26", opacity: 0, scale: 0.4, duration: 0.45, ease: "power1.in" }, "-=0.3");
    });
  }

  W.stage = {
    get el() { return root; },

    open({ subtitle, cancel }) {
      if (!root) build();
      dropNotice();
      onCancel = cancel;
      shown = 0;
      root.querySelectorAll(".wav-pm").forEach((n) => { n.classList.remove("on"); n.querySelector("i").textContent = "0"; });
      if (gsap) gsap.killTweensOf(root);
      root.classList.add("show");
      phase("read", "Exportando a conversa");
      sub(subtitle);
      place();
      if (gsap) gsap.set(root, { xPercent: -50, y: 0, scale: 1, opacity: 1 });
      else root.style.transform = "translateX(-50%)";
      this.idle();
      if (!reduced()) gsap.fromTo(root, { y: -24, scale: 0.95, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.4, ease: "back.out(1.7)" });
      animate();
    },

    sub,
    // Entre um arquivo e outro: só lendo mensagens.
    idle(text) {
      if (root.dataset.phase !== "read") return;
      if ($(".wav-st-tile").dataset.kind !== "text" || !$(".wav-st-tile").children.length) tile("text");
      now(text || "Lendo as mensagens…", "");
      bar(null);
    },

    count(kind, n) {
      const chip = root && $(`.wav-pm[data-kind="${kind}"]`);
      if (!chip) return;
      chip.querySelector("i").textContent = n;
      chip.classList.add("on");
      W.fx.pop(chip.querySelector(".wav-ico"));
    },

    // Um arquivo começou a ser pego.
    item({ kind, name, size: label, thumb, total }) {
      startedAt = performance.now();
      tile(kind === "album" ? "image" : kind, thumb);
      now(name || TITLE[kind], kind === "album" ? `${total} itens` : label || "Pegando o arquivo…");
      bar(null);
    },
    albumStep(i, n) {
      now("Álbum", `${i} de ${n}`);
      bar(i / n);
    },
    bytes({ got, total, stage, name }) {
      if (!root || root.dataset.phase !== "read") return;
      if (name) $(".wav-st-now b").textContent = name;
      if ($(".wav-st-now b").textContent === "Álbum") return; // lá a conta é por foto
      if (stage === "reupload") {
        $(".wav-st-now small").textContent = "Saiu do servidor. Pedindo de novo ao celular…";
        return bar(null);
      }
      if (!total) return;
      $(".wav-st-now small").textContent = got ? `${size(got)} de ${size(total)}` : size(total);
      bar(got ? got / total : null);
    },
    // Quase tudo chega em milissegundos: os primeiros ficam um instante na tela, para dar
    // para ver o que saiu. Depois disso não segura mais nada.
    itemDone(ok) {
      if (ok) bar(1);
      const hold = shown++ < 12 && !reduced() ? 380 - (performance.now() - startedAt) : 0;
      return hold > 0 ? new Promise((r) => setTimeout(r, hold)) : null;
    },

    // Depois da leitura: transcrição e montagem do arquivo.
    step(s) {
      if (!root) return;
      if (s.phase === "transcribe") {
        if (root.dataset.phase !== "transcribe") {
          phase("transcribe", "Transcrevendo os áudios");
          tile("audio");
          now("Ouvindo com a IA do Groq…", "");
        }
        sub(`${s.done} de ${plural(s.total, "áudio pronto", "áudios prontos")}`);
        bar(s.total ? s.done / s.total : null);
        if (s.wait) now("Limite por minuto do Groq", `Continuo sozinho em ${s.wait} s`);
        if (s.text) {
          now(`“${s.text.length > 80 ? `${s.text.slice(0, 80).trim()}…` : s.text}”`, s.author || "");
          W.fx.words($(".wav-st-now b"));
        }
      } else if (s.phase === "zip") {
        if (root.dataset.phase !== "zip") {
          phase("zip", "Montando o arquivo");
          sub("Juntando textos e mídias");
          tile("document");
        }
        now("conversa.md + mídias", `${size(s.got)} de ${size(s.total)}`);
        bar(s.total ? s.got / s.total : null);
      }
    },

    // Acabou: o cartão sai de cena e um aviso aparece no meio da conversa e some sozinho.
    done({ count, media, lost, size: bytes, note }) {
      root.dataset.phase = "done";
      hide();
      const info = [plural(count, "mensagem", "mensagens"), media && plural(media, "mídia", "mídias"), bytes && size(bytes)].filter(Boolean).join(" · ");
      const warn = [lost && `${plural(lost, "mensagem ficou", "mensagens ficaram")} sem o arquivo. O motivo está no conversa.md`, note].filter(Boolean).join(". ");
      celebrate(info, warn);
    },

    hide,
  };
})();
