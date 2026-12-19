import React from "react";
import { Img, staticFile } from "remotion";
import { Adesivo, BODY, C, Cena, Check, Cursor, DISPLAY, Em, Faisca, H, Ico, Janela, L, Logo, MONO, SOMBRA, useT, vaivem, ZAP } from "./lib";
import { Onda } from "./zap";

/* ---------- 7. Sem explicar ---------- */
const EXPLICA = "Então, o cliente falou que o botão não funciona, aí mandou um print, depois um áudio, que eu ouvi e dizia que…";
export const SemExplicar = () => {
  const { m, p } = useT(), r = p(62.75, 14, vaivem), enc = p(63.7, 14, vaivem);
  const itens: [string, number][] = [["Quem falou e quando", 64.8], ["O que cada áudio diz", 65.3], ["Cada foto, vídeo e arquivo", 65.85]];
  return (
    <Cena de={58.8} ate={67.85}>
      <Em x={70} y={100} s={{ ...H, fontSize: 112, opacity: p(62.6), transform: `translateY(${(1 - p(62.6)) * 30}px)` }}>Zero explicação</Em>
      <Em x={70} y={265} w={1030} s={{ boxSizing: "border-box", background: "#fff", borderRadius: 32, padding: 34, boxShadow: SOMBRA }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, background: C.mint, borderRadius: 20, padding: "16px 22px", width: "fit-content", transform: `scale(${m(60.3)})`, transformOrigin: "left", fontFamily: MONO, fontWeight: 600, fontSize: 34, color: C.ink }}><Logo t={60} />conversa-pronta.zip</div>
        <div style={{ height: L(160, 0, enc), overflow: "hidden", marginTop: L(26, 0, enc), opacity: 1 - enc, fontFamily: BODY, fontWeight: 500, fontSize: 34, lineHeight: 1.5, color: "#5d6e66" }}>
          <span style={{ backgroundImage: "linear-gradient(#ff5a4f,#ff5a4f)", backgroundSize: `${r * 100}% 5px`, backgroundRepeat: "no-repeat", backgroundPosition: "0 55%" }}>{EXPLICA.slice(0, Math.round(p(59.0, 100, (x) => x) * EXPLICA.length))}</span>
        </div>
      </Em>
      <Em x={74} y={490}>
        {itens.map(([t, s]) => <div key={t} style={{ display: "flex", alignItems: "center", gap: 22, marginBottom: 26, ...H, fontSize: 56, opacity: m(s), transform: `translateX(${(1 - m(s)) * -50}px)` }}><Check t={60} />{t}</div>)}
        <div style={{ marginTop: 40 }}><Adesivo s={66.4} rot={-2} tam={62}>Contexto completo</Adesivo></div>
      </Em>
    </Cena>
  );
};

