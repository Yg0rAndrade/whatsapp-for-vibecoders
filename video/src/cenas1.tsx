import React from "react";
import { interpolate } from "remotion";
import { Adesivo, BODY, C, Cena, DISPLAY, Em, Faisca, H, Ico, L, Logo, MONO, SOMBRA, useT, vaivem } from "./lib";
import { IAS, Marca, SuaIA } from "./tela";
import { Balao, CONVERSA } from "./zap";

/* ---------- 1. O problema ---------- */
export const Cansado = () => {
  const { p, m, f } = useT();
  const carga = interpolate(p(2.0, 34, vaivem), [0, 1], [0.82, 0.08]), baixa = carga < 0.3;
  return (
    <Cena de={1.8} ate={3.6}>
      <Em x={1330} y={330} s={{ transform: `scale(${m(1.9)}) rotate(${baixa ? Math.sin(f * 1.3) * 1.6 : 0}deg)` }}>
        <div style={{ boxSizing: "border-box", position: "relative", width: 350, height: 170, border: `14px solid ${C.ink}`, borderRadius: 38, padding: 12, background: "rgb(255 255 255 / .6)" }}>
          <div style={{ width: `${carga * 100}%`, height: "100%", borderRadius: 14, background: baixa ? "#ff5a4f" : "#3fd07c" }} />
          <div style={{ position: "absolute", right: -40, top: 44, width: 20, height: 54, borderRadius: "0 12px 12px 0", background: C.ink }} />
        </div>
        <div style={{ ...H, fontSize: 88, marginTop: 18 }}>Cansado?</div>
      </Em>
    </Cena>
  );
};

