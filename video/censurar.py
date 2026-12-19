"""Gera public/tela.mp4: a tela gravada, com os mesmos cortes da câmera, já censurada.

Regra: dentro da conversa TUDO sai borrado, menos o papel de parede e o que é da extensão
(cartão, menu, aviso de concluído, botão Transcrever). Na dúvida, borra. Trechos que o vídeo
não usa saem pretos. Uso: uv run --with numpy --with opencv-python-headless python censurar.py [segundo ...]
(com segundos, só grava imagens de teste em saida/q/tela-*.jpg)
"""
import json, subprocess, sys
import cv2, numpy as np

W, H, FPS = 2560, 1440, 30
CORTES = json.load(open("src/tempo.json", encoding="utf8"))["cortes"]
USADOS = [(20.2, 24.9), (28.6, 41.6), (46.9, 59.0), (67.5, 91.4), (94.5, 124.8)]
X0, Y0, Y1 = 848, 166, 1358  # área das mensagens
CARTAO, AVISO, MENU = (1431, 181, 1977, 531), (1497, 604, 1906, 922), (2232, 345, 2556, 960)
BALAO = {int(k): v for k, v in json.load(open("src/mouse.json"))["balao"].items()}
DOWNLOADS = (2160, 72, 2492, 632)


def borra(r):
    h, w = r.shape[:2]
    p = cv2.resize(r, (max(1, w // 18), max(1, h // 18)), interpolation=cv2.INTER_AREA)
    return cv2.GaussianBlur(cv2.resize(p, (w, h), interpolation=cv2.INTER_LINEAR), (0, 0), 6)


def redondo(m, x0, y0, x1, y1, r, cor):
    cv2.rectangle(m, (x0 + r, y0), (x1 - r, y1), cor, -1)
    cv2.rectangle(m, (x0, y0 + r), (x1, y1 - r), cor, -1)
    for x in (x0 + r, x1 - r):
        for y in (y0 + r, y1 - r):
            cv2.circle(m, (x, y), r, cor, -1)


def claro(f, x0, y0, x1, y1, minimo=248):
    return f[y0:y1, x0:x1].min(axis=2).mean() > minimo


def censura(f, s):
    if f[500:1300, 100:800].mean() < 150:  # IDE na frente: não há conversa na tela
        return f
    o = f.copy()
    c = f[Y0:Y1, X0:W]
    # papel de parede: cor mais comum da área; o resto é conteúdo
    fundo = np.array([238, 242, 245]) if PAREDE is None else PAREDE
    d = np.abs(c.astype(np.int16) - fundo).max(axis=2)
    cont = ((d > 9) & ~((c.max(axis=2) < fundo.max()) & (d < 22))).astype(np.uint8) * 255
    cont = cv2.morphologyEx(cont, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    cont = cv2.morphologyEx(cont, cv2.MORPH_CLOSE, np.ones((17, 17), np.uint8))
    cheio = cont.copy()
    cs, _ = cv2.findContours(cont, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for k in cs:
        x, y, w, h = cv2.boundingRect(k)
        if w * h < 0.45 * c.shape[0] * c.shape[1]:
            cv2.rectangle(cheio, (x, y), (x + w, y + h), 255, -1)
    cheio = cv2.dilate(cheio, np.ones((5, 5), np.uint8))
    # texto fino sobre fundo parecido com o papel de parede (respostas citadas): qualquer traço forte vira borrão
    forte = cv2.morphologyEx((d > 34).astype(np.uint8) * 255, cv2.MORPH_CLOSE, np.ones((21, 31), np.uint8))
    cheio |= cv2.dilate(forte, np.ones((13, 17), np.uint8))
    # botão Transcrever: texto verde curto, e a onda do áudio logo acima dele
    b, g, r = [c[:, :, i].astype(np.int16) for i in range(3)]
    verde = ((g - r > 60) & (g - b > 25) & (g < 170)).astype(np.uint8) * 255
    verde = cv2.morphologyEx(verde, cv2.MORPH_CLOSE, np.ones((9, 35), np.uint8))
    livre = np.zeros_like(cheio)
    n, _, st, _ = cv2.connectedComponentsWithStats(verde)
    for x, y, w, h, a in st[1:]:
        if 90 < w < 240 and 10 < h < 34 and not (33 < s < 47):
            cv2.rectangle(livre, (x - 4, y - 5), (x + w + 4, y + h + 5), 255, -1)
            ox = 2 if x < 600 else 130
            cv2.rectangle(livre, (x + ox, y - 84), (x + ox + (296 if x < 600 else 275), y - 18), 255, -1)
    cheio[livre > 0] = 0
    if 33 < s < 47:  # a sombra do cartão confunde a detecção: borra tudo em volta dele
        cheio[0:620 - Y0, 1340 - X0:2070 - X0] = 255
    m = cv2.GaussianBlur(cheio, (0, 0), 1.2)[:, :, None].astype(np.float32) / 255
    o[Y0:Y1, X0:W] = (borra(c) * m + c * (1 - m)).astype(np.uint8)
    # lista de conversas e nome do cliente no topo
    o[352:1440, 92:842] = borra(f[352:1440, 92:842])
    o[92:162, 925:1300] = borra(f[92:162, 925:1300])

    if 91 < s < 97.5:  # notificação do Windows no canto
        o[1290:H, 2150:W] = borra(f[1290:H, 2150:W])
    lib = np.zeros((H, W), bool)
    lib[Y0:Y1, X0:W] = livre > 0

    def volta(x0, y0, x1, y1):
        o[y0:y1, x0:x1] = f[y0:y1, x0:x1]
        lib[y0:y1, x0:x1] = True

    if 33 < s < 47 and claro(f, 1445, 186, 1960, 196, 247) and claro(f, 1436, 220, 1444, 500, 244):
        volta(*CARTAO)
    if 44 < s < 49 and claro(f, 1520, 615, 1890, 628):
        volta(*AVISO)
    if 30.5 < s < 33.6 and claro(f, 2250, 420, 2256, 930, 250):
        # a barra de reações e o menu, com os cantos redondos: o que está atrás continua borrado
        mm = np.zeros((H, W), np.uint8)
        for x0, y0, x1, y1, r in ((2245, 359, 2548, 407, 24), (2247, 417, 2548, 950, 18)):
            redondo(mm, x0, y0, x1, y1, r, 255)
        o[mm > 0] = f[mm > 0]
        lib[mm > 0] = True
    if (46 < s < 48.2 or 67 < s < 71.5) and f[90:380, 2180:2470].mean() < 75:
        volta(DOWNLOADS[0], DOWNLOADS[1], DOWNLOADS[2], 390 if s < 50 else DOWNLOADS[3])
    if (k := round(s * FPS)) in BALAO:  # o áudio transcrito: balão limpo; nome e texto de exemplo entram no Remotion
        y = int(round(BALAO[k]))
        pronto = k >= 3478  # 115.93 s: o texto do cliente começa a entrar, e daqui em diante nada dessa área volta
        t = np.zeros((H, W, 3), np.uint8)
        t[:] = LIMPA
        redondo(t, 926, y - 138, 1235, y - 68, 10, (255, 255, 255))
        redondo(t, 926, y - 66, 1346, y + (190 if pronto else 44), 10, (255, 255, 255))
        pedacos = [(950, y - 22, 1243, y + 42)]
        pedacos += [(936, y + 48, 944, y + 182), (1195, y + 152, 1340, y + 186)] if pronto else [(927, y + 46, 1100, y + 84)]
        for x0, y0, x1, y1 in pedacos:
            y0, y1 = max(y0, Y0), max(y1, Y0)
            t[y0:y1, x0:x1] = f[y0:y1, x0:x1]
        y0, y1 = max(Y0, y - 160), max(Y0, y + (212 if s > 114.4 else 104))
        o[y0:y1, 860:1430] = t[y0:y1, 860:1430]
        lib[y0:y1, 860:1430] = True
    if 47.4 < s < 60.5:  # janela do Explorador, por cima da conversa
        e = (f[120:1300, X0 - 20:2200].max(axis=2) < 62).astype(np.uint8) * 255
        e = cv2.morphologyEx(e, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))
        e = cv2.morphologyEx(e, cv2.MORPH_OPEN, np.ones((61, 61), np.uint8))
        cs, _ = cv2.findContours(e, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for k in cs:
            x, y, w, h = cv2.boundingRect(k)
            if w > 950 and h > 700:  # só as linhas e colunas quase todas escuras são da janela
                t = e[y:y + h, x:x + w] > 0
                xs, ys = np.where(t.mean(axis=0) > 0.8)[0], np.where(t.mean(axis=1) > 0.8)[0]
                if len(xs) > 950 and len(ys) > 700:
                    volta(x + xs[0] + X0 - 20, y + ys[0] + 120, x + xs[-1] + X0 - 20, y + ys[-1] + 120)
    g1 = cv2.cvtColor(o[Y0 + 4:Y1 - 4, X0 + 6:W - 24], cv2.COLOR_BGR2GRAY)
    nit = (np.abs(cv2.Laplacian(g1, cv2.CV_16S)) > 70) & ~cv2.dilate(lib.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool)[Y0 + 4:Y1 - 4, X0 + 6:W - 24]
    if nit.sum() > 25:
        ys, xs = np.where(nit)
        SUSPEITOS.append((round(s, 2), int(nit.sum()), int(np.median(xs)) + X0 + 6, int(np.median(ys)) + Y0 + 4))
    return o


SUSPEITOS = []


def le(inicio, n):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{inicio / FPS:.5f}", "-i", "bruto/original.mp4", "-frames:v", str(n), "-vf", f"crop={W}:{H}:0:0", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE)
    for _ in range(n):
        b = p.stdout.read(W * H * 3)
        if len(b) < W * H * 3:
            break
        yield np.frombuffer(b, np.uint8).reshape(H, W, 3)
    p.stdout.close(); p.wait()


PAREDE = None
amostra = next(le(30 * FPS, 1))[Y0:Y1, X0:W].reshape(-1, 3)
val, qt = np.unique(amostra[(amostra.min(axis=1) > 215) & (amostra.max(axis=1) < 252)], axis=0, return_counts=True)
PAREDE = val[qt.argmax()].astype(np.int16)

# papel de parede limpo: ele não rola, então a mediana do que aparece entre as mensagens ao longo do vídeo basta
pilha = []
for t in [20.5, 21, 21.5, 22, 22.5, 23, 23.5, 24, 24.5, 29, 30, 34, 35, 36, 37, 38, 39, 40, 41, 95, 97.2, 97.3, 97.5, 97.7, 97.9, 99, 102.7, 102.8, 115, 119, 124]:
    r = next(le(round(t * FPS), 1))[:, 860:1430].astype(np.float32)
    # balão é mais claro que a parede e letra é mais escura: descarta os dois, com folga em volta
    ruim = ((r - PAREDE).max(axis=2) > 5) | ((PAREDE - r).max(axis=2) > 22)
    r[cv2.dilate(cv2.morphologyEx(ruim.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8)), np.ones((15, 15), np.uint8)) > 0] = np.nan
    pilha.append(r)
import warnings
warnings.simplefilter("ignore")
LIMPA = np.zeros((H, W, 3), np.uint8); LIMPA[:] = PAREDE
med = np.nanmedian(np.stack(pilha), axis=0)
LIMPA[:, 860:1430] = np.where(np.isnan(med), PAREDE, med).astype(np.uint8)

if len(sys.argv) > 1:
    print("papel de parede (BGR)", PAREDE)
    for a in sys.argv[1:]:
        s = float(a)
        cv2.imwrite(f"saida/q/tela-{s:06.2f}.jpg", censura(next(le(round(s * FPS), 1)), s))
    print(SUSPEITOS)
    sys.exit()

out = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:v", "libx264", "-crf", "15", "-preset", "fast", "-g", "15", "-pix_fmt", "yuv420p", "public/tela.mp4"], stdin=subprocess.PIPE)
preto, total = np.zeros((H, W, 3), np.uint8), 0
for a, b in CORTES:
    ult = None
    for i, f in enumerate(le(a, b - a)):
        s = (a + i) / FPS
        if not any(x <= s <= y for x, y in USADOS):
            r = preto
        elif 102.9 < s < 104 and ult is not None:  # a primeira tentativa de transcrever deu erro: segura o quadro anterior
            r = ult
        else:
            r = censura(f, s)
        ult = r
        out.stdin.write(r.tobytes()); total += 1
out.stdin.close(); out.wait()
print("quadros", total, "| quadros com traço nítido fora do liberado:", len(SUSPEITOS))
print(SUSPEITOS[::max(1, len(SUSPEITOS) // 40)])
