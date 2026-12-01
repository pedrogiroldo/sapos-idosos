# Emergência no lugar de "Isso é golpe?"

## Por quê

A pessoa idosa precisa de um caminho curto para pedir ajuda: a quem cuida dela (o responsável, que tem
a outra parte do app) e aos números de emergência do Brasil. "Isso é golpe?" saiu com a junção do modo
responsável; o espaço no pé da tela inicial fica para a Emergência.

## O que muda

- **Tela inicial:** botão vermelho (`sos` #C1121F) "Emergência", com o ícone de sirene, no pé da tela,
  altura `alvoMin` (72). Mockup: canvas, tela 1 (Inicio-v2).
- **Tela `/emergencia`** (mockup 6a):
  - Voltar (pílula escura) e o título "Emergência" em vermelho;
  - os contatos de ajuda: os da configuração que a família mandou (`lerConfigLocal()`) com `ajuda: true`.
    Cada um com a inicial na cor do contato, o nome e "<parentesco> · cuida de você";
  - sem contato de ajuda: "Peça para a família colocar o contato de quem cuida de você.";
  - "Números de emergência": SAMU 192 (Ambulância), Bombeiros 193 (Fogo e resgate), Polícia 190
    (Roubo e violência), em cartões vermelhos.
- **Confirmação** na mesma tela: marca grande, "Ligar para …?", o detalhe, "Sim, ligar" (verde) e
  "Não, voltar". "Sim, ligar" usa `ligar()` (emergência passa pelo discador, ou pelo Telecom quando o
  app é o Telefone padrão). Se falhar, avisa "Não deu para ligar. Tente de novo." e fica na confirmação.
- **Evento:** ligar para um contato de ajuda põe `pedido_ajuda` (`dados.contatoId`) na fila que vai para
  a família, que já mostra "Pediu ajuda". Ligar para 190/192/193 não gera evento (o contrato só tem
  `contatoId`).

## Abordagens

1. **Contato de ajuda da configuração sincronizada** (escolhida): é o que o responsável marca no app
   dele ("Ajuda"); o pedido de ajuda vai para quem ele escolheu.
2. Contato fixo `CONTATO_AJUDA` da demo: não reflete o responsável real.
3. Primeiro contato da lista local do launcher: não diz quem cuida da pessoa.

## Fora do escopo

- Mandar localização ou SMS automático.
- Ligar sem confirmar (um toque errado ligaria para a polícia).
