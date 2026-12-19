import React from "react";
import { Easing, Img, interpolate, spring, staticFile, useCurrentFrame } from "remotion";
import { loadFont } from "@remotion/fonts";
import tempo from "./tempo.json";

loadFont({ family: "Bricolage", url: staticFile("bricolage-grotesque-latin.woff2"), weight: "600 800" });
loadFont({ family: "Jakarta", url: staticFile("plus-jakarta-sans-latin.woff2"), weight: "400 800" });
loadFont({ family: "JetBrains", url: staticFile("jetbrains-mono-latin.woff2"), weight: "400 600" });

export const FPS = 30;
export const DISPLAY = "Bricolage", BODY = "Jakarta", MONO = "JetBrains", ZAP = '"Segoe UI", system-ui';
export const C = { mint: "#dff0e5", mint2: "#c5e3d0", ink: "#12382b", soft: "#35584a", link: "#0c6b45", cream: "#f5f1ea", night: "#10312a", rosa: "#ff9ec4" };
export const SOMBRA = "0 2px 0 rgb(13 50 37 / .08), 0 30px 70px -14px rgb(13 50 37 / .34)";

/** Converte o segundo da gravação original no quadro do vídeo final (os cortes já saem da conta). */
export const q = (s: number) => {
  let acc = 0;
  for (const [a, b] of tempo.cortes) {
    const f = s * FPS;
    if (f < a) return acc;
    if (f < b) return Math.round(acc + f - a);
    acc += b - a;
  }
  return Math.round(acc + s * FPS - tempo.cortes[tempo.cortes.length - 1][1]);
};
export const suave = Easing.bezier(0.22, 1, 0.36, 1);
export const vaivem = Easing.bezier(0.65, 0, 0.35, 1);

