import React from "react";
import { AbsoluteFill, Audio, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { BODY, C, q, SOMBRA, suave, useT, vaivem } from "./lib";
import tempo from "./tempo.json";
import * as A from "./cenas1";
import * as B from "./cenas2";
import * as T from "./tela";

const VOZ = tempo.cortes.reduce((n, [a, b]) => n + b - a, 0);
export const DURACAO = VOZ + 50;

/** Fundo: cada cor entra num círculo que nasce atrás da câmera. */
const FUNDOS: [number, string][] = [[3.5, C.mint], [20.45, C.cream], [28.95, C.mint], [41.2, C.cream], [46.95, C.mint], [58.8, C.cream], [67.8, C.mint], [91.15, C.night], [153.24, C.mint], [159.45, C.cream]];
const Fundo = () => {
  const { p } = useT();
  return (
    <AbsoluteFill style={{ background: C.mint }}>
      {FUNDOS.map(([s, c]) => { const t = p(s - 0.1, 22, vaivem); return t ? <AbsoluteFill key={s} style={{ background: c, clipPath: `circle(${t * 2100}px at 1650px 800px)` }} /> : null; })}
    </AbsoluteFill>
  );
};

type Quadro = { x: number; y: number; w: number; h: number; r: number; z: number };
const CHEIA: Quadro = { x: 0, y: 0, w: 1920, h: 1080, r: 0, z: 1 };
const LADO: Quadro = { x: 1190, y: 110, w: 660, h: 800, r: 40, z: 1.12 };
const CANTO: Quadro = { x: 1470, y: 590, w: 390, h: 430, r: 34, z: 1.3 };
/* Na hora do menu, que abre à direita, a câmera troca de lado. */
const ESQUERDA: Quadro = { ...CANTO, x: 60 };
const CAM: [number, Quadro][] = [[1.37, CHEIA], [3.5, LADO], [13.95, CANTO], [24.5, CHEIA], [28.85, ESQUERDA], [33.4, CANTO], [58.7, LADO], [67.7, CANTO], [91.1, LADO], [94.95, CANTO], [159.35, LADO]];
const camAgora = (f: number) => { let i = 0; CAM.forEach(([s], j) => { if (f >= q(s)) i = j; }); return i; };

const Camera = () => {
  const f = useCurrentFrame(), { p } = useT();
  const i = camAgora(f), b = CAM[i][1], a = CAM[Math.max(0, i - 1)][1], t = i ? p(CAM[i][0], 20, vaivem) : 1;
  const mix = (k: keyof Quadro) => a[k] + (b[k] - a[k]) * t;
  // aproximação lenta e um passo de zoom depois de cada corte, para a emenda parecer troca de plano
  const salto = (f >= q(82.97) && f < q(91.1)) || (f >= q(114.44) && f < q(124.5)) ? 0.09 : 0;
  const w = mix("w"), h = mix("h"), z = mix("z") + Math.min(0.06, (f - q(CAM[i][0])) * 0.0004) + salto;
  const s = Math.max(w / 1920, h / 1440) * z, vw = 1920 * s, vh = 1440 * s;
  const lim = (v: number, min: number) => Math.min(0, Math.max(min, v));
  const sai = p(161.35, 24, vaivem), borda = interpolate(mix("r"), [0, 34], [0, 8], { extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: mix("x") - borda, top: mix("y") - borda + sai * 1100, width: w + borda * 2, height: h + borda * 2, borderRadius: mix("r") + borda, background: "#fff", boxShadow: borda ? SOMBRA : "none", zIndex: 20 }}>
      <div style={{ position: "absolute", left: borda, top: borda, width: w, height: h, borderRadius: mix("r"), overflow: "hidden" }}>
        <Sequence durationInFrames={VOZ} layout="none">
          <OffthreadVideo src={staticFile("camera-fundo.mp4")} muted style={{ position: "absolute", width: vw, height: vh, maxWidth: "none", left: lim(w / 2 - 870 * s, w - vw), top: lim(h * 0.47 - 650 * s, h - vh) }} />
        </Sequence>
      </div>
    </div>
  );
};

