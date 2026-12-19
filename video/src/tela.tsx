import React from "react";
import { Img, OffthreadVideo, staticFile, useCurrentFrame } from "remotion";
import { Adesivo, BODY, C, Cena, Check, DISPLAY, Em, Faisca, H, Ico, L, q, SOMBRA, useT, vaivem, ZAP } from "./lib";
import dados from "./mouse.json";
import tempo from "./tempo.json";

/* A tela gravada de verdade (public/tela.mp4, já censurada por censurar.py), com zoom onde a ação acontece. */

/** Logo de uma ferramenta num quadradinho branco. */
export const Marca = ({ n, t = 72, s }: { n: string; t?: number; s?: React.CSSProperties }) => (
  <div style={{ width: t, height: t, borderRadius: t * 0.26, background: n === "carcara" ? "#1c1813" : "#fff", display: "grid", placeItems: "center", overflow: "hidden", flex: "none", boxShadow: "0 12px 24px -8px rgb(13 50 37 / .42)", ...s }}>
    <Img src={staticFile(`ia/${n}.${n === "carcara" ? "png" : "svg"}`)} style={{ width: n === "carcara" ? "100%" : "66%", height: n === "carcara" ? "100%" : "66%", objectFit: "contain" }} />
  </div>
);
export const IAS = ["claudecode-color", "hermesagent", "antigravity-color", "cursor", "codex-color", "gemini-color", "githubcopilot", "carcara"];

/** Quadro do vídeo final -> quadro da gravação original (o contrário de q). */
const original = (f: number) => { for (const [a, b] of tempo.cortes) { if (f < b - a) return a + f; f -= b - a; } return -1; };
const MOUSE = dados.mouse as unknown as Record<string, [number, number]>, BALAO = dados.balao as Record<string, number>;
/** Entre 102.9 e 104 a tela fica parada (a primeira tentativa de transcrever falhou). */
const quadroTela = (f: number) => { const k = original(f); return k > 3087 && k < 3120 ? 3087 : k; };

/** O mouse da gravação, redesenhado maior e nítido por cima da censura. */
const Mouse = ({ ate = 999, cliques = [] }: { ate?: number; cliques?: number[] }) => {
  const f = useCurrentFrame(), { p, pulso } = useT(), k = quadroTela(f), pos = MOUSE[k];
  if (!pos || k > ate * 30) return null;
  const c = Math.max(0, ...cliques.map((s) => pulso(s, 9)));
  return (
    <div style={{ position: "absolute", left: pos[0], top: pos[1] }}>
      {cliques.map((s) => { const r = p(s, 18); return r > 0 && r < 1 ? <i key={s} style={{ position: "absolute", left: -50, top: -50, width: 100, height: 100, boxSizing: "border-box", borderRadius: 50, border: "5px solid #21c063", opacity: 1 - r, transform: `scale(${0.2 + r})` }} /> : null; })}
      <i style={{ position: "absolute", left: -23, top: -23, width: 46, height: 46, borderRadius: 23, background: "rgb(255 205 70 / .62)", transform: `scale(${1 - c * 0.25})` }} />
      <svg width="34" height="34" viewBox="0 0 24 24" style={{ position: "absolute", left: -12, top: -11.500, filter: "drop-shadow(0 2px 3px rgb(0 0 0 / .4))" }}><path d="M4 2l15 12.200-6.700.7 3.800 7.400-3 1.500-3.700-7.500L4 21z" fill="#fff" stroke="#111" strokeWidth="1.500" strokeLinejoin="round" /></svg>
    </div>
  );
};