export const useT = () => {
  const f = useCurrentFrame();
  return {
    f,
    /** 0 a 1 a partir do segundo s, em d quadros */
    p: (s: number, d = 16, e = suave) => interpolate(f, [q(s), q(s) + d], [0, 1], { easing: e, extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
    /** mola, com um pulinho */
    m: (s: number, damping = 13) => (f < q(s) ? 0 : spring({ frame: f - q(s), fps: FPS, config: { damping, stiffness: 170, mass: 0.7 } })),
    on: (s: number) => f >= q(s),
    /** pulso rápido de 0 a 1 a 0 */
    pulso: (s: number, d = 12) => { const x = (f - q(s)) / d; return x < 0 || x > 1 ? 0 : Math.sin(x * Math.PI); },
  };
};

export const Cena: React.FC<{ de: number; ate: number; children: React.ReactNode }> = ({ de, ate, children }) => {
  const f = useCurrentFrame(), a = q(de), b = q(ate);
  if (f < a || f >= b) return null;
  const i = interpolate(f, [a, a + 12], [0, 1], { easing: suave, extrapolateRight: "clamp" });
  const o = interpolate(f, [b - 8, b], [0, 1], { easing: Easing.in(Easing.cubic), extrapolateLeft: "clamp" });
  return <div style={{ position: "absolute", inset: 0, opacity: i * (1 - o), transform: `translateY(${(1 - i) * 50 - o * 40}px)` }}>{children}</div>;
};

export const Em: React.FC<{ x: number; y: number; w?: number; h?: number; s?: React.CSSProperties; children?: React.ReactNode }> = ({ x, y, w, h, s, children }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, ...s }}>{children}</div>
);
export const Ico = ({ n, t = 64, s }: { n: string; t?: number; s?: React.CSSProperties }) => <Img src={staticFile(`site/icone-${n}.svg`)} style={{ width: t, height: t, display: "block", flex: "none", ...s }} />;
export const Logo = ({ t = 64, s }: { t?: number; s?: React.CSSProperties }) => <Img src={staticFile("site/logo.svg")} style={{ width: t, height: t, display: "block", flex: "none", ...s }} />;
export const Check = ({ t = 40, cor = "#12a150" }: { t?: number; cor?: string }) => (
  <svg width={t} height={t} viewBox="0 0 24 24" style={{ flex: "none" }}><circle cx="12" cy="12" r="12" fill={cor} /><path d="M6.8 12.4l3.4 3.4 7-7.2" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const Faisca = ({ t = 48, cor = "#fff" }: { t?: number; cor?: string }) => (
  <svg width={t} height={t} viewBox="0 0 24 24" style={{ flex: "none" }}><path fill={cor} d="M11 2c.9 5.6 3.4 8.1 9 9-5.600.9-8.100 3.400-9 9-.9-5.600-3.400-8.100-9-9 5.600-.9 8.100-3.400 9-9zM19.500 15.500c.35 2.100 1.200 3 3.300 3.300-2.100.35-3 1.200-3.300 3.300-.35-2.100-1.200-3-3.300-3.300 2.100-.35 3-1.200 3.300-3.300z" /></svg>
);
export const Adesivo: React.FC<{ s: number; rot?: number; cor?: string; texto?: string; tam?: number; children: React.ReactNode }> = ({ s, rot = -4, cor = C.ink, texto = "#fff", tam = 46, children }) => {
  const { m } = useT(); const k = m(s, 10);
  return <div style={{ display: "inline-block", opacity: k ? 1 : 0, transform: `rotate(${rot * k}deg) scale(${k})`, background: cor, color: texto, fontFamily: DISPLAY, fontWeight: 800, fontSize: tam, padding: ".28em .62em .34em", borderRadius: 16, whiteSpace: "nowrap", boxShadow: "0 14px 30px -10px rgb(13 50 37 / .5)" }}>{children}</div>;
};

/** Cursor que passa pelos pontos [segundo, x, y] e clica nos segundos dados. */
export const Cursor = ({ pontos, cliques = [], some }: { pontos: [number, number, number][]; cliques?: number[]; some?: number }) => {
  const { f, pulso, p, on } = useT();
  if (!on(pontos[0][0] - 0.3) || (some && on(some))) return null;
  const ts = pontos.map((a) => q(a[0])), o = { easing: vaivem, extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
  const x = interpolate(f, ts, pontos.map((a) => a[1]), o), y = interpolate(f, ts, pontos.map((a) => a[2]), o);
  const c = Math.max(0, ...cliques.map((s) => pulso(s, 9)));
  return (
    <div style={{ position: "absolute", left: x, top: y, zIndex: 50, opacity: p(pontos[0][0] - 0.3, 6) }}>
      {cliques.map((s) => { const r = p(s, 16); return r > 0 && r < 1 ? <div key={s} style={{ position: "absolute", left: -60, top: -60, width: 120, height: 120, borderRadius: 60, border: "6px solid #21c063", opacity: 1 - r, transform: `scale(${0.2 + r})` }} /> : null; })}
      <svg width="58" height="58" viewBox="0 0 24 24" style={{ position: "absolute", left: -10, top: -5, transform: `scale(${1 - c * 0.22})`, transformOrigin: "10px 5px", filter: "drop-shadow(0 5px 7px rgb(0 0 0 / .35))" }}><path d="M4 2l15 12.200-6.700.7 3.800 7.400-3 1.500-3.700-7.500L4 21z" fill="#111" stroke="#fff" strokeWidth="1.500" strokeLinejoin="round" /></svg>
    </div>
  );
};

export const Janela: React.FC<{ x: number; y: number; w: number; h: number; url?: string; escura?: boolean; extra?: React.ReactNode; s?: React.CSSProperties; children: React.ReactNode }> = ({ x, y, w, h, url, escura, extra, s, children }) => (
  <Em x={x} y={y} w={w} h={h} s={{ borderRadius: 22, overflow: "hidden", background: escura ? "#0e1513" : "#fff", boxShadow: SOMBRA, ...s }}>
    <div style={{ height: 62, background: escura ? "#1a2420" : "#e9efe9", display: "flex", alignItems: "center", gap: 11, padding: "0 22px" }}>
      {["#ff6a5e", "#f6bd3b", "#3fc55a"].map((c) => <i key={c} style={{ width: 16, height: 16, borderRadius: 8, background: c }} />)}
      {url && <div style={{ flex: 1, marginLeft: 16, height: 38, borderRadius: 19, background: escura ? "#0e1513" : "#fff", color: escura ? "#b4cdc0" : C.soft, font: `600 20px/38px ${BODY}`, padding: "0 20px" }}>{url}</div>}
      {extra}
    </div>
    <div style={{ position: "relative", height: h - 62, overflow: "hidden" }}>{children}</div>
  </Em>
);
export const H: React.CSSProperties = { fontFamily: DISPLAY, fontWeight: 800, color: C.ink, letterSpacing: "-.02em", lineHeight: 1.04 };
export const L = (a: number, b: number, t: number) => a + (b - a) * t;
