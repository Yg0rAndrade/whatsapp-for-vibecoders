// Roda no contexto da página (world: MAIN). Pega o arquivo de uma mensagem pelo
// baixador do próprio WhatsApp Web, sem clicar, tocar nem abrir nada.
//
// É o mesmo caminho do whatsapp-web.js e do wa-js: achar o modelo da mensagem,
// pedir `downloadMedia` (que também pede ao celular o reenvio de um arquivo que já
// saiu do servidor) e ler o arquivo decifrado. Só leitura: nada é enviado.
//
// Os módulos internos mudam de tempos em tempos. Por isso cada acesso é testado, e
// a resposta diz o motivo da falha: com "unavailable", a extensão volta para o jeito
// antigo (clicar como uma pessoa). Ver src/extract.js.
//
// Pedido:   { wav: "media-get", id, msgId }        -> { wav: "media-got", id, blob, name, type, size, reason }
//           { wav: "media-album", id, msgId }      -> { wav: "media-album-got", id, items: [{ id, role }] | null }
//           { wav: "media-cancel" }
// Andamento: { wav: "media-progress", id, got, total, stage: "reupload" | "download" }
(() => {
  if (window.__wavMedia) return;
  window.__wavMedia = true;

  // O WhatsApp troca os timers da página; guarda os originais antes dele carregar.
  const setT = window.setTimeout.bind(window);
  const setI = window.setInterval.bind(window);
  const clearI = window.clearInterval.bind(window);
  const wait = (ms) => new Promise((r) => setT(r, ms));

  const STALL = 45000; // sem nenhum avanço por esse tempo: desiste
  const STALL_AGAIN = 12000; // o celular já não respondeu antes: espera menos
  let phoneSilent = false;
  const running = new Set(); // AbortController de cada pedido

  const post = (msg) => window.postMessage(msg, "*");
  const mod = (name) => {
    try { return window.require(name); } catch (e) { return null; }
  };

  function models() {
    const c = mod("WAWebCollections");
    return c && c.Msg && typeof c.Msg.getModelsArray === "function" ? c.Msg.getModelsArray() : null;
  }
  // O data-id da página já foi a chave inteira ("true_5511…_3EB0…") e hoje é só o final.
  const sameId = (m, dataId) => !!(m.id && m.id.id) && (m.id.id === dataId || dataId.split("_").includes(m.id.id));

  // Onde o WhatsApp guarda o arquivo decifrado depende do tamanho: os grandes ficam só na
  // memória (ou presos à mensagem), os pequenos em disco. O servidor é a última opção: um
  // arquivo que o celular acabou de reenviar dá 404 no endereço antigo.
  async function cached(m) {
    const hash = (m.mediaObject && m.mediaObject.filehash) || m.filehash;
    const held = m.mediaObject && m.mediaObject.mediaBlob;
    const places = [
      () => mod("WAWebMediaInMemoryBlobCache").InMemoryMediaBlobCache.get(hash),
      () => (held && typeof held.forceToBlob === "function" ? held.forceToBlob() : held),
      () => mod("WAWebMediaStore").LruMediaStore.get(hash),
    ];
    for (const look of places) {
      try {
        const found = await look();
        const blob = found instanceof ArrayBuffer ? new Blob([found]) : found;
        if (blob instanceof Blob && blob.size && (!m.size || blob.size === m.size)) return blob;
      } catch (e) {}
    }
    return null;
  }

  // Lê o arquivo já decifrado.
  async function read(m, signal) {
    const kept = await cached(m);
    if (kept) return kept;
    const dl = (mod("WAWebDownloadManager") || {}).downloadManager;
    if (!dl || typeof dl.downloadAndMaybeDecrypt !== "function") throw Object.assign(new Error("sem downloadManager"), { unavailable: true });
    const qpl = { addAnnotations() { return this; }, addPoint() { return this; } }; // medição interna deles
    const buf = await dl.downloadAndMaybeDecrypt({
      directPath: m.directPath,
      encFilehash: m.encFilehash,
      filehash: m.filehash,
      mediaKey: m.mediaKey,
      mediaKeyTimestamp: m.mediaKeyTimestamp,
      type: m.type,
      mimetype: m.mimetype, // sem ele, foto/áudio/vídeo falham
      signal,
      downloadQpl: qpl,
    });
    const blob = buf instanceof Blob ? buf : new Blob([buf], { type: (m.mimetype || "").split(";")[0] });
    if (!blob.size) throw new Error("arquivo vazio");
    if (m.size && blob.size !== m.size) throw new Error(`tamanho diferente: ${blob.size} de ${m.size}`);
    return blob;
  }

  const stageOf = (m) => String((m.mediaData && m.mediaData.mediaStage) || "");

  // Baixa acompanhando o avanço. Termina em sucesso, falha, cancelamento ou parado demais.
  async function download(m, id, signal) {
    let last = "";
    let movedAt = Date.now();
    let timer = null;
    const stalled = new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(new Error("cancelado")), { once: true });
      timer = setI(() => {
        const stage = stageOf(m);
        const got = (m.mediaObject && Number(m.mediaObject.loadedSize)) || 0;
        const reupload = /REUPLOAD/.test(stage);
        if (`${stage}:${got}` !== last) {
          last = `${stage}:${got}`;
          movedAt = Date.now();
          post({ wav: "media-progress", id, got: reupload ? 0 : got, total: m.size || 0, stage: reupload ? "reupload" : "download" });
        }
        if (Date.now() - movedAt > (reupload && phoneSilent ? STALL_AGAIN : STALL)) {
          if (reupload) phoneSilent = true;
          reject(Object.assign(new Error("parado"), { reason: reupload ? "phone" : "timeout" }));
        }
      }, 200);
    });
    stalled.catch(() => {});
    try {
      await Promise.race([m.downloadMedia({ downloadEvenIfExpensive: true, rmrReason: 1, isUserInitiated: true }), stalled]);
      phoneSilent = false;
      if (/ERROR_MISSING/.test(stageOf(m))) throw Object.assign(new Error("não existe mais"), { reason: "gone" });
      return await Promise.race([read(m, signal), stalled]);
    } catch (e) {
      // Saiu do servidor e o celular respondeu que não tem como reenviar: insistir não adianta.
      if (e.name === "MediaNotFoundError") e.reason = "gone";
      throw e;
    } finally {
      clearI(timer);
    }
  }

  async function get({ id, msgId }) {
    const done = (extra) => post({ wav: "media-got", id, blob: null, ...extra });
    const all = models();
    if (!all) return done({ reason: "unavailable", detail: "módulos do WhatsApp não encontrados" });
    const m = all.find((x) => sameId(x, msgId));
    if (!m || !m.mediaKey || typeof m.downloadMedia !== "function")
      return done({ reason: "unavailable", detail: m ? `mensagem sem arquivo (${m.type})` : "mensagem não encontrada" });
    const info = { name: m.filename || null, type: (m.mimetype || "").split(";")[0], size: m.size || 0 };
    const ctl = new AbortController();
    running.add(ctl);
    post({ wav: "media-progress", id, got: 0, total: info.size, stage: "download", name: info.name });
    try {
      let blob = null;
      // Já baixado: sai do cache em milissegundos. Senão, baixa de verdade.
      // (Só do cache, e com prazo: se ele já descartou o arquivo, quem vai à rede é o
      // download(), que desiste quando para de andar.)
      if (/RESOLVED/.test(stageOf(m))) blob = await Promise.race([cached(m), wait(STALL).then(() => null)]);
      if (ctl.signal.aborted) throw new Error("cancelado");
      if (!blob) {
        try {
          blob = await download(m, id, ctl.signal);
        } catch (e) {
          // A rede falha de vez em quando: mais uma tentativa, se não for um "não" definitivo.
          if (ctl.signal.aborted || e.reason || e.unavailable) throw e;
          await wait(800);
          blob = await download(m, id, ctl.signal);
        }
      }
      done({ ...info, blob });
    } catch (e) {
      const reason = ctl.signal.aborted ? "cancel" : e.unavailable ? "unavailable" : e.reason || "error";
      done({ ...info, reason, detail: `${stageOf(m)} ${(e && e.name) || ""} ${String((e && e.message) || e).slice(0, 120)}`.trim() });
    } finally {
      running.delete(ctl);
    }
  }

  // Fotos e vídeos de um álbum: são mensagens próprias, ligadas à mensagem do álbum.
  function album({ id, msgId }) {
    const all = models();
    const parent = all && all.find((x) => sameId(x, msgId));
    const items = parent
      ? all
          .filter((x) => x.parentMsgKey && x.parentMsgKey.id === parent.id.id && x.mediaKey && /^(image|video|gif)$/.test(x.type))
          .map((x, i) => ({ x, i }))
          .sort((a, b) => (a.x.t || 0) - (b.x.t || 0) || a.i - b.i)
          .map(({ x }) => ({ id: x.id.id, role: x.type === "image" ? "image" : "video" }))
      : null;
    post({ wav: "media-album-got", id, items });
  }

  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || typeof e.data.wav !== "string") return;
    if (e.data.wav === "media-get") get(e.data);
    else if (e.data.wav === "media-album") album(e.data);
    else if (e.data.wav === "media-cancel") running.forEach((c) => c.abort());
  });
})();
