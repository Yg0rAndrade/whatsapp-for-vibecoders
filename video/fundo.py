"""Recorta o Ygor do quarto (Robust Video Matting, local) e põe um fundo no estilo do site.
Uso: uv run --python 3.12 --with numpy --with opencv-python-headless --with onnxruntime-directml python fundo.py [segundo ...]"""
import subprocess, sys
import cv2, numpy as np, onnxruntime as ort

W, H, FPS = 1920, 1440, 30


def cenario():
    """Parede menta com luz suave, e os balões e ondas da marca bem de leve."""
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    hexa = lambda h: np.array([int(h[i:i + 2], 16) for i in (5, 3, 1)], np.float32)
    t = np.clip(x / W * 0.35 + y / H * 0.65, 0, 1)[:, :, None]
    b = hexa("#bfe5cf") * (1 - t) + hexa("#6fb693") * t
    luz = np.exp(-(((x - 1000) / 760) ** 2 + ((y - 520) / 620) ** 2))[:, :, None]
    b = b + (hexa("#e9f8ef") - b) * luz * 0.75
    f = np.zeros((H, W), np.float32)

    def balao(cx, cy, r, esp):
        cv2.circle(f, (cx, cy), r, 1, esp, cv2.LINE_AA)
        cv2.fillPoly(f, [np.array([[cx - int(r * .95), cy + int(r * .35)], [cx - int(r * 1.02), cy + int(r * 1.02)], [cx - int(r * .3), cy + int(r * .92)]])], 1, cv2.LINE_AA)
    balao(1580, 480, 170, -1); balao(285, 420, 125, -1); balao(1800, 950, 95, -1); balao(120, 900, 80, -1)
    b = b + (255 - b) * cv2.GaussianBlur(f, (0, 0), 5)[:, :, None] * 0.30
    return np.clip(b, 0, 255)


def mascara_mic():
    m = np.zeros((H, W), np.float32)
    cv2.rectangle(m, (722, 1262), (866, H), 1, -1); cv2.circle(m, (794, 1272), 72, 1, -1)
    return cv2.GaussianBlur(m, (0, 0), 2)


so = ort.InferenceSession("modelos/rvm_resnet50_fp32.onnx", providers=["DmlExecutionProvider", "CPUExecutionProvider"])
BG, MIC = cenario(), mascara_mic()
rec = [np.zeros((1, 1, 1, 1), np.float32)] * 4


def passo(f):
    global rec
    src = (f[:, :, ::-1].astype(np.float32) / 255).transpose(2, 0, 1)[None]
    fgr, pha, *rec = so.run(None, {"src": src, "r1i": rec[0], "r2i": rec[1], "r3i": rec[2], "r4i": rec[3], "downsample_ratio": np.array([0.3], np.float32)})
    a = pha[0, 0]
    a = np.clip((a - 0.06) / 0.88, 0, 1)
    frente = fgr[0].transpose(1, 2, 0)[:, :, ::-1] * 255
    # microfone: fica na frente da camiseta e não pode virar buraco
    frente = frente * (1 - MIC[:, :, None]) + f * MIC[:, :, None]
    a = np.maximum(a, MIC)[:, :, None]
    return np.clip(frente * a + BG * (1 - a), 0, 255).astype(np.uint8)


def le(ini=0, n=10 ** 9):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", str(ini), "-i", "public/camera.mp4", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE)
    while n > 0 and len(b := p.stdout.read(W * H * 3)) == W * H * 3:
        yield np.frombuffer(b, np.uint8).reshape(H, W, 3); n -= 1
    p.kill()


print(so.get_providers())
if len(sys.argv) > 1:
    for s in sys.argv[1:]:
        rec = [np.zeros((1, 1, 1, 1), np.float32)] * 4
        for f in le(float(s), 12):
            r = passo(f)
        cv2.imwrite(f"saida/q/fundo-{float(s):06.1f}.jpg", r)
    sys.exit()
out = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:v", "libx264", "-crf", "16", "-preset", "fast", "-g", "15", "-pix_fmt", "yuv420p", "public/camera-fundo.mp4"], stdin=subprocess.PIPE)
n = 0
for f in le():
    out.stdin.write(passo(f).tobytes()); n += 1
out.stdin.close(); out.wait(); print("quadros", n)