/* ---------- 9. Transcrição ---------- */
const FALA = "O botão de salvar some quando a tela é pequena. Se puder, deixa ele fixo embaixo, porque no celular a cliente não acha.".split(" ");
export const Transcreve = () => {
  const { m, p, on, f, pulso } = useT();
  const abre = p(98.9, 22, vaivem), lendo = on(115.2) && !on(117.2), pronto = on(117.2), alt = p(115.0, 14, vaivem), voa = p(121.5, 24, vaivem), copiou = on(119.75);
  return (
    <Cena de={91.2} ate={95.1}>
      <Em x={70} y={L(150, 56, abre)} s={{ display: "flex", alignItems: "center", gap: 30 }}>
        <Ico n="transcricao" t={L(130, 92, abre)} s={{ transform: `scale(${m(91.6)})` }} />
        <div style={{ ...H, color: "#eef8f2", fontSize: L(70, 64, abre), opacity: p(92.4), whiteSpace: "nowrap" }}>Transcreva qualquer áudio</div>
      </Em>
      <Em x={70} y={L(390, 205, abre)} w={1000} s={{ transform: `scale(${m(93.0, 16) * L(1, 1.3, abre)})`, transformOrigin: "0 0" }}>
        <div style={{ background: "#fff", borderRadius: 24, padding: 26, boxShadow: "0 40px 80px -20px rgb(0 0 0 / .6)" }}>
          <div style={{ fontFamily: ZAP, fontWeight: 600, fontSize: 24, color: "#b0417a", marginBottom: 10 }}>Marina Duarte</div>
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <div style={{ width: 86, height: 86, borderRadius: 43, background: "#b0417a", color: "#fff", display: "grid", placeItems: "center", font: `600 32px ${ZAP}` }}>MD</div>
            <svg width="44" height="44" viewBox="0 0 24 24"><path d="M6 3l15 9-15 9z" fill="#222" /></svg>
            <Onda n={92} h={66} cor={lendo ? "#21a35f" : "#9db0a7"} anda={lendo ? f / 4 : 0} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", font: `400 20px ${ZAP}`, color: "#6b7a73", marginTop: 4, paddingLeft: 180 }}><span>0:24</span><span>09:15</span></div>
          {alt < 1 && <div style={{ marginTop: 12, height: L(66, 0, alt), opacity: 1 - alt }}><div style={{ width: "fit-content", display: "flex", gap: 12, alignItems: "center", borderRadius: 14, background: on(101.3) ? "#cdeeda" : "#eaf7ef", padding: "12px 22px", font: `700 28px ${ZAP}`, color: "#14693f", transform: `scale(${1 + pulso(104.1, 14) * 0.08 - pulso(114.75, 8) * 0.08})` }}><Ico n="transcricao" t={38} />Transcrever</div></div>}
          <div style={{ height: alt * 244, marginTop: alt * 10, overflow: "hidden" }}>
            {lendo && <div style={{ font: `700 38px ${ZAP}`, color: "#1b8755", paddingTop: 80, textAlign: "center" }}>{"Transcrevendo…".split("").map((c, i) => <span key={i} style={{ display: "inline-block", transform: `translateY(${Math.sin(f / 3 - i * 0.55) * 7}px)` }}>{c}</span>)}</div>}
            {pronto && (
              <div style={{ borderLeft: "6px solid #21a35f", paddingLeft: 22, font: `400 32px/1.4 ${ZAP}`, color: "#111" }}>
                {FALA.map((w, i) => <span key={i} style={{ opacity: p(117.2 + i * 0.055, 8), background: copiou ? "#bfe0ff" : "transparent" }}>{w} </span>)}
                <div style={{ marginTop: 14, width: "fit-content", borderRadius: 12, padding: "9px 22px", background: copiou ? "#0f8a45" : "#eaf7ef", color: copiou ? "#fff" : "#14693f", font: `700 26px ${ZAP}`, opacity: p(118.6) }}>{copiou ? "Copiado ✓" : "Copiar texto"}</div>
              </div>
            )}
          </div>
        </div>
      </Em>
      <Em x={1010} y={150}><Adesivo s={116.4} rot={5} tam={54} cor={C.rosa} texto="#5c1230">Em segundos</Adesivo></Em>
      {voa > 0 && voa < 1 && <Em x={L(220, 900, voa)} y={L(540, 800, voa) - Math.sin(voa * Math.PI) * 120} w={330} h={76} s={{ borderRadius: 18, background: "#bfe0ff", boxShadow: "0 20px 40px rgb(0 0 0 / .5)", transform: `rotate(${Math.sin(voa * 3.14) * 8}deg)` }} />}
      <Em x={740} y={775} s={{ transform: `scale(${m(121.3) * (1 + pulso(122.3, 12) * 0.08)})`, background: "#e9f6ee", borderRadius: 30, padding: "26px 40px", display: "flex", alignItems: "center", gap: 20, ...H, fontSize: 56, boxShadow: "0 30px 60px -10px rgb(0 0 0 / .7)" }}>
        {on(123.6) ? <div style={{ transform: `scale(${m(123.6)})`, height: 62 }}><Check t={62} /></div> : <Faisca t={62} cor="#12a150" />}{on(123.6) ? "Problema resolvido" : "Sua IA"}
      </Em>
      <Cursor pontos={[[99.8, 1300, 800], [101.3, 240, 482], [114.9, 240, 482], [118.2, 420, 700], [119.6, 225, 628]]} cliques={[114.75, 119.7]} some={121.5} />
    </Cena>
  );
};

