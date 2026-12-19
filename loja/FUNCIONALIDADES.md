# Zap Dump: funcionalidades e roteiro do vídeo

**Em uma frase:** o Zap Dump pega uma conversa do WhatsApp Web e transforma num pacote que a sua IA entende, com texto, fotos, áudios, vídeos e arquivos.

Cada função tem uma imagem em `loja/prints/`.

| Função | O que faz | Como usar | Imagem |
|---|---|---|---|
| Exportar por período | Baixa hoje, ontem, a semana ou a conversa inteira | Botão **Exportar**, no topo da conversa | `01-exportar.png` |
| Escolher datas | Baixa de um dia até outro | Exportar > **Escolher datas** | `02-escolher-datas.png` |
| Escolher o que vai junto | Liga e desliga áudios, vídeos, arquivos e transcrição. Texto e fotos sempre entram | Na mesma janela | `01-exportar.png` |
| Acompanhar a exportação | Mostra o que está saindo, o tamanho e quantos de cada tipo. Dá para cancelar | Aparece sozinho | `03-exportando.png` |
| Aviso de concluído | Diz quantas mensagens e mídias saíram e o tamanho | Aparece sozinho | `04-concluido.png` |
| Daqui para baixo | Baixa uma mensagem e todas as seguintes | Botão direito na mensagem | `05-daqui-para-baixo.png` |
| Um dia só | Baixa só aquele dia | Passe o mouse na data | `06-um-dia.png` |
| Só algumas mensagens | Baixa ou copia as que você marcar | Menu da mensagem > **Selecionar mensagens** | `07-escolher-mensagens.png` |
| Copiar só o texto | Copia a conversa sem baixar nada | Exportar > **Copiar só o texto** | `01-exportar.png` |
| Transcrever áudio | Põe o texto embaixo do áudio. Dá para refazer, excluir e recolher | **Transcrever**, embaixo do áudio | `08-transcrever.png` |
| Leitor em tela cheia | Mostra a transcrição com letra grande, com A−, A+ e copiar | Ícone de tela cheia na transcrição | `09-leitor.png` |
| Pacote pronto para a IA | Conversa por dia e por pessoa, mídias em pastas e um README que explica tudo para a IA | Abra o `.zip` | `10-arquivo.png` |
| Menu da extensão | Exportar, cota de transcrição e registro de erros | Ícone do Zap Dump no Chrome | `11-menu.png` |

## Roteiro do vídeo

| Parte | Mostre | Fale |
|---|---|---|
| 1. Problema | Conversa cheia de áudio, foto e vídeo | "Cliente manda tudo pelo WhatsApp: áudio, print, vídeo. Passar isso para a IA na mão dá muito trabalho." |
| 2. Solução | Clique em Exportar, escolha Hoje | "Com o Zap Dump, eu clico em Exportar, escolho o período e pronto." |
| 3. Exportando | O cartão com os arquivos saindo | "Ele lê a conversa e vai guardando cada arquivo. Dá para acompanhar tudo." |
| 4. Outros jeitos | Botão direito, data e seleção | "Também dá para exportar de uma mensagem para baixo, um dia só ou só as que eu marcar." |
| 5. Transcrição | Clique em Transcrever e abra o leitor | "Não quer ouvir o áudio? Transcreve e lê, até em tela cheia." |
| 6. Resultado | Abra o `.zip` e arraste para a IA | "A IA recebe tudo organizado, com um arquivo que explica como ler a pasta." |
| 7. Final | Página da extensão | "O link está na descrição. Instala e me conta o que achou." |

## Fale a verdade sobre estes pontos

- A transcrição é opcional e usa o Groq, uma empresa externa, com uma chave grátis da própria pessoa. Só os áudios que ela mandar transcrever saem do computador.
- A extensão não envia mensagens, mas usa partes internas do WhatsApp Web, que os termos dele não autorizam. O risco para a conta é baixo, mas não é zero.
- Arquivos antigos podem já ter saído do servidor. Nesse caso, o celular precisa estar ligado e com internet.
- Não tem vínculo com o WhatsApp nem com a Meta.

**Na gravação:** use uma conversa de teste. Os prints têm nomes trocados, mas o vídeo mostraria seus contatos de verdade na lista ao lado.
