"""Acha o mouse (círculo amarelo) em cada quadro da gravação, para redesenhá-lo nítido por cima da censura.
Acha também a altura do áudio que é transcrito (a bolinha azul dele), para o balão de exemplo rolar junto.
Grava src/mouse.json: {"mouse": {quadro do original: [x, y]}, "balao": {quadro: y}}. Buracos curtos são interpolados."""
import json, subprocess
import cv2, numpy as np
W, H = 2560, 1440
CORTES = json.load(open("src/tempo.json", encoding="utf8"))["cortes"]


def acha(f):
    b, g, r = [f[:, :, i].astype(np.int16) for i in range(3)]
    m = ((r - b > 45) & (r - b < 125) & (r > 205) & (g > 190) & (r - g < 60) & (r - g > -14)).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    n, _, st, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8)))
    c = [(abs(a - 690), x + w / 2, y + h / 2) for x, y, w, h, a in st[1:] if 26 <= w <= 34 and 26 <= h <= 34 and 590 < a < 800]
    return min(c)[1:] if c else None


def bolinha(f, k):
    """A bolinha de baixo na coluna dos áudios recebidos: é o último áudio da conversa."""
    if not (97.0 < k / 30 < 103 or k / 30 > 114.4):
        return None
    c = f[168:1358, 985:1045]
    m = ((c[:, :, 0] > 215) & (c[:, :, 2] < 110) & (c[:, :, 1] > 160)).astype(np.uint8)
    n, _, st, ce = cv2.connectedComponentsWithStats(m)
    ys = [ce[i][1] + 168 for i in range(1, n) if 100 < st[i][4] < 260]
    return round(max(ys), 1) if ys else None


if __name__ == "__main__":
    pos, bal = {}, {}
    for a, b in CORTES:
        p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{a / 30:.5f}", "-i", "bruto/original.mp4", "-frames:v", str(b - a), "-vf", f"crop={W}:{H}:0:0", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE)
        for i in range(b - a):
            d = p.stdout.read(W * H * 3)
            if len(d) < W * H * 3:
                break
            f = np.frombuffer(d, np.uint8).reshape(H, W, 3)
            if (y := bolinha(f, a + i)) and a + i < 125 * 30:
                bal[a + i] = y
            if c := acha(f):
                pos[a + i] = c
        p.stdout.close(); p.wait()
    ks = sorted(pos); achados = len(ks)
    for u, v in zip(ks, ks[1:]):
        if 1 < v - u <= 24:
            for k in range(u + 1, v):
                t = (k - u) / (v - u); pos[k] = tuple(pos[u][j] * (1 - t) + pos[v][j] * t for j in (0, 1))
    json.dump({"mouse": {str(k): [round(x, 1) for x in pos[k]] for k in sorted(pos)}, "balao": {str(k): v for k, v in bal.items()}}, open("src/mouse.json", "w"))
    print("achados", achados, "com interpolados", len(pos), "balão", len(bal), min(bal), max(bal))
    for x, y in [(20.2, 24.9), (28.6, 33.4), (94.5, 102.9), (104, 124.8)]:
        n = [k in pos for k in range(int(x * 30), int(y * 30))]; print(x, y, f"{sum(n)}/{len(n)}")
