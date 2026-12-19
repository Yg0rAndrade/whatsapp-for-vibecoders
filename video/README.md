# Vídeo de apresentação do Zap Dump

Feito em Remotion, a partir da gravação `bruto/original.mp4` (tela à esquerda, câmera à direita).

- Ver e ajustar: `npm run dev`
- Gerar o vídeo: `npm run render` (sai em `saida/zapdump.mp4`)
- Mudar os cortes: lista `CORTES` em `preparar.py`, depois `uv run --with numpy python preparar.py`
- Conferir quadros: `node folhas.mjs saida/q/a 2.8 5 9` (segundos da gravação original)

## Onde fica cada coisa

| Arquivo | O que tem |
|---|---|
| `src/Video.tsx` | Câmera, fundos, legenda e efeitos sonoros |
| `src/cenas1.tsx` | Do "você está cansado" até o arquivo único |
| `src/cenas2.tsx` | Estrutura, IDE, transcrição, Chrome Web Store e final |
| `src/zap.tsx` | Conversa fictícia |
| `src/tempo.json` | Cortes e tempo de cada palavra (gerado) |

Todos os tempos nas cenas são os **segundos da gravação original**. A função `q()` desconta os cortes.

A conversa e os contatos da gravação são reais, por isso não aparecem: a tela foi refeita com a
conversa fictícia. Da tela gravada só entra o cartão "Exportando a conversa", que não tem nomes.