const PILHA = [0, 1, 2, 4, 7];
const COPIAS = [7.1, 7.5, 7.85, 9.5, 10.7, 11.9, 12.9];
export const CopiarNaMao = () => {
  const { p, m, on, pulso } = useT();
  const n = COPIAS.filter(on).length, tecla = Math.max(0, ...COPIAS.map((s) => pulso(s, 8)));
  return (
    <Cena de={3.55} ate={14.0}>
      <Em x={70} y={44} s={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {PILHA.map((i, j) => {
          const k = m(3.75 + j * 0.42), sel = n > 0 && (n - 1) % 5 === j;
          return (
            <div key={i} style={{ opacity: k, transform: `translateX(${(1 - k) * -120}px) scale(${0.85 + k * 0.15})`, transformOrigin: "left center" }}>
              <Balao m={CONVERSA[i]} s={{ outline: sel ? "5px solid #2f8bf5" : "none", boxShadow: "0 12px 26px -8px rgb(13 50 37 / .3)" }} />
            </div>
          );
        })}
      </Em>
      <Em x={70} y={780} s={{ opacity: p(5.9) }}>
        <div style={{ ...H, fontSize: 58 }}>{n ? `${n} de 62 copiadas` : "62 mensagens novas"}</div>
        <div style={{ width: 620, height: 16, borderRadius: 8, background: "#b3d8c1", marginTop: 16 }}>
          <div style={{ width: `${(n / 62) * 100}%`, height: 16, borderRadius: 8, background: "#ff5a4f" }} />
        </div>
      </Em>
      <Em x={735} y={110} s={{ display: "flex", gap: 16, opacity: p(6.7, 8) }}>
        {["Ctrl", n % 2 ? "C" : "V"].map((c, i) => (
          <div key={i} style={{ minWidth: 68, padding: "0 22px", height: 104, borderRadius: 20, background: "#fff", display: "grid", placeItems: "center", fontFamily: BODY, fontWeight: 800, fontSize: 42, color: C.ink, boxShadow: `0 ${12 - tecla * 10}px 0 #a9cdb8, 0 24px 30px -8px rgb(13 50 37 / .3)`, transform: `translateY(${tecla * 10}px)` }}>{c}</div>
        ))}
      </Em>
      <SuaIA s={6.8} x={920} y={520} />
      <Em x={735} y={800} w={400} s={{ opacity: p(12.2), transform: `scale(${0.9 + m(12.2) * 0.1})`, textAlign: "center", fontFamily: BODY, fontWeight: 700, fontSize: 30, lineHeight: 1.3, color: "#a3184f" }}>“Pode me dar mais contexto?”</Em>
      {COPIAS.map((s, i) => {
        const t = p(s, 18, vaivem);
        return t > 0 && t < 1 ? <Em key={s} x={L(330, 850, t)} y={L([80, 230, 440, 540, 640][i % 5], 495, t) - Math.sin(t * Math.PI) * 90} w={150} h={46} s={{ borderRadius: 12, background: "#2f8bf5", opacity: 1 - t * 0.4, boxShadow: SOMBRA }} /> : null;
      })}
    </Cena>
  );
};

/* ---------- 2. Apresentação ---------- */
export const Apresenta = () => {
  const { m, p, f } = useT(), k = m(14.15, 9);
  return (
    <Cena de={14.0} ate={20.5}>
      <Em x={110} y={210} s={{ transform: `scale(${k}) rotate(${(1 - k) * -40 + Math.sin(f / 22) * 2.5}deg)`, transformOrigin: "50% 90%" }}><Logo t={330} /></Em>
      <Em x={490} y={230} s={{ clipPath: `inset(-20% ${(1 - p(14.5, 22)) * 100}% -20% 0)` }}><div style={{ ...H, fontSize: 178, whiteSpace: "nowrap" }}>Zap Dump</div></Em>
      <Em x={498} y={445} w={900} s={{ opacity: p(15.3), transform: `translateY(${(1 - p(15.3)) * 24}px)`, fontFamily: BODY, fontWeight: 600, fontSize: 40, lineHeight: 1.3, color: C.soft }}>A conversa do WhatsApp inteira,<br />pronta para a sua IA.</Em>
      <Em x={150} y={660} s={{ display: "flex", gap: 34 }}>
        <Adesivo s={17.75} tam={70} rot={-4}>100% gratuita</Adesivo>
        <Adesivo s={19.45} tam={70} rot={3} cor="#ffd9e7" texto="#5c1230">Muito prática</Adesivo>
      </Em>
    </Cena>
  );
};

export const Pergunta = () => {
  const { m, p } = useT(), tipos: [string, number][] = [["mensagens", 25.9], ["audios", 26.1], ["fotos", 26.3], ["videos", 26.5]], v = p(27.75, 20, vaivem);
  return (
    <Cena de={25.6} ate={28.95}>
      {tipos.map(([n, s], i) => (
        <Em key={n} x={L(1290 + (i % 2) * 160, 1370, v)} y={L(170 + Math.floor(i / 2) * 160, 560, v)} s={{ transform: `scale(${m(s) * (1 - v * 0.8)})`, opacity: 1 - v * v }}><Ico n={n} t={136} s={{ filter: "drop-shadow(0 12px 18px rgb(0 0 0 / .4))" }} /></Em>
      ))}
      <Em x={1285} y={560} s={{ transform: `scale(${m(27.4)})`, background: C.night, color: "#fff", borderRadius: 30, padding: "24px 38px", display: "flex", gap: 18, alignItems: "center", fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, boxShadow: SOMBRA }}><Faisca t={58} cor="#7fdcae" />Sua IA</Em>
    </Cena>
  );
};

const TIPOS: [string, string, number, string][] = [["mensagens", "Texto", 38.95, "#1fa87a"], ["videos", "Vídeo", 39.5, "#8b5cf6"], ["audios", "Áudio", 39.98, "#17b65c"], ["arquivos", "Arquivo", 40.45, "#f5822b"]];
export const ArquivoUnico = () => {
  const { m, p, f, pulso } = useT(), z = m(41.35, 11), voa = p(44.9, 26, vaivem);
  return (
    <Cena de={41.2} ate={47.05}>
      {TIPOS.map(([i, n, s], j) => (
        <Em key={i} x={130 + j * 320} y={70} w={260} s={{ textAlign: "center", transform: `translateY(${(1 - m(s)) * -80}px) scale(${m(s)})` }}>
          <Ico n={i} t={170} s={{ margin: "0 auto 14px" }} /><div style={{ ...H, fontSize: 50 }}>{n}</div>
        </Em>
      ))}
      <svg width={1440} height={1000} style={{ position: "absolute", left: 0, top: 0 }} fill="none" strokeWidth={9} strokeLinecap="round">
        {TIPOS.map(([, , , cor], j) => {
          const x = 260 + j * 320, d = `M${x} 345C${x} 500 740 420 740 590`, a = p(41.2 + j * 0.08, 24);
          return <g key={j} opacity={1 - voa}><path d={d} stroke={cor} opacity={a ? 0.22 : 0} pathLength={1} strokeDasharray="1" strokeDashoffset={1 - a} /><path d={d} stroke={cor} strokeDasharray="5 28" strokeDashoffset={-f * 4.5} opacity={a} /></g>;
        })}
        <path d="M735 695H925" stroke={C.link} strokeDasharray="5 28" strokeDashoffset={-f * 5} opacity={p(45.4)} />
      </svg>
      <Em x={L(380, 20, voa)} y={610} w={720} h={170} s={{ transform: `scale(${z * (1 + pulso(43.2, 14) * 0.08) * (1 - voa * 0.12)})`, display: "flex", alignItems: "center", justifyContent: "center", gap: 24, background: C.ink, color: "#fff", borderRadius: 30, fontFamily: MONO, fontWeight: 600, fontSize: 42, boxShadow: SOMBRA }}><Logo t={108} />conversa-pronta.zip</Em>
      <Em x={950} y={595} w={420} h={200} s={{ transform: `scale(${m(45.4)})`, background: "#fff", borderRadius: 30, display: "flex", alignItems: "center", justifyContent: "center", gap: 20, ...H, fontSize: 60, boxShadow: SOMBRA }}><Faisca t={76} cor="#12a150" />Sua IA</Em>
      <Em x={950} y={825} w={420} s={{ display: "flex", justifyContent: "center", gap: 14 }}>
        {IAS.slice(0, 5).map((n, j) => <div key={n} style={{ transform: `scale(${m(45.6 + j * 0.1)})` }}><Marca n={n} t={70} /></div>)}
      </Em>
    </Cena>
  );
};
