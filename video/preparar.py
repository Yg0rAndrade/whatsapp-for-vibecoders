"""Corta a gravacao (camera, voz e cartao real da exportacao), corrige as palavras e cria os efeitos sonoros.
Uso: uv run --with numpy python preparar.py"""
import json,subprocess,wave,numpy as np,os
FPS=30
# trechos que ficam, em quadros da gravacao original
CORTES=[[41,2384],[2489,3108],[3433,3736],[4594,4866]]
SRC="bruto/original.mp4"
run=lambda *a:subprocess.run(["ffmpeg","-y","-v","error",*a],check=True)
fc="";lab=""
for i,(a,b) in enumerate(CORTES):
    d=(b-a)/FPS
    fc+=f"[0:v]trim=start_frame={a}:end_frame={b},setpts=PTS-STARTPTS,crop=1920:1440:2560:0[v{i}];"
    fc+=f"[0:a:1]atrim={a/FPS}:{b/FPS},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st={d-.04}:d=0.04[a{i}];"
    lab+=f"[v{i}][a{i}]"
fc+=f"{lab}concat=n={len(CORTES)}:v=1:a=1[v][a];[a]highpass=f=75,loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000[ao]"
run("-i",SRC,"-filter_complex",fc,"-map","[v]","-c:v","libx264","-crf","16","-preset","fast","-g","15","-pix_fmt","yuv420p","-an","public/camera.mp4","-map","[ao]","-c:a","pcm_s16le","public/voz.wav")
run("-ss","33.9","-t","12.4","-i",SRC,"-vf","crop=546:350:1431:181,scale=1092:700:flags=lanczos,unsharp=5:5:0.6","-an","-c:v","libx264","-crf","14","-g","15","-pix_fmt","yuv420p","public/cartao.mp4")
fix={"Carcaracode,":"Carcará Code,","Anti-Graft,":"Antigravity,"}
w=json.load(open("bruto/palavras1.json",encoding="utf8"));out=[]
for a,b in CORTES:
    for s,t,*e in w:
        if a/FPS-.15<=s<b/FPS-.02: out.append([max(s,a/FPS+.01),fix.get(t,t)])
for i in range(1,len(out)):
    if out[i-1][1][-1] in ".?!": out[i][1]=out[i][1][0].upper()+out[i][1][1:]
json.dump({"cortes":CORTES,"palavras":out},open("src/tempo.json","w",encoding="utf8"),ensure_ascii=False)
import sys;sys.stdout.reconfigure(encoding="utf8");print(" ".join(x[1] for x in out))
# efeitos
SR=48000;rng=np.random.default_rng(3);os.makedirs("public/sfx",exist_ok=True)
T=lambda d:np.arange(int(d*SR))/SR
def save(n,x):
    x=x/np.abs(x).max()*.8; k=min(200,len(x)//4); x[-k:]*=np.linspace(1,0,k)
    f=wave.open(f"public/sfx/{n}.wav","wb");f.setnchannels(1);f.setsampwidth(2);f.setframerate(SR);f.writeframes((x*32767).astype("<i2").tobytes());f.close()
t=T(.14);save("pop",np.sin(2*np.pi*np.cumsum(420+500*t/.14)/SR)*np.exp(-t*32)*np.minimum(1,t*600))
t=T(.07);c=rng.normal(size=len(t))*np.exp(-t*420)+.7*np.sin(2*np.pi*1900*t)*np.exp(-t*160);save("clique",c)
t=T(.09);save("tecla",rng.normal(size=len(t))*np.exp(-t*190)*.5+np.sin(2*np.pi*190*t)*np.exp(-t*70))
t=T(.5);n=rng.normal(size=len(t));y=np.zeros_like(n);s=0
for i in range(len(n)):
    c=.02+.16*np.sin(np.pi*t[i]/.5)**2; s+=c*(n[i]-s); y[i]=s
save("passa",y*np.sin(np.pi*t/.5)**2)
t=T(.9);save("pronto",sum(np.where(t>d,np.sin(2*np.pi*f*(t-d))*np.exp(-np.maximum(t-d,0)*6)*np.minimum(1,np.maximum(t-d,0)*300),0) for f,d in((784,0),(1175,.09),(1568,.18))))