/** Nome e texto de exemplo no balão do áudio transcrito (censurar.py deixa o balão em branco). */
const FALA = "Oi! Testei aqui e o botão de salvar some quando eu abro pelo celular. No computador funciona certinho. Consegue arrumar até amanhã?".split(" ");
const BalaoExemplo = () => {
  const f = useCurrentFrame(), { p, on } = useT(), y = BALAO[quadroTela(f)];
  if (y === undefined) return null;
  const nome: React.CSSProperties = { position: "absolute", color: "#a3184f", fontWeight: 600, fontSize: 16.5, whiteSpace: "nowrap" };
  const foto = (t: number, l: number, topo: number) => <div style={{ position: "absolute", left: l, top: topo, width: t, height: t, borderRadius: t, background: "#7fc7a4", color: "#fff", display: "grid", placeItems: "center", fontWeight: 700, fontSize: t * 0.46 }}>C</div>;
  // a seleção segue o mouse da gravação: arrasta em 117.1, solta em 118.1, seleciona de novo em 120.4
  const sel = on(120.4) && !on(123.6) ? 1 : on(117.1) && !on(118.1) ? p(117.1, 14, vaivem) : 0;
  return (
    <div style={{ position: "absolute", left: 848, top: 166, width: 1712, height: 1192, overflow: "hidden", fontFamily: ZAP, lineHeight: 1.2 }}>
      <div style={{ position: "absolute", left: -848, top: y - 166 }}>
        {foto(35, 876, -138)}
        <div style={{ ...nome, left: 937, top: -130 }}>Cliente</div>
        <div style={{ position: "absolute", left: 937, top: -104, fontSize: 18, color: "#111b21", whiteSpace: "nowrap" }}>Escuta esse áudio aqui</div>
        <div style={{ position: "absolute", left: 1190, top: -94, fontSize: 14, color: "#667781" }}>13:27</div>
        <div style={{ ...nome, left: 933, top: -56 }}>Cliente</div>
        {foto(70, 1264, -31)}
        {on(115.95) && (
          <div style={{ position: "absolute", left: 950, top: 49, width: 372, fontSize: 17, lineHeight: "25px", color: "#111b21" }}>
            {FALA.map((w, i) => { const t = p(115.95 + i * 0.052, 6), s = i / FALA.length < sel; return <span key={i} style={{ opacity: t, background: s ? "#2f66d0" : "none", color: s ? "#fff" : undefined, padding: "3px 0" }}>{w} </span>; })}
          </div>
        )}
      </div>
    </div>
  );
};

/** [segundo em que começa a ir, centro x, centro y, zoom, quadros] no tamanho da gravação (2560 x 1440) */
type Alvo = [number, number, number, number, number?];
const X = 40, Y = 24, W = 1840, A = 1035;
const Tela = ({ alvos, mouseAte, cliques, children }: { alvos: Alvo[]; mouseAte?: number; cliques?: number[]; children?: React.ReactNode }) => {
  const f = useCurrentFrame(), { p } = useT();
  let [, cx, cy, z] = alvos[0];
  for (const [s, x, y, zz, d] of alvos.slice(1)) {
    if (f < q(s)) break;
    const t = p(s, d ?? 24, vaivem);
    cx = L(cx, x, t); cy = L(cy, y, t); z = L(z, zz, t);
  }
  const k = (W / 2560) * z, lim = (v: number, min: number) => Math.min(0, Math.max(min, v));
  return (
    <Em x={X} y={Y} w={W} h={A} s={{ borderRadius: 26, overflow: "hidden", boxShadow: SOMBRA, background: "#111" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: 2560, height: 1440, transformOrigin: "0 0", transform: `translate(${lim(W / 2 - cx * k, W - 2560 * k)}px, ${lim(A / 2 - cy * k, A - 1440 * k)}px) scale(${k})` }}>
        <OffthreadVideo src={staticFile("tela.mp4")} muted style={{ position: "absolute", left: 0, top: 0, width: 2560, height: 1440, maxWidth: "none" }} />
        {children}
        {mouseAte ? <Mouse ate={mouseAte} cliques={cliques} /> : null}
      </div>
    </Em>
  );
};

/** Pílula com ícone, para marcar o que ele está falando por cima da tela. */
const Pilula: React.FC<{ s: number; ico: React.ReactNode; escura?: boolean; tam?: number; children: React.ReactNode }> = ({ s, ico, escura, tam = 40, children }) => {
  const { m } = useT();
  return <div style={{ display: "flex", alignItems: "center", gap: 14, width: "fit-content", transform: `scale(${m(s)})`, background: escura ? C.ink : "#fff", color: escura ? "#fff" : C.ink, borderRadius: 22, padding: "10px 26px 10px 12px", fontFamily: DISPLAY, fontWeight: 800, fontSize: tam, whiteSpace: "nowrap", boxShadow: "0 18px 36px -10px rgb(0 0 0 / .5)" }}>{ico}{children}</div>;
};

