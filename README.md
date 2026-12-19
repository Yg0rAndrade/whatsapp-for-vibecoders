# Zap Dump

Extensão do Chrome que exporta conversas do WhatsApp Web (texto, imagens, vídeos e áudios) e transcreve os áudios. Sai um pacote pronto para ler, guardar ou jogar no Claude Code e em outras IAs.

Uma extensão do [Tudo Ferramentas](https://tudoferramentas.com/zapdump). [Política de privacidade](https://tudoferramentas.com/zapdump/privacidade).

Nome na Chrome Web Store: **Zap Dump — exporte e transcreva conversas do WhatsApp** (a marca WhatsApp só aparece depois do nome, como a loja aceita).

## Instalar

**[⬇ Baixar o Zap Dump](https://github.com/Yg0rAndrade/whatsapp-for-vibecoders/releases/latest/download/zapdump.zip)**

1. Baixe o arquivo acima e extraia o `.zip` numa pasta que você não vá apagar (o Chrome usa a extensão a partir dela).
2. Abra `chrome://extensions`.
3. Ligue o **Modo do desenvolvedor**, no canto superior direito.
4. Clique em **Carregar sem compactação** e escolha a pasta extraída, a que tem o arquivo `manifest.json`.
5. Recarregue o WhatsApp Web.

Instalada assim, a extensão não se atualiza sozinha: para atualizar, baixe a versão nova em [Releases](https://github.com/Yg0rAndrade/whatsapp-for-vibecoders/releases), troque os arquivos da pasta e clique em recarregar em `chrome://extensions`.

## Usar

- **Pelo ícone na barra do Chrome:** o menu da extensão tem três abas. **Exportar**: o botão **Exportar esta conversa** e o que vai junto (áudios, vídeos, arquivos, transcrição; as mesmas opções da janela de exportação). **Transcrição**: a chave do Groq e a cota. **Registro**: o que aconteceu e por quê (ver abaixo).

- **Por período:** clique em **⬇ Exportar** no topo da conversa. Escolha **Hoje**, **Ontem**, **Esta semana** (desde segunda) ou **Tudo**, ou defina as datas. A extensão rola a conversa sozinha (dá para cancelar).
- **Um dia:** passe o mouse numa etiqueta de dia ("Hoje", "quinta-feira", "12/11/2026") e clique em **⬇ Exportar dia**.
- **Pelo menu da mensagem** (setinha ▾ ou clique direito), no topo: **Exportar daqui para baixo** leva aquela mensagem e todas as seguintes.
- **Durante a leitura** a lista de conversas fica travada: clicar em outra conversa só mostra um aviso. Se a conversa mudar mesmo assim (atalho de teclado, notificação), a exportação para e nada é baixado, para não sair um arquivo com a conversa errada.
- **Se você sair da aba** (alt+tab, minimizar, outra janela por cima), a leitura pausa e continua sozinha quando o WhatsApp volta a aparecer. Com a aba escondida o Chrome não desenha as mensagens, e ler assim dava resultado errado.
- **Várias mensagens:** entre em **Selecionar mensagens** e marque as que quiser. Uma barra aparece no canto: **Copiar texto** ou **Exportar** (com áudios, vídeos e arquivos, conforme as opções).

## Transcrever áudios (opcional)

Embaixo de cada áudio aparece **Transcrever**. A transcrição usa o Whisper (`whisper-large-v3-turbo`) do [Groq](https://console.groq.com), que tem uma camada grátis generosa.

1. Pegue uma chave grátis em <https://console.groq.com/keys>.
2. Clique no ícone da extensão, cole a chave em **Chave do Groq** e clique em **Salvar** (a extensão testa a chave na hora).
3. No WhatsApp, clique em **Transcrever** embaixo de um áudio. O texto aparece dentro da bolha.
4. Embaixo do texto ficam as ações: **refazer** (busca o áudio de novo e usa o modelo maior do Groq, `whisper-large-v3`, que erra menos), **excluir**, tela cheia e recolher. Se refazer falhar, o texto antigo fica.
5. Para esconder o texto, clique na setinha ^ no canto da transcrição: ela vira a aba **Ver transcrição** (fica lembrado por áudio). Para ler com letra grande, clique no ícone de tela cheia no canto da transcrição. Lá dá para aumentar e diminuir a letra (A− / A+, ou as teclas + e −), copiar o texto e fechar com Esc.

Com a chave salva, o menu da extensão mostra a cota: áudios e tempo de áudio de hoje (com a porcentagem do limite grátis da sua conta) e o total do mês. O número de áudios de hoje vem do próprio Groq (vale para a conta inteira); o tempo e o mês são contados neste navegador.

A transcrição fica guardada no navegador e entra no `.md` exportado (linha `📝 Transcrição:`) e no `mensagens.json` (campo `transcript`). O idioma se escolhe na aba **Transcrição**; sem escolha, é português no Chrome em português e automático nos outros.

**Privacidade:** só o áudio que você manda transcrever sai do computador, direto para o Groq, com a sua chave. A chave fica só neste navegador (`chrome.storage.local`, não sincroniza).

## Quando algo dá errado: aba Registro

A extensão anota cada etapa (clicou em Transcrever, o arquivo chegou ou não e por quê, resposta do Groq, início e fim da exportação). Um ponto vermelho na aba **Registro** avisa que houve erro novo. Lá dá para filtrar **Só erros** e clicar em **Copiar registro**, que copia tudo com a versão da extensão e do navegador, pronto para enviar a quem vai ajudar. O registro guarda as últimas 300 linhas, só neste navegador, e nunca guarda mensagens, transcrições, nomes de contatos ou de arquivos.

## O que é baixado

Sem mídia, vem só um `.md`. Com mídia, vem um `.zip`:

```
contexto-ia_<conversa>_2026-12-16_14h35m07s.zip
├── conversa.md      ← agrupado por dia e por pessoa, com horário, encaminhadas, citações e ![imagens](midia/...)
├── README.md        ← explica a pasta para a IA (o que é, como ler e como entender os áudios e vídeos); pode ser excluído depois de lido
├── mensagens.json   ← os mesmos dados, estruturados
└── midia/
    ├── imagens/001.jpg
    ├── audios/002.ogg
    ├── videos/003.mp4
    └── arquivos/004-contrato.pdf   ← anexos, com o nome original
```

## Enquanto exporta

Um cartão no topo da conversa mostra o tempo todo o que está saindo: o item de agora, os feixes levando os dados até o `.zip`, quantos MB já vieram e os contadores por tipo. Ele acompanha a transcrição (com a última frase transcrita) e a montagem do arquivo, e dá para cancelar em qualquer etapa. No fim, o cartão dá lugar a um aviso de "Exportação concluída", que some sozinho. A página fica sem som do começo ao fim da exportação. Na conversa, a mensagem cujo arquivo está saindo ganha uma moldura com a porcentagem. Com "reduzir movimento" ligado no sistema, ficam só os textos e a barra.

## Publicar uma versão

1. Suba o número em `manifest.json` (`version`).
2. Rode `powershell -ExecutionPolicy Bypass -File scripts/package.ps1`.
3. Envie `dist/zapdump-v<versão>.zip` na Chrome Web Store. Textos do painel, capturas e imagem promocional estão em `loja/`.

Antes de publicar, rode os testes em `scripts/loja/` (`node testar.mjs`, com `PLAYWRIGHT` e `CHROMIUM` apontando para o pacote e o navegador). Eles usam uma conversa fictícia e um Groq simulado. `capturas.mjs` e `icones.mjs` refazem as imagens. `prints.mjs` monta `loja/prints/`, uma imagem por função (telas do WhatsApp de verdade com dados fictícios). O roteiro do vídeo está em `loja/FUNCIONALIDADES.md`.

O pacote leva só `manifest.json`, `src/`, `icons/` e `popup/`. O `.env`, o logo grande e as variações (`assets/logo/`) ficam de fora.

## Estrutura

```
manifest.json
icons/          ícones da extensão (16, 32, 48, 128)
popup/          menu do ícone na barra do Chrome
src/            scripts que rodam dentro do WhatsApp Web
  page-media.js        (página) pega o arquivo de uma mensagem pelo baixador do WhatsApp
  page-hook.js         (página) plano B: captura o arquivo quando a extensão clica ou toca
  extract.js           lê cada mensagem e pede os arquivos, um por vez
  collect.js           rola a conversa e junta as mensagens
  export.js, zip.js    monta o conversa.md, o README.md para a IA, o mensagens.json e o .zip
  ui.js                botões, menu, janela de exportação, seleção
  stage.js             cartão de exportação
  fx.js                animações em cima da conversa
  icons.js             ícones coloridos (usados também no menu da barra)
  transcribe.js        botão "Transcrever" embaixo dos áudios
  log.js               registro de etapas e erros (aba Registro do menu)
  background.js        service worker: chama o Groq (Whisper)
  vendor/gsap.min.js   GSAP 3.15 (licença padrão gratuita da GSAP)
assets/logo/    logo em 512 px e as variações geradas
scripts/        package.ps1 (gera o .zip da loja), loja/ (testes, capturas e ícones)
loja/           textos e imagens para o painel da Chrome Web Store
```

## Como funciona (e o risco para a conta)

A extensão rola a conversa como uma pessoa e lê o que aparece na tela. Para os arquivos, desde a versão 1.1 ela usa o baixador do próprio WhatsApp Web (`downloadMedia`, o mesmo caminho do whatsapp-web.js e do wa-js), sem clicar, tocar nem abrir nada. Se o arquivo já saiu do servidor, o WhatsApp pede o reenvio ao seu celular, como faz quando você clica na setinha de baixar.

Isso é só leitura: nenhuma mensagem é enviada e os áudios não ficam marcados como ouvidos. Mesmo assim, são partes internas do WhatsApp, que os termos dele não autorizam. O risco é baixo, mas não é zero. Os arquivos são pedidos um por vez.

Se o WhatsApp mudar por dentro e o baixador sumir, a extensão volta sozinha para o jeito antigo: tocar o áudio sem som, abrir o vídeo sem som, passar pelas fotos do álbum e clicar em "Baixar" nos documentos.

A exportação não envia nada para fora. A única coisa que sai é o áudio que você pedir para transcrever, direto para o Groq.

## Limitações (por enquanto)

- **Arquivos antigos:** depois de um tempo o WhatsApp apaga os arquivos do servidor, e só o celular pode reenviar. Ele precisa estar ligado e com internet. Se o arquivo foi apagado do celular, não há como recuperar: o `conversa.md` diz o motivo em cada mensagem.
- **Tamanho:** o `.zip` vai até 4 GB. Passou disso, exporte um período menor ou desligue vídeos e arquivos.
- **Fotos `.HEIC`** (iPhone) saem em HEIC: nem toda ferramenta abre esse formato.
- O WhatsApp muda a página com frequência. Se algo parar de funcionar, os seletores ficam em `src/extract.js` e `src/ui.js`, e os módulos internos em `src/page-media.js`.
