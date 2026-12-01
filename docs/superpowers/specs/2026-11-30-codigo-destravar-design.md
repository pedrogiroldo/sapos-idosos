# Código fixo do responsável para destravar o celular

*30/11/2026 · branch `feat/launcher-tela-inicial-contatos`*

## Intenção

O projeto tem duas partes: o celular do idoso, preso no launcher, e o app controlador do responsável. Só o
responsável pode tirar o idoso do launcher. Para isso existe um **código fixo**, que aparece no app do
responsável e liga os dois celulares. Quando alguém pede, no celular do idoso, para voltar ao celular normal, o
celular pede esse código. Se o código conferir, o launcher desliga. Se não conferir, nada muda.

O launcher não existe sem o app do responsável: o pareamento passa a ser obrigatório.

## Como está hoje

- Segurar o relógio por 1 s abre o painel de demonstração (`/demo`).
- A tela `/codigo-responsavel` tem um teclado de 4 dígitos, mas `conferirCodigo()` sempre devolve `'indisponivel'`.
  Ela nunca destrava.
- O painel de demonstração destrava sem pedir código: "Voltar ao celular normal" chama `restaurarCelular()`, e
  "Usar como celular da família" troca o modo.
- O pareamento tem "Fazer isso depois", que leva ao launcher sem responsável.
- A família só manda configuração (`Configuracao`) quando edita alguma coisa. Logo depois de parear, a sincronização
  devolve `config: null`.
- O bloqueio de mensagens (Luiz) tem um código TOTP do Google Authenticator. **Ele não muda.** O código de
  destravar é outro, independente.

## Objetivos

- Segurar o relógio por 1 s abre a tela do código do responsável.
- O código certo leva ao menu "Voltar ao celular normal", que desliga o vigia e abre a escolha da tela inicial (o
  `restaurarCelular()` que já existe). O código errado não faz nada além de avisar.
- O código é fixo, tem 4 dígitos e é um por idoso. Ele aparece no app da família, na tela do idoso acompanhado.
- A conferência acontece no celular do idoso, sem internet.
- O launcher só existe depois de parear.

## Fora do escopo

- O código TOTP do WhatsApp, que continua como está.
- Destravar à distância, pelo app da família.
- O iPhone.

## Antiobjetivos

- Qualquer caminho no celular do idoso que destrave sem o código. Inclui o painel de demonstração e a troca de modo.
- O código em texto legível no celular do idoso.
- O idoso preso sem saída porque o código não chegou: o código precisa estar no aparelho desde o pareamento.
- O código aparecer no log.

## Abordagens

| | Como | Troca |
|---|---|---|
| **A. Conferência no celular do idoso (escolhida)** | A API cria o código. O celular do idoso recebe só sal + hash e confere localmente. | Funciona sem internet. O código chega na sincronização ou no pareamento. |
| B. Conferência na API | O celular manda o que foi digitado, e a API responde. | Mais simples, mas sem internet não destrava. |
| C. Igual ao A, com o código escolhido pelo responsável | O responsável digita o próprio código. | Mais fácil de lembrar e de adivinhar, além de ser mais uma tela. |

A Ingridy escolheu o **A** (30/11) e decidiu por um **código fixo** de **4 dígitos**, não pelo TOTP.

## Desenho

### API

- Campo novo em `Dispositivo` (idoso): `codigoDestravar String?`, com os 4 dígitos. Fica legível no servidor
  porque a família precisa ver o código.
- O código é criado quando falta: no aceite do pareamento, e de forma preguiçosa na sincronização e no `GET` de
  detalhe, o que cobre os idosos que já estavam pareados. Usa `crypto.randomInt`, 4 dígitos, com zeros à esquerda.
- **Para o celular do idoso** sai só `destravar: { sal, hash }`:
  - na resposta de `POST /sincronizacao`, sempre presente (é pequeno);
  - na resposta de `GET /pareamentos/atual` quando `pareado: true`, para o código estar no celular assim que o
    pareamento é aceito.
  - O hash é PBKDF2-HMAC-SHA256 (`codigo`, `sal`, 100 000 iterações, 32 bytes), em base64. O sal é aleatório
    (16 bytes) e muda junto com o código. O PBKDF2 vem no Android (`javax.crypto`) e no Node; o `scrypt` exigiria
    uma biblioteca no Android.