/* ---------- Quantidade de mensagens ---------- */
export const Quantidade = () => {
  const { p, m } = useT();
  return (
    <Cena de={20.45} ate={24.65}>
      <Tela mouseAte={25} alvos={[[20.4, 1280, 720, 1], [21.0, 1280, 640, 1.1, 80]]} />
      <Em x={90} y={250} s={{ transform: `scale(${m(21.4)})`, background: "#fff", borderRadius: 40, padding: "26px 46px 34px", boxShadow: SOMBRA }}>
        <div style={{ ...H, fontSize: 210, fontVariantNumeric: "tabular-nums" }}>{Math.round(p(21.5, 56, vaivem) * 62)}</div>
        <div style={{ ...H, fontSize: 56, color: C.link }}>mensagens hoje</div>
      </Em>
      <Em x={90} y={655} s={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Pilula s={22.5} ico={<Ico n="audios" t={56} />} tam={36}>22 áudios</Pilula>
        <Pilula s={22.8} ico={<Ico n="videos" t={56} />} tam={36}>3 vídeos</Pilula>
        <Pilula s={23.1} ico={<Ico n="fotos" t={56} />} tam={36}>1 foto</Pilula>
      </Em>
    </Cena>
  );
};

/* ---------- Clique e exportação ---------- */
const TIPOS: [string, string, number][] = [["mensagens", "Texto", 38.95], ["videos", "Vídeo", 39.5], ["audios", "Áudio", 39.98], ["arquivos", "Arquivo", 40.45]];
export const ClicaEExporta = () => {
  const { m } = useT();
  return (
    <Cena de={28.95} ate={41.3}>
      <Tela mouseAte={33.9} cliques={[31.0, 33.1]} alvos={[[28.9, 1280, 720, 1], [30.2, 1950, 620, 1.8, 32], [33.35, 1704, 379, 1.9, 20], [36.2, 1704, 379, 2.05, 90]]} />
      {TIPOS.map(([i, n, s], j) => (
        <Em key={i} x={84 + (j % 2) * 232} y={250 + Math.floor(j / 2) * 262} w={216} s={{ transform: `scale(${m(s)})`, background: "#fff", borderRadius: 30, padding: "24px 0 20px", boxShadow: SOMBRA, textAlign: "center" }}>
          <Ico n={i} t={130} s={{ margin: "0 auto 10px" }} /><div style={{ ...H, fontSize: 40 }}>{n}</div>
        </Em>
      ))}
      <Em x={620} y={815}><Adesivo s={35.7} rot={-2} tam={48}>Lê e guarda tudo sozinho</Adesivo></Em>
    </Cena>
  );
};

/* ---------- O que tem no arquivo ---------- */
export const Pacote = () => (
  <Cena de={46.95} ate={58.8}>
    <Tela alvos={[[46.9, 1700, 765, 1.6], [47.75, 1430, 600, 1.4, 22], [52.2, 1330, 470, 1.9, 34]]} />
    <Em x={1240} y={70}><Adesivo s={51.3} rot={3} tam={50}>Feito para a IA ler</Adesivo></Em>
    <Em x={560} y={620} s={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <Pilula s={54.2} ico={<Ico n="mensagens" t={60} />}>A conversa inteira</Pilula>
      <Pilula s={55.35} ico={<Ico n="selecao" t={60} />}>Todas as mensagens</Pilula>
      <Pilula s={56.5} ico={<div style={{ display: "flex", gap: 8 }}><Ico n="audios" t={60} /><Ico n="fotos" t={60} /><Ico n="videos" t={60} /></div>}>Mídias por tipo</Pilula>
    </Em>
  </Cena>
);

/* ---------- Na IDE ---------- */
const IDES: [string, string, number][] = [["carcara", "Carcará Code", 71.95], ["vscode", "VS Code", 73.4], ["antigravity-color", "Antigravity", 74.35], ["cursor", "Cursor", 75.55]];
const FAZ: [string, number, number][] = [["Pega os arquivos", 84.0, 85.1], ["Transcreve os áudios", 85.85, 86.85], ["Entende o que tem dentro", 87.3, 88.6], ["Começa a executar", 89.3, 90.4]];
export const NaIde = () => {
  const { m, p, on, f, pulso } = useT(), some = 1 - p(80.2, 10);
  return (
    <Cena de={67.8} ate={91.15}>
      <Tela mouseAte={70.6} alvos={[[67.7, 1950, 379, 1.9], [69.55, 1280, 720, 1, 22], [71.0, 853, 960, 1.5, 26], [77.15, 853, 480, 1.5, 24]]} />
      <Em x={200} y={130} s={{ display: "grid", gridTemplateColumns: "auto auto", gap: "22px 26px", opacity: 1 - p(76.9, 8) }}>
        {IDES.map(([n, t, s], i) => <Pilula key={n} s={s} escura={i === 0} tam={50} ico={<Marca n={n} t={84} s={{ boxShadow: i ? "0 0 0 2px #e3ece7" : "none" }} />}>{t}</Pilula>)}
      </Em>
      <div style={{ opacity: p(76.7, 8) * (1 - p(78.0, 10)) }}>
        <Em x={640} y={440} w={270} h={124} s={{ background: "#fff", borderRadius: 24, display: "grid", placeItems: "center", fontFamily: BODY, fontWeight: 800, fontSize: 46, color: C.ink, boxShadow: `0 ${14 - pulso(77.2, 10) * 12}px 0 #a9cdb8, 0 30px 40px -8px rgb(0 0 0 / .6)`, transform: `translateY(${pulso(77.2, 10) * 12}px)` }}>Enter ↵</Em>
      </div>
      {some > 0 && on(78.0) && <Em x={1300} y={110} s={{ opacity: some }}><Pilula s={78.0} tam={44} ico={<Marca n="claudecode-color" t={74} />}>Claude Code</Pilula></Em>}
      <Em x={1296} y={84} w={548} s={{ boxSizing: "border-box", background: "#fff", borderRadius: 32, padding: "24px 30px", boxShadow: "0 30px 60px -10px rgb(0 0 0 / .7)", transform: `scale(${m(83.5, 15)})`, transformOrigin: "100% 0" }}>
        {FAZ.map(([t, a, b]) => (
          <div key={t} style={{ display: "flex", alignItems: "center", gap: 18, height: 98, ...H, fontSize: 35, whiteSpace: "nowrap", opacity: 0.28 + 0.72 * p(a, 8) }}>
            {on(b) ? <div style={{ transform: `scale(${m(b)})`, height: 48 }}><Check t={48} /></div> : <i style={{ boxSizing: "border-box", width: 48, height: 48, borderRadius: 24, border: `6px solid ${C.mint2}`, borderTopColor: on(a) ? "#12a150" : C.mint2, transform: `rotate(${on(a) ? f * 14 : 0}deg)` }} />}{t}
          </div>
        ))}
      </Em>
    </Cena>
  );
};

/* ---------- Transcrevendo no WhatsApp ---------- */
export const TranscreveNoZap = () => {
  const { m, p, on, pulso } = useT(), voa = p(121.5, 24, vaivem);
  return (
    <Cena de={95.0} ate={124.75}>
      <Tela mouseAte={125} cliques={[115.1, 117.1, 120.3]} alvos={[[94.9, 1280, 720, 1], [98.2, 1500, 800, 1.35, 30], [100.0, 1280, 890, 2.1, 40], [115.9, 1280, 890, 2.25, 60]]}><BalaoExemplo /></Tela>
      <Em x={1110} y={150}><Adesivo s={116.4} rot={4} tam={58} cor={C.rosa} texto="#5c1230">Em segundos</Adesivo></Em>
      {voa > 0 && voa < 1 && <Em x={L(470, 1180, voa)} y={L(620, 440, voa) - Math.sin(voa * Math.PI) * 130} w={360} h={84} s={{ borderRadius: 18, background: "#2f66d8", boxShadow: "0 20px 40px rgb(0 0 0 / .4)", opacity: 1 - voa * 0.3, transform: `rotate(${Math.sin(voa * 3.14) * 8}deg)` }} />}
      <Em x={1120} y={380} s={{ transform: `scale(${m(121.2) * (1 + pulso(122.3, 12) * 0.08)})`, transformOrigin: "20% 50%", background: C.ink, color: "#fff", borderRadius: 32, padding: "24px 36px", boxShadow: "0 30px 60px -10px rgb(0 0 0 / .6)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, ...H, color: "#fff", fontSize: 54, whiteSpace: "nowrap" }}>{on(123.6) ? <div style={{ transform: `scale(${m(123.6)})`, height: 58 }}><Check t={58} cor="#21c063" /></div> : <Faisca t={58} cor="#7fdcae" />}{on(123.6) ? "Problema resolvido" : "Sua IA"}</div>
        <div style={{ display: "flex", gap: 12, marginTop: 18 }}>{IAS.slice(0, 5).map((n) => <Marca key={n} n={n} t={62} s={{ boxShadow: "none" }} />)}</div>
      </Em>
    </Cena>
  );
};

/** "Sua IA" no meio, com as ferramentas girando em volta. */
export const SuaIA = ({ s, x, y }: { s: number; x: number; y: number }) => {
  const { m, f } = useT(), k = m(s);
  return (
    <div style={{ position: "absolute", left: x, top: y }}>
      <svg width={420} height={460} style={{ position: "absolute", left: -210, top: -230, opacity: k * 0.5 }}><ellipse cx={210} cy={230} rx={158} ry={184} fill="none" stroke={C.link} strokeWidth={3} strokeDasharray="3 12" strokeLinecap="round" /></svg>
      <div style={{ position: "absolute", left: -96, top: -84, width: 192, height: 168, borderRadius: 38, background: C.night, color: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, ...H, fontSize: 42, transform: `scale(${k})`, boxShadow: SOMBRA }}><span style={{ height: 62 }}><Faisca t={62} cor="#7fdcae" /></span><span style={{ color: "#fff" }}>Sua IA</span></div>
      {IAS.map((n, i) => {
        const a = (i / IAS.length) * Math.PI * 2 - Math.PI / 2 + (f - q(s)) * 0.014, kk = m(s + 0.25 + i * 0.1);
        return <div key={n} style={{ position: "absolute", left: Math.cos(a) * 158 * kk - 39, top: Math.sin(a) * 184 * kk - 39, transform: `scale(${kk})` }}><Marca n={n} t={78} /></div>;
      })}
    </div>
  );
};
