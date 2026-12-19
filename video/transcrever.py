import sys,json,onnx_asr
wav,out=sys.argv[1:3]
import soundfile as sf
a,sr=sf.read(wav,dtype="float32")
m=onnx_asr.load_model("nemo-parakeet-tdt-0.6b-v3").with_timestamps()
# pedacos de ate 30s cortados no ponto mais silencioso
import numpy as np
words=[];p=0;n=len(a)
while p<n:
    e=min(n,p+30*sr)
    if e<n:
        w=int(.2*sr);best=min(range(p+18*sr,e-w,w//2),key=lambda i:float(np.abs(a[i:i+w]).mean()));e=best+w//2
    r=m.recognize(a[p:e],sample_rate=sr,language="pt")
    for t,s in zip(r.tokens,r.timestamps):
        s=s+p/sr
        if t.startswith((" ","▁")) or not words: words.append([round(s,2),t.strip(" ▁")])
        else: words[-1][1]+=t
        words[-1][2:]=[round(s+.08,2)]
    p=e
json.dump(words,open(out,"w",encoding="utf8"),ensure_ascii=False)
line="";st=None;prev=0
for s,t,e in words:
    if line and (s-prev>.6): print(f"[{st:7.2f}-{prev:7.2f}] {line}");line=""
    if not line: st=s
    line+=" "+t;prev=e
print(f"[{st:7.2f}-{prev:7.2f}] {line}")