- **Para a família:**
  - `GET /acompanhados/:idosoId` inclui `codigoDestravar`;
  - `POST /acompanhados/:idosoId/codigo-destravar` sorteia um código novo e devolve.
- Contratos em `packages/contratos`.

### Celular do idoso (nativo)

- O módulo Kotlin guarda sal + hash em SharedPreferences, como o `Bloqueio`:
  - `definirCodigoDestravar(sal, hash)`;
  - `conferirCodigoDestravar(codigo)`, que devolve `'certo' | 'errado' | 'travado' | 'sem_codigo'`.
- A trava é igual à do WhatsApp: depois de 5 erros, 5 minutos sem tentar. Ela fica no nativo, para ninguém zerar a
  contagem pelo JS.
- A sincronização e a confirmação do pareamento chamam `definirCodigoDestravar` sempre que recebem o par.

### Celular do idoso (telas)

- Segurar o relógio (`inicio.tsx`) passa a abrir `/codigo-responsavel` em vez de `/demo`.
- `/codigo-responsavel`:
  - continuam as 4 caixas;
  - `conferirCodigo` usa o nativo;
  - avisos: "Código errado. Tente de novo." e "Muitas tentativas. Espere 5 minutos e tente de novo.";
  - `sem_codigo` (não deveria acontecer): "Este celular ainda não recebeu o código. Ligue a internet e tente de
    novo.", e a tela pede uma sincronização na hora.
- O código certo abre um menu, no visual do launcher:
  - **"Voltar ao celular normal"**: `marcarRestaurado()` + `restaurarCelular()`, o mesmo que o painel faz hoje;
  - **"Painel de demonstração"**: abre `/demo`;
  - **"Cancelar"**: volta para a tela inicial.
- O painel de demonstração perde "Voltar ao celular normal" e "Digitar o código do responsável". Ele só é
  alcançado pelo menu, então "Usar como celular da família" passa a ficar atrás do código.

### Pareamento obrigatório

- `/parear` perde "Fazer isso depois". Sem internet, a mensagem passa a ser "Sem internet agora. Ligue a internet
  para continuar.", com "Tentar de novo". O "Voltar" para trocar o modo continua.
- No modo idoso sem pareamento, `/inicio` redireciona para `/parear`, inclusive em instalações antigas.

### App da família

- Na tela do idoso (`app/familia/[idosoId]/index.tsx`), um cartão:
  - "Código para destravar o celular", com os 4 números grandes (`1 2 3 4`);
  - o texto "Digite no celular dela, segurando o relógio por 1 segundo.";
  - o botão "Trocar código", que pede confirmação.
- O código vale para todos que acompanham o mesmo idoso.

## Decisões do Claude (podem ser corrigidas)

- É um código por idoso, compartilhado entre os responsáveis.
- O painel de demonstração só abre depois do código.
- Quando o responsável deixa de acompanhar o idoso, o celular mantém o último código até um novo pareamento. Ele
  nunca fica sem código.
- Risco aceito (Ingridy escolheu 4 dígitos, 30/11): com a trava de 5 erros a cada 5 minutos, quem tentar todos os
  10 000 códigos no aparelho leva cerca de 7 dias. Com acesso root ao celular, o hash de um código de 4 dígitos pode ser quebrado. O PBKDF2 com 100 000
  iterações deixa isso lento, e o sal muda a cada troca.

## Testes

- API: criação no aceite, criação preguiçosa, troca, `destravar` presente na sincronização e no pareamento, e o
  código fora da resposta do idoso.
- Kotlin: conferir certo, errado, travado depois de 5 erros, liberado depois de 5 min, sem código.
- JS:
  - o relógio abre o código;
  - código certo mostra o menu e "Voltar ao celular normal" restaura;
  - código errado e travado mostram o aviso;
  - o pareamento não tem mais "Fazer isso depois";
  - o modo idoso sem pareamento vai para `/parear`;
  - o cartão da família mostra e troca o código.
- No aparelho: um item novo no roteiro.