/* Legenda: blocos curtos, quebrados na pontuação */
type P = { f: number; t: string };
const texto = (b: P[]) => b.map((x) => x.t).join(" ");
const BLOCOS: P[][] = [];
(tempo.palavras as [number, string][]).forEach(([s, t]) => {
  const u = BLOCOS[BLOCOS.length - 1], ult = u?.[u.length - 1].t ?? "", w = { f: q(s), t };
  if (!u || /[.?!]$/.test(ult) || (/,$/.test(ult) && texto(u).length > 14) || texto(u).length + t.length > 36) BLOCOS.push([w]);
  else u.push(w);
});
const Legenda = () => {
  const f = useCurrentFrame();
  let i = -1;
  BLOCOS.forEach((b, j) => { if (f >= b[0].f - 1) i = j; });
  if (i < 0 || f > VOZ - 22) return null;
  const b = BLOCOS[i], cam = CAM[camAgora(f)][1], cx = cam === CHEIA ? 960 : cam === LADO ? 600 : cam === ESQUERDA ? 1140 : 740;
  // na IDE o comando digitado fica embaixo: a legenda sobe para não cobrir
  const topo = f >= q(70.9) && f < q(77.3) ? 800 : 958;
  const e = interpolate(f, [b[0].f - 1, b[0].f + 5], [0, 1], { easing: suave, extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: cx - 700, width: 1400, top: topo, textAlign: "center", zIndex: 40 }}>
      <span style={{ display: "inline-block", background: C.ink, borderRadius: 18, padding: "12px 28px 14px", fontFamily: BODY, fontWeight: 700, fontSize: 42, lineHeight: 1.2, whiteSpace: "nowrap", transform: `translateY(${(1 - e) * 14}px) scale(${0.96 + e * 0.04})`, boxShadow: "0 14px 30px -12px rgb(0 0 0 / .55), 0 0 0 2px rgb(255 255 255 / .16)" }}>
        {b.map((w, j) => {
          const agora = f >= w.f && (j === b.length - 1 || f < b[j + 1].f);
          return <span key={j} style={{ color: agora ? "#7fe6ac" : f >= w.f ? "#fff" : "rgb(255 255 255 / .5)" }}>{w.t}{j < b.length - 1 ? " " : ""}</span>;
        })}
      </span>
    </div>
  );
};

const serie = (n: string, v: number, ...ts: number[]) => ts.map((s) => [s, n, v] as [number, string, number]);
const SONS: [number, string, number][] = [
  ...serie("passa", 0.26, 3.5, 13.95, 20.4, 24.5, 28.85, 41.2, 44.9, 46.9, 58.7, 67.7, 91.1, 94.95, 121.5, 153.2, 159.35),
  ...serie("pop", 0.2, 1.95, 3.75, 4.17, 4.59, 5.01, 5.43, 25.9, 26.1, 26.3, 26.5, 22.5, 22.8, 23.1, 54.2, 55.35, 56.5, 64.8, 65.3, 65.85, 71.95, 73.4, 74.35, 75.55, 85.1, 86.85, 88.6),
  ...serie("pop", 0.32, 14.2, 17.75, 19.45, 27.4, 38.95, 39.5, 39.98, 40.45, 45.4, 21.4, 35.7, 51.3, 83.5, 121.2, 116.4, 154.75, 160.3),
  ...serie("tecla", 0.3, 7.1, 7.5, 7.85, 9.5, 10.7, 11.9, 12.9), ...serie("tecla", 0.55, 77.2),
  ...serie("clique", 0.5, 31.0, 33.1, 115.1, 156.95),
  ...serie("pop", 0.3, 41.35), ...serie("pronto", 0.27, 43.2, 66.4, 90.35, 123.6, 157.15),
];

export const Video: React.FC = () => (
  <AbsoluteFill>
    <Fundo />
    <A.CopiarNaMao /><A.Apresenta /><T.Quantidade /><T.ClicaEExporta /><A.ArquivoUnico /><T.Pacote />
    <B.SemExplicar /><T.NaIde /><B.Transcreve /><T.TranscreveNoZap /><B.Loja /><B.Final />
    <Camera />
    <AbsoluteFill style={{ zIndex: 30 }}><A.Cansado /><A.Pergunta /></AbsoluteFill>
    <Legenda />
    <Audio src={staticFile("voz.wav")} />
    {SONS.map(([s, n, v], i) => <Sequence key={i} from={q(s)} durationInFrames={30} layout="none"><Audio src={staticFile(`sfx/${n}.wav`)} volume={v * 0.6} /></Sequence>)}
  </AbsoluteFill>
);
