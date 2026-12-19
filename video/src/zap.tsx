import React from "react";
import { C, Ico, ZAP } from "./lib";

export type Msg = { eu?: boolean; t?: string; h: string; k?: "audio" | "foto" | "video" | "arquivo"; d?: string };
/** Conversa fictícia, a mesma dos prints da loja. */
export const CONVERSA: Msg[] = [
  { t: "Oi! Vi um problema no app", h: "09:10" },
  { k: "foto", t: "Na tela de planos o botão não responde", h: "09:12" },
  { k: "audio", d: "0:24", h: "09:15" },
  { eu: true, t: "Consegui repetir o erro aqui. Acontece no computador também?", h: "09:18" },
  { t: "Testei no celular e no computador, acontece nos dois", h: "09:21" },
  { k: "video", d: "0:47", h: "09:24" },
  { k: "audio", d: "0:41", h: "09:26" },
  { t: "O botão de salvar some quando a tela é pequena", h: "09:31" },
  { eu: true, k: "audio", d: "0:08", h: "09:33" },
  { k: "arquivo", t: "lista-de-ajustes.pdf", h: "09:40" },
  { t: "Ah, e o horário saiu errado no resumo", h: "09:42" },
  { k: "audio", d: "1:12", h: "09:47" },
  { k: "foto", t: "Olha aqui ó", h: "09:50" },
  { t: "Acho que começou depois da atualização", h: "09:51" },
  { eu: true, t: "Pode mandar tudo por aqui", h: "09:55" },
  { k: "video", d: "0:12", h: "10:02" },
  { k: "audio", d: "0:33", h: "10:04" },
  { t: "Consegue ver isso hoje?", h: "10:05" },
];

export const Onda = ({ n = 34, h = 34, cor = "#9db0a7", anda = 0 }: { n?: number; h?: number; cor?: string; anda?: number }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 4, height: h }}>
    {Array.from({ length: n }, (_, i) => (
      <i key={i} style={{ width: 4, borderRadius: 2, height: h * (0.22 + 0.78 * Math.abs(Math.sin(i * 1.7 + anda) * Math.cos(i * 0.6))), background: cor }} />
    ))}
  </div>
);

/** Telinha do app fictício do cliente. */
export const TelaApp = ({ w = 300, h = 190, play }: { w?: number; h?: number; play?: boolean }) => (
  <div style={{ width: w, height: h, borderRadius: 10, overflow: "hidden", background: "#eef3fb", position: "relative", fontFamily: ZAP }}>
    <div style={{ background: "#274c8e", color: "#fff", fontWeight: 600, fontSize: 18, padding: "7px 14px" }}>Agenda Fácil</div>
    {[0, 1, 2].map((i) => (
      <div key={i} style={{ boxSizing: "border-box", margin: "8px 12px 0", height: (h - 74) / 3, borderRadius: 8, background: "#fff", border: i === 1 ? "4px solid #e02f2f" : "2px solid #dbe4f3", padding: 8 }}>
        <i style={{ display: "block", width: "44%", height: 9, borderRadius: 5, background: "#8fa5cd" }} />
      </div>
    ))}
    {play && (
      <div style={{ position: "absolute", left: w / 2 - 34, top: h / 2 - 34, width: 68, height: 68, borderRadius: 34, background: "rgb(20 30 28 / .62)", display: "grid", placeItems: "center" }}>
        <svg width="30" height="30" viewBox="0 0 24 24"><path d="M6 3l15 9-15 9z" fill="#fff" /></svg>
      </div>
    )}
  </div>
);

export const Balao = ({ m, s }: { m: Msg; s?: React.CSSProperties }) => (
  <div style={{ width: "fit-content", maxWidth: 560, background: m.eu ? "#d9fdd3" : "#fff", color: "#111", borderRadius: 14, padding: "10px 14px", font: `400 23px/1.32 ${ZAP}`, boxShadow: "0 2px 3px rgb(11 20 26 / .14)", display: "flow-root", ...s }}>
    {(m.k === "foto" || m.k === "video") && <div style={{ marginBottom: m.t ? 7 : 2 }}><TelaApp play={m.k === "video"} /></div>}
    {m.k === "audio" && (
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ width: 50, height: 50, borderRadius: 25, background: m.eu ? "#45536b" : "#b0417a", color: "#fff", display: "grid", placeItems: "center", font: `600 19px ${ZAP}` }}>{m.eu ? "EU" : "MD"}</div>
        <svg width="26" height="26" viewBox="0 0 24 24"><path d="M6 3l15 9-15 9z" fill="#333" /></svg>
        <Onda />
      </div>
    )}
    {m.k === "arquivo" && <div style={{ display: "flex", alignItems: "center", gap: 12 }}><Ico n="arquivos" t={46} /><b style={{ fontWeight: 600 }}>{m.t}</b></div>}
    {m.k !== "arquivo" && m.t}
    <span style={{ fontSize: 16, color: "#6b7a73", marginLeft: 12, float: "right", marginTop: 8 }}>{m.d ? `${m.d} · ` : ""}{m.h}</span>
  </div>
);

export const Topo = () => (
  <div style={{ boxSizing: "border-box", height: 82, background: "#fff", display: "flex", alignItems: "center", gap: 16, padding: "0 26px", borderBottom: "1px solid #eceae7", fontFamily: ZAP, position: "relative", zIndex: 3 }}>
    <div style={{ width: 52, height: 52, borderRadius: 26, background: "#1f7a5c", color: "#fff", display: "grid", placeItems: "center", font: `600 20px ${ZAP}` }}>CA</div>
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: 24, fontWeight: 600, color: "#111" }}>Cliente · App de Agenda</div>
      <div style={{ fontSize: 18, color: "#6b7a73" }}>Marina, Você</div>
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: 10, border: "2px solid #d6d3cf", borderRadius: 30, padding: "8px 20px 8px 12px", fontSize: 21, fontWeight: 600, color: "#111" }}><Ico n="daqui" t={32} />Exportar</div>
  </div>
);
export const PAREDE = C.cream;