/* ---------- 10. Chrome Web Store ---------- */
export const Loja = () => {
  const { m, p, on, pulso } = useT(), inst = on(157.0);
  return (
    <Cena de={153.15} ate={159.45}>
      <Janela x={70} y={50} w={1340} h={860} url="chromewebstore.google.com" extra={<div style={{ transform: `scale(${m(157.15, 8)})` }}><Logo t={46} /></div>}>
        <div style={{ boxSizing: "border-box", height: 84, borderBottom: "2px solid #e8eaed", display: "flex", alignItems: "center", gap: 16, padding: "0 46px", font: `600 30px ${BODY}`, color: "#3c4043" }}>
          <svg width="42" height="42" viewBox="0 0 24 24"><path d="M3 8h18l-1.300 12.500H4.300z" fill="#2f8bf5" /><path d="M8 10V6.500a4 4 0 018 0V10" fill="none" stroke="#12382b" strokeWidth="1.800" /></svg>Chrome Web Store
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 32, padding: "38px 46px 34px" }}>
          <div style={{ transform: `scale(${m(153.4)})` }}><Logo t={150} /></div>
          <div style={{ flex: 1 }}><div style={{ ...H, fontSize: 76 }}>Zap Dump</div><div style={{ fontFamily: BODY, fontWeight: 500, fontSize: 28, color: "#5f6b66", marginTop: 12 }}>Exporte e transcreva conversas do WhatsApp</div></div>
          <div style={{ minWidth: 260, textAlign: "center", background: inst ? "#0f8a45" : "#0b57d0", color: "#fff", borderRadius: 50, padding: "25px 34px", font: `700 32px ${BODY}`, transform: `scale(${1 - pulso(156.9, 9) * 0.07 + pulso(157.1, 14) * 0.07})` }}>{inst ? "Instalado ✓" : "Usar no Chrome"}</div>
        </div>
        <div style={{ display: "flex", gap: 26, padding: "0 46px", transform: `translateX(${-p(154, 140, vaivem) * 420}px)` }}>
          {["01-exportar", "03-exportando", "08-transcrever"].map((n, i) => <Img key={n} src={staticFile(`loja/${n}.png`)} style={{ width: 660, height: 412, borderRadius: 18, flex: "none", border: "2px solid #e3e8e5", opacity: p(153.5 + i * 0.12) }} />)}
        </div>
      </Janela>
      <Em x={705} y={178}><Adesivo s={154.75} rot={4} tam={50} cor="#ffd9e7" texto="#5c1230">É gratuito</Adesivo></Em>
      <Cursor pontos={[[155.2, 800, 860], [156.6, 1240, 325], [158, 1240, 325], [158.9, 1300, 520]]} cliques={[156.95]} />
    </Cena>
  );
};

export const Final = () => {
  const { m, p, f } = useT(), dx = p(161.35, 24, vaivem) * 350;
  return (
    <Cena de={159.45} ate={999}>
      <Em x={70 + dx} y={110} w={1080} s={{ textAlign: "center" }}>
        <Logo t={300} s={{ margin: "0 auto", transform: `scale(${m(159.55, 9)}) rotate(${Math.sin(f / 14) * 3}deg)` }} />
        <div style={{ ...H, fontSize: 170, marginTop: 20, opacity: p(159.8), transform: `translateY(${(1 - p(159.8)) * 30}px)` }}>Zap Dump</div>
        <div style={{ marginTop: 36 }}><Adesivo s={160.3} rot={-2} tam={60}>Grátis na Chrome Web Store</Adesivo></div>
        <div style={{ marginTop: 44, fontFamily: BODY, fontWeight: 700, fontSize: 40, color: C.link, opacity: p(160.8) }}>tudoferramentas.com/zapdump</div>
      </Em>
    </Cena>
  );
};
