// Ícones coloridos da extensão, usados dentro do WhatsApp e no menu da barra do Chrome.
// Cada um é um quadradinho em degradê com o desenho branco por cima; a cor diz o
// assunto (imagem azul, vídeo lilás, áudio verde, arquivo laranja…), a mesma dos
// contadores e das animações.
(() => {
  const W = (window.WAV = window.WAV || {});
  let seq = 0;

  W.COLOR = { text: "#1fa87a", image: "#2f8bf5", video: "#8b5cf6", audio: "#17b65c", document: "#f5822b" };

  const bars = (list) => list.map(([x, h]) => `<path d="M${x} ${12 - h}v${h * 2}"/>`).join("");
  const calendar = '<rect x="6" y="7" width="12" height="10.5" rx="2"/><path d="M6 10.4h12M9.2 5.4v2.6M14.8 5.4v2.6"/>';
  // [cor de cima, cor de baixo, desenho]
  const GLYPH = {
    text: ["#3fd29f", "#128c7e", '<path d="M7 8.5h10M7 12h10M7 15.5h6"/>'],
    image: ["#6cb8ff", "#2f7df0", '<circle cx="9" cy="8.8" r="1.5" fill="#fff" stroke="none"/><path d="M5.8 17l4-5 2.7 3 2-2.2 3.7 4.2Z" fill="#fff" stroke="none"/>'],
    video: ["#b79bff", "#7c4df3", '<path d="M9.6 7.9v8.2l6.8-4.1Z" fill="#fff" stroke-width="1.2"/>'],
    audio: ["#5fe08f", "#12a150", bars([[6.6, 1.4], [9.3, 3.6], [12, 5.4], [14.7, 3.2], [17.4, 1.6]])],
    document: ["#ffb35c", "#f0701d", '<path d="M8 5.5h5.2L16.5 9v9.5H8Z"/><path d="M13 5.7V9.2h3.3M10.2 12.6h4.1M10.2 15.3h4.1"/>'],
    transcribe: ["#ff9ec4", "#e8467c", `${bars([[5.8, 1.6], [8.2, 3.8], [10.6, 2]])}<path d="M13.6 8.6h5M13.6 12h5M13.6 15.4h3"/>`],
    today: ["#ffd166", "#f59f0b", `${calendar}<circle cx="12" cy="14" r="1.6" fill="#fff" stroke="none"/>`],
    yesterday: ["#7dd3fc", "#0e93d1", '<path d="M7.2 9.2A6 6 0 1 1 6.2 13"/><path d="M6.6 5.8v3.7h3.7M12 9v3.3l2.2 1.5"/>'],
    week: ["#b79bff", "#7c4df3", `${calendar}<path d="M9 14h6"/>`],
    all: ["#5fe08f", "#128c7e", '<path d="M8.2 5.8h8.6a1.6 1.6 0 0 1 1.6 1.6v5.4"/><path d="M5.8 9.8A1.6 1.6 0 0 1 7.4 8.2h6.8a1.6 1.6 0 0 1 1.6 1.6v4.4a1.6 1.6 0 0 1-1.6 1.6H9.4l-3.6 2.8Z"/>'],
    custom: ["#ff9ec4", "#e8467c", `${calendar}<path d="M9 14h6M13.4 12.4l1.6 1.6-1.6 1.6"/>`],
    day: ["#ffd166", "#f59f0b", `${calendar}<path d="M12 11.8v3.6M10.4 14l1.6 1.6 1.6-1.6"/>`],
    select: ["#6cb8ff", "#2f7df0", '<path d="M7 12.4l3.4 3.4L17.2 8.6"/>'],
  };

  W.icon = function icon(name, size = 24) {
    if (name === "down") return exportDown(size);
    const [a, b, body] = GLYPH[name] || GLYPH.text;
    const id = `wav-ig${seq++}`;
    return `<svg class="wav-ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="4" y1="1" x2="20" y2="23" gradientUnits="userSpaceOnUse"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
      <rect x="1" y="1" width="22" height="22" rx="7" fill="url(#${id})"/>
      <g fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
  };

  // "Exportar daqui para baixo": o mascote com uma seta azul descendo.
  function exportDown(size) {
    const id = `wav-ig${seq++}`;
    return `<svg class="wav-ico wav-ico-down" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="26" y1="2" x2="4" y2="28" gradientUnits="userSpaceOnUse"><stop stop-color="#1e8c78"/><stop offset="1" stop-color="#5bd884"/></linearGradient>
      <linearGradient id="${id}b" x1="18" y1="14" x2="30" y2="31" gradientUnits="userSpaceOnUse"><stop stop-color="#6cb8ff"/><stop offset="1" stop-color="#2f7df0"/></linearGradient></defs>
      <path d="M11.2 25.2A12 12 0 1 0 4.6 18.6Q5.2 20 4.9 21.4L4 25.8Q3.9 26.5 4.6 26.3L8.8 25.1Q10 24.8 11.2 25.2Z" fill="url(#${id})"/>
      <g fill="none" stroke="#0f4237" stroke-width="1.9" stroke-linecap="round"><path d="M8.6 12.6Q10.5 10.2 12.4 12.6M16.4 12.6Q18.3 10.2 20.2 12.6M11.4 16.4Q13.2 18.6 15.4 17.6"/></g>
      <g class="wav-ico-arrow"><circle cx="23.4" cy="22.6" r="8" fill="url(#${id}b)" stroke="var(--wa-panel, #fff)" stroke-width="1.8"/>
      <path d="M23.4 18.4v8M20 23.2l3.4 3.4 3.4-3.4" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
  }
})();
