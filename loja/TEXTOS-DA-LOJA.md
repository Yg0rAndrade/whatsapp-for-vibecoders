# Textos para o painel da Chrome Web Store

Painel: <https://chrome.google.com/webstore/devconsole>. Copie cada bloco para o campo de mesmo nome.

## Aba "Detalhes do app" (Store listing)

**Título e resumo:** vêm sozinhos do `manifest.json`.

**Descrição**

```
O Zap Dump exporta conversas do WhatsApp Web para um arquivo que você pode ler, guardar ou entregar a uma IA como o Claude e o ChatGPT.

O QUE ELE FAZ
• Exporta por período: hoje, ontem, esta semana, tudo ou as datas que você escolher.
• Exporta de uma mensagem para baixo, um dia só ou apenas as mensagens selecionadas.
• Leva fotos, áudios, vídeos e documentos em um arquivo .zip. Você escolhe o que entra.
• Organiza o texto por dia e por pessoa, em Markdown e JSON.
• Copia só o texto, se você não precisar de arquivo.
• Transcreve áudios (opcional) e mostra o texto embaixo de cada um, com leitura em tela cheia.

COMO USAR
1. Instale e recarregue o WhatsApp Web, se ele já estiver aberto.
2. Abra uma conversa e clique em Exportar, no topo.
3. Escolha o período e o que vai junto. O arquivo vai para a pasta Downloads.

TRANSCRIÇÃO
A transcrição usa o Groq, uma empresa externa, com uma chave sua, que tem um limite diário grátis. Só os áudios que você mandar transcrever são enviados. Antes de transcrever na exportação, a extensão avisa e pede a sua concordância.

PRIVACIDADE
A exportação é montada no seu navegador. Não temos servidor, anúncios nem medição de uso na extensão. Política completa: https://tudoferramentas.com/zapdump/privacidade

BOM SABER
• Arquivos antigos podem já ter saído do servidor do WhatsApp. Nesse caso, o celular precisa estar ligado e com internet para reenviar.
• A extensão só lê: não envia mensagens nem faz disparo em massa. Ela não é oficial e usa funções internas do WhatsApp Web para baixar as mídias, sem autorização do WhatsApp, que pode restringir contas. O risco é baixo, mas existe.
• Exporte só conversas das quais você participa e que pode guardar. Respeite as outras pessoas e os termos do WhatsApp.

O Zap Dump é um projeto independente do Tudo Ferramentas (https://tudoferramentas.com/zapdump). Não tem vínculo com o WhatsApp, a Meta ou o Groq. WhatsApp é marca da Meta.
```

**Categoria:** Ferramentas (ou "Produtividade > Ferramentas").
**Idioma:** Português (Brasil).
**Ícone da loja:** `icons/icon-128.png`.
**Capturas de tela:** a loja aceita até 5. De `loja/prints/`, nesta ordem: `01-exportar.png`, `03-exportando.png`, `05-daqui-para-baixo.png`, `08-transcrever.png`, `10-arquivo.png`. As outras servem para o site e o vídeo.
**Bloco promocional pequeno:** `loja/promocional-440x280.png`.
**URL da página inicial:** `https://tudoferramentas.com/zapdump`
**URL de suporte:** `https://tudoferramentas.com/contato`

## Aba "Privacidade"

**Finalidade única**

```
Exportar conversas do WhatsApp Web que o usuário escolhe para um arquivo no computador dele, com a opção de transformar os áudios da conversa em texto.
```

**Justificativa de `storage`**

```
Guarda no navegador as preferências de exportação, as transcrições já feitas, a chave do Groq informada pelo usuário, a contagem de uso da transcrição e um registro de erros sem conteúdo de mensagens.
```

**Justificativa da permissão de host** (web.whatsapp.com e, opcional, api.groq.com)

```
web.whatsapp.com: é o único site em que a extensão funciona. Ela lê a conversa aberta para exportar e mostra os botões de exportar e transcrever.
api.groq.com (opcional): pedida só quando o usuário salva a própria chave do Groq. Serve para enviar os áudios que ele mandar transcrever e receber o texto.
```

**Usa código remoto?** Não. Todo o JavaScript está no pacote.

**Dados coletados:** marque
- Informações de identificação pessoal (nomes dos autores das mensagens)
- Informações de autenticação (a chave do Groq)
- Comunicações pessoais
- Conteúdo do site

Não marque as outras. Marque as três declarações do fim da página: elas são verdadeiras para esta extensão.

**URL da política de privacidade:** `https://tudoferramentas.com/zapdump/privacidade`

## Aba "Instruções de teste"

```
1. Abra https://web.whatsapp.com e entre com uma conta do WhatsApp (leitura do QR Code pelo celular).
2. Se a aba já estava aberta antes da instalação, recarregue.
3. Abra uma conversa. No topo, clique em "Exportar", escolha "Hoje" e clique em "Exportar hoje". Um .zip ou .md é baixado.
4. Transcrição (opcional): crie uma chave grátis em https://console.groq.com/keys, abra o menu da extensão, aba "Transcrição", cole a chave, clique em "Salvar chave" e aceite a permissão. Depois clique em "Transcrever" embaixo de um áudio.
```

## Depois de aprovada

Coloque o endereço da loja em `STORE_URL`, no arquivo `app/(app)/zapdump/page.tsx` do Tudo Ferramentas: o "Em breve" vira o botão "Instalar no Chrome".
