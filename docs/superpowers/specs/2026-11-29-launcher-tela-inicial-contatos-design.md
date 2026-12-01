# Launcher seguro: tela inicial, contatos e chamada recebida — design

*29/11/2026 · issue #3 · branch `feat/launcher-tela-inicial-contatos`*

## Intenção

A tela inicial que já existe (`app/inicio.tsx`) funciona, mas ainda segue o design system "App família" (fonte do sistema, alvos de 64px, tema claro e escuro) e só tem quatro atalhos. A issue #3 pede uma tela inicial redonda para o idoso: **ícones grandes, só o que é seguro, nada que pareça funcionar e não funcione**, e contatos com ligação em um toque.

Este design leva para o app as telas desenhadas e revisadas com a Ingridy no canvas de mockups e acrescenta a tela de chamada recebida por cima da tela do fabricante.

**Sucesso:** num Android 10+ físico (o Samsung da equipe), com o app como tela inicial:
1. A tela inicial mostra relógio, data, estado do celular, estado da proteção, seis blocos grandes e "Isso é golpe?", e todo bloco abre algo de verdade.
2. O idoso liga para um contato da lista com dois toques (contato → "Sim, ligar"), ou disca um número no nosso teclado.
3. Quando o celular toca, a nossa tela "Estão ligando para você" aparece por cima da tela do fabricante, e "Atender" e "Recusar" funcionam.

## Referências

- Mockups (canvas): https://claude.ai/artifact/BX6C9m4yFtcrqHQwjKAN7r. Cada quadro tem notas ao lado com o comportamento esperado e estados extras que podem ser ligados em Tweaks.
  - `1b · Início adaptado`, `1c · Meu celular`, `1d · Chamada recebida`
  - `2b · Ligar para`, `2c · Confirmar`, `2d · Discar um número`
  - O quadro `2e · Adicionar contato` ficou de fora: só o responsável vai cadastrar contatos.
- Design system "Launcher Sênior": https://claude.ai/artifact/UndYzeqE7uz4hrPeXTWemS (`README.md` + `tokens.json`).
- Issue: https://github.com/pedrogiroldo/sapos-idosos/issues/3
- Design anterior: `docs/superpowers/specs/2026-11-19-prototipo-modo-protegido-design.md`.

## Objetivos

1. **Tema do Launcher Sênior** nas telas do launcher: tokens novos num arquivo próprio e a fonte Atkinson Hyperlegible embutida no app.
2. **Tela inicial (1b)** no lugar da atual, mantendo o que a atual já faz (proteção pendente, demo escondido, "voltar" preso).
3. **Meu celular (1c):** bateria, sinal, internet e lanterna.
4. **Contatos:** lista (2b), confirmação antes de ligar (2c) e teclado de discar (2d), com os contatos guardados no aparelho.
5. **Chamada recebida (1d)** por cima da tela do fabricante, começando com um teste descartável (spike) em aparelho real.
6. Testes (`pnpm mobile test`) cobrindo atalhos, telas novas e o armazenamento de contatos; roteiro de teste em aparelho atualizado.

## Fora do escopo

- **Tela de bloqueio.** A Ingridy ainda está decidindo o que fazer com ela.
- **Telefone padrão do Android** (`ROLE_DIALER` + `InCallService`) e tela própria durante a ligação. A conversa continua na tela do fabricante. Se o spike da chamada recebida falhar, essa vira uma issue própria (ver "Plano B").
- **Alarmes próprios.** O bloco Alarmes só abre o relógio do celular.
- **Remédios, SOS, volume do toque, mensagens de texto, vídeo-chamada.** Saíram dos mockups.
- **Cadastrar, editar, apagar e reordenar contatos no celular do idoso.** Isso vai ser feito só pelo responsável, na versão dele (decisão da Ingridy). Até lá, os contatos entram pelo painel de demo.
- **Agenda do Android.** A lista do app é separada: o app não lê nem grava a agenda do celular. Quem só está na agenda aparece na chamada recebida como número, sem nome.
- **Versão do responsável** e edição à distância da configuração. O formato do arquivo de contatos já é pensado para ela, mas a sincronização não entra.
- iPhone.

## Antiobjetivos (falha mesmo funcionando)

- Um bloco ou botão que não faz nada, ou que leva a uma tela vazia ou sem volta.
- O idoso perder uma ligação por causa da nossa tela de chamada recebida, inclusive quando ela falha. Na dúvida, a tela do fabricante continua lá por baixo, funcionando.
- Ligação disparada sem querer: todo caminho até `ACTION_CALL` passa pela confirmação (2c).
- Toque longo, arrastar ou deslizar em qualquer tela do idoso. A única exceção que já existe, segurar o relógio para abrir o demo, fica escondida e é para quem apresenta.
- Dados reais. Nomes e números de exemplo são inventados (regra do edital).

## Decisões tomadas com a Ingridy

| Assunto | Decisão |
| --- | --- |
| Design system | Launcher Sênior **só nas telas do launcher**. As outras telas (alerta de golpe, "Isso é golpe?", primeira execução, demo) continuam no App família. |
| Tema escuro | O Launcher Sênior tem um tema só, claro. A issue pede capturas em claro e escuro; para as telas do launcher vale só o claro. Isso precisa ser anotado na issue. |
| Blocos da tela inicial | Ligar, WhatsApp, Tirar foto, Gravar vídeo, Ver fotos, Alarmes. |
| Faixa de estado | Bateria, internet e lanterna. Sinal fica só em "Meu celular". |
| Peças de proteção | Mantidas: faixa "Protegida" / "Ativar a proteção" (mesmo lugar nos dois estados), "Isso é golpe?" e o demo ao segurar o relógio por 1 s. |
| Alarmes | O bloco abre o relógio do próprio celular. Sem tela de alarme nossa. |
| Ligar para contato | Toque no contato → confirmação "Ligar para Ana?" → `ACTION_CALL`. |
| Discar um número | Teclado nosso, com cara de telefone, que passa pela mesma confirmação. |
| Cadastro de contatos | Só o responsável cadastra. Sem tela de adicionar contato no celular do idoso. |
| Agenda do celular | Separada da lista do app. |
| Chamada recebida | Caminho B: a nossa tela aparece por cima da do fabricante, com spike primeiro. |

## Abordagens consideradas para a chamada recebida

| | Como | Troca |
| --- | --- | --- |
| A | O app vira o telefone padrão (`ROLE_DIALER` + `InCallService`) | Controle total, mas obriga a fazer a tela durante a ligação (viva-voz, mudo, teclado, Bluetooth, espera). Se quebrar, o idoso não atende. |
| **B (escolhida)** | O app percebe o toque e abre a nossa tela por cima; "Atender" e "Recusar" usam o `TelecomManager` | Custo médio e reaproveita a notificação de tela cheia do alerta de golpe. Frágil: a tela do fabricante pode ficar por cima, e Samsung e Xiaomi limitam apps em segundo plano. |
| C | Deixar para depois | Sem custo, mas fica fora algo que a Ingridy pediu. |

**Por que B:** entrega a tela pedida sem assumir o risco de o idoso não conseguir atender. O spike mostra cedo se ela fica por cima de forma confiável.

## Como funciona

### Tema e fonte

- Novo arquivo `src/temaSenior.ts`, gerado à mão a partir do `tokens.json` do Launcher Sênior: cores (`surface`, `surfaceRaised`, `surfaceMuted`, `border`, `ink`, `inkMuted`, `inkInverse`, `fnLigar`, `fnMensagens`, `fnVideo`, `fnFotos`, `fnCamera`, `sos`, `callSurface`, `callInkMuted`), tipografia (`clock` 72, `display` 44, `title` 34, `action` 30, `label` 26, `body` 24, `caption` 18), espaços (8, 14, 20, 24), raios (16, 22, 999) e tamanhos (`targetMin` 72, `targetPrimary` 96, `tileMin` 124, `avatar` 76).
- Duas cores que o design system ainda não tem entram no arquivo com um comentário pedindo para virarem tokens: `fnAlarmes` (`#6B5300`) e `lanternaAcesa` (`#FFD84D`).
- Atkinson Hyperlegible (400 e 700) vem como arquivo de fonte em `assets/fonts/` e é carregada com `expo-font`, que já é dependência. Nada de baixar fonte da internet em tempo de execução: o celular do idoso pode estar sem internet.
- As telas do launcher não usam `useTema()`: ficam sempre claras, mesmo com o celular no modo escuro.

### Tela inicial (1b) — `app/inicio.tsx`

De cima para baixo:
1. **Relógio e data.** Segurar o relógio por 1 s abre `/demo`, como hoje.
2. **Faixa do celular**, com três partes:
   - **Bateria:** porcentagem; com 15% ou menos (escolha do construtor), mostra "Carregar" com o fundo invertido.
   - **Internet:** "Internet", ou "Sem internet" com o fundo invertido.
   - **Lanterna:** liga e desliga na hora; quando acesa, fica amarela e mostra "Acesa".

   Tocar em bateria ou internet abre "Meu celular".
3. **Faixa de proteção**, sempre no mesmo lugar: "Protegida" (escudo verde), ou "Ativar a proteção" (botão que abre `/primeira-execucao`), conforme `proximaPendente(estado)`. O redirecionamento automático da primeira visita continua como está.
4. **Seis blocos** em grade 2×3:

   | Bloco | Cor | Abre |
   | --- | --- | --- |
   | Ligar | `fnLigar` | `/contatos` |
   | WhatsApp | `fnMensagens` | o app pelo pacote (já existe; sem WhatsApp → Play Store) |
   | Tirar foto | `fnCamera` | câmera em modo foto (`android.media.action.STILL_IMAGE_CAMERA`, já existe) |
   | Gravar vídeo | `fnVideo` | câmera em modo vídeo (`android.media.action.VIDEO_CAMERA`) |
   | Ver fotos | `fnFotos` | galeria (`MAIN` + `APP_GALLERY`, já existe) |
   | Alarmes | `fnAlarmes` | relógio do celular (`android.intent.action.SHOW_ALARMS`) |

5. **"Isso é golpe?"** com contorno, abre `/golpe`.

O "voltar" continua preso nesta tela.

A lista de blocos continua em `src/atalhos.ts`, como lista fechada. Cada atalho ganha `cor` e `icone`, e todo atalho que abre outro app precisa ter um plano B. Se a câmera, o relógio ou a galeria não abrirem (aparelho sem o app, intent recusada), o app mostra um aviso curto em tela cheia ("Não deu para abrir o relógio deste celular") com um botão "Voltar", em vez de falhar em silêncio. Hoje o erro é engolido (`.catch(() => undefined)`).

### Meu celular (1c) — `app/meu-celular.tsx`

Três cartões grandes, cada um com uma frase simples:
- bateria e porcentagem;
- sinal ("Sinal bom" / "Sinal fraco" / "Sem sinal");
- internet ("Pelo Wi-Fi" / "Pelos dados do celular" / "Sem internet").

Embaixo, o botão grande "Acender lanterna" / "Apagar lanterna".

**Como ler o estado do celular:**
- **Bateria:** `expo-battery`, dependência nova.
- **Internet:** `@react-native-community/netinfo`, dependência nova, ou uma função no módulo Kotlin. Escolha do construtor.
- **Sinal:** `TelephonyManager.getSignalStrength().level`, numa função nova do módulo Kotlin.
- **Lanterna:** `CameraManager.setTorchMode`, numa função nova do módulo Kotlin. Não precisa de permissão de câmera. O estado da lanterna fica num lugar só, para que a faixa da tela inicial e "Meu celular" mostrem a mesma coisa.

### Contatos

**Armazenamento.** Um arquivo JSON no armazenamento interno do app, gravado e lido pelo módulo Kotlin (o mesmo esquema da `BaseLocal`). Assim a tela de chamada recebida, que roda em Kotlin, consegue mostrar o nome do contato. Formato:

```json
{
  "versao": 1,
  "contatos": [
    { "id": "c1", "nome": "Ana", "numero": "+5511987654321", "relacao": "Filha" }
  ]
}
```

- `numero` é sempre gravado em E.164 (`+55` + DDD + número). A normalização usa a mesma regra de `Numero.kt`.
- `relacao` é opcional. O painel de demo preenche, e depois o responsável preenche à distância.
- Até 5 contatos, para caber sem rolar a tela. A gravação recusa mais que isso.
- Quem grava é o painel de demo (`app/demo.tsx`), com um botão que preenche a lista com contatos inventados (nome, número e relação) e outro que esvazia. Depois, a versão do responsável grava pelo mesmo módulo.
- Na primeira execução sem arquivo, a lista começa vazia.

**Lista (2b) — `app/contatos.tsx`:**
- "Voltar" e o título "Ligar para".
- Os cartões dos contatos. O cartão inteiro é o alvo do toque. Ele mostra a inicial num círculo colorido (cor estável por contato, tirada da paleta das funções), o nome e, se houver, a relação.
- "Discar um número" no fim da tela.
- Lista vazia: "Ainda não tem ninguém aqui. Peça para alguém da família colocar os contatos."

**Confirmação (2c) — `app/ligar.tsx`, recebe o número (e o contato, se houver):**
- Inicial grande, "Ligar para Ana?" e a relação e o número formatado embaixo.
- "Sim, ligar" (verde, 112px) e "Não, voltar" (contorno).
- No "Sim":
  - com a permissão `CALL_PHONE`, abre `ACTION_CALL` com `tel:`;
  - sem a permissão, abre `ACTION_DIAL` com o número preenchido, e o idoso toca no verde do fabricante.
- Número que não é de contato: mostra o número grande e "Não está nos seus contatos".
- Depois da ligação, o Android volta para a tela anterior do app.

**Discar (2d) — `app/discar.tsx`:**
- Teclado 3×4 de teclas redondas brancas (1–9, `*`, 0 com "+", `#`), com as letras embaixo dos números.
- Número no topo, formatado enquanto digita: `(11) 98765-4321`. Usar e estender `formatarTelefone` de `src/textos.ts`.
- "Apagar" sempre à direita do número, com ícone e texto, apagado enquanto não há nada para apagar.
- O botão verde redondo de ligar acende a partir de 3 dígitos e leva à confirmação (2c). Assim cabem números de emergência (190, 192, 193), números curtos e números com 0 + operadora ou +55. A formatação `(11) 98765-4321` só é aplicada quando o número tem forma de telefone brasileiro. Nos outros casos, o número aparece como foi digitado. *(Decisão do Claude: o idoso não pode ficar sem caminho para ligar para a emergência pelo launcher.)*
- Números de emergência: o Android não deixa `ACTION_CALL` ligar para eles. A confirmação usa `ACTION_DIAL`, e o idoso toca no verde do fabricante. Isso precisa estar no roteiro de teste, sem ligar de verdade para a emergência (testar até a tela do discador abrir).
- Se o número digitado for de um contato, mostra "É a Ana" embaixo dele.

### Chamada recebida (1d)

**Spike primeiro (descartável, sem testes).** Antes de construir a tela de verdade, um build de teste responde três perguntas no Samsung que a equipe tem:
1. Uma activity aberta por notificação de tela cheia, disparada quando o telefone começa a tocar, fica por cima da tela de chamada do fabricante? Com a tela ligada e com a tela desligada?
2. `TelecomManager.acceptRingingCall()` atende e `endCall()` recusa a partir dela?
3. Com o app em segundo plano há horas, ainda dá tempo de mostrar a tela?

**Critério para passar (decisão da Ingridy): tem que passar em tudo.** As três perguntas precisam dar "sim" no Samsung, com a tela ligada e desligada, com o app recém-aberto e em segundo plano há horas, e sem nenhuma liberação feita à mão no aparelho. Qualquer "não" leva ao Plano B. A equipe não tem Xiaomi: o resultado nele fica como "não testado" no roteiro.

O resultado vai para `docs/roteiro-teste-aparelho.md`.

**Se o spike passar**, a tela entra assim:
- **Detectar o toque:** um `TelephonyCallback` (`CallStateListener`, estado `RINGING`) registrado pelo módulo Kotlin. Exige `READ_PHONE_STATE`, nova permissão pedida na primeira execução. O número vem da `CallScreeningService` quando ela é chamada (só para números fora da agenda do celular) ou de `READ_CALL_LOG`. Qual dos dois usar sai do spike.
- **Mostrar a tela:** notificação de tela cheia (`USE_FULL_SCREEN_INTENT`, já usada pelo alerta de golpe) abrindo uma activity nativa simples, ou a rota React em `app/chamada.tsx`. A escolha também sai do spike: a activity nativa abre mais rápido com o app frio.
- **Tela:**
  - "Estão ligando para você";
  - contato da nossa lista: inicial grande, nome e relação;
  - número fora da lista: o número e "Não está nos seus contatos";
  - "Atender" (verde, 112px) e "Recusar" (contorno vermelho `sos`);
  - "Toque uma vez. Não precisa arrastar."
- **Atender:** `acceptRingingCall()`, e a nossa tela fecha, deixando a tela do fabricante durante a conversa (`mostrarTelaChamada()` já existe).
- **Recusar:** `endCall()` (já existe como `encerrarChamada`).
- **Quando a ligação para de tocar** (atendida em outro lugar, desistência, caiu): a nossa tela fecha sozinha.
- **Prioridade:** se a triagem decidir "Avisar" (número de golpe), vale o alerta "Cuidado!" que já existe, não esta tela. As duas não aparecem juntas.
- **Qualquer falha** (permissão negada, exceção, tela não sobe): a tela do fabricante funciona normalmente. A nossa nunca é condição para atender.

**Plano B.** Se o spike mostrar que a tela não fica por cima de forma confiável, a 1d sai desta issue e vira uma issue nova para o caminho A (telefone padrão). O resto da issue segue sem ela.

### Permissões novas

| Permissão | Para quê | Onde pedir |
| --- | --- | --- |
| `CALL_PHONE` | ligar direto da confirmação | no primeiro "Sim, ligar" (sem ela, cai em `ACTION_DIAL`) |
| `READ_PHONE_STATE` | saber que o telefone está tocando, sinal, `mostrarTelaChamada` | passo opcional no fim da primeira execução, se o spike passar |
| `READ_CALL_LOG` | número de quem liga, se o spike apontar essa saída | junto com `READ_PHONE_STATE`, só se necessário |

**Essas permissões não entram na lista de passos da proteção** (`ORDEM` em `src/estadoPermissoes.ts`) e não mexem na faixa "Protegida". Assim, quem negar `CALL_PHONE` continua "Protegida" e não é redirecionado a cada execução. *(Decisão do Claude.)*
- `CALL_PHONE` é pedida na hora do uso, no primeiro "Sim, ligar". Se for negada, cai em `ACTION_DIAL`.
- `READ_PHONE_STATE` (e `READ_CALL_LOG`, se precisar) é pedida num passo próprio no fim da primeira execução, "Mostrar quem está ligando". Esse passo pode ser pulado e aparece de novo uma vez em "Meu celular" se ficar pendente.
- Quem já passou pela primeira execução não é redirecionado de novo.

Elas entram em `PERMISSOES` do plugin (`modules/protecao-android/plugin/index.ts`), com testes no `plugin.test.ts`. A Play Store restringe `READ_CALL_LOG`, mas a publicação está fora do escopo (APK direto).

Também entram em `<queries>` as intents usadas para checar se há app que responde (câmera de vídeo, relógio), como já foi feito com o WhatsApp.

### Android em geral

- **Voltar:** preso só na tela inicial. Nas outras telas, volta uma tela.
- **Home:** sempre leva à tela inicial, que é o próprio app.
- **Reinício do aparelho:** o app continua como tela inicial (escolha do Android). O ouvinte da chamada recebida precisa ser registrado de novo quando o app abre depois do reinício.
- **Fabricantes:** todo item de "Integração com o Android" da issue entra no roteiro de teste no Samsung. A equipe não tem Xiaomi/Redmi/Poco, e a issue pede os dois: isso precisa ser anotado na issue.

## Testes

- **Unitários (`pnpm mobile test`, jest-expo):**
  - lista de atalhos: ids, rótulos, ação de cada um e o caminho de falha;
  - formatação e validação de número (10/11 dígitos, E.164, repetido);
  - armazenamento de contatos com o módulo nativo simulado (limite de 5, vazio, número normalizado);
  - telas 1b, 1c, 2b, 2c, 2d: render, estados (pendente/protegida, bateria fraca, sem internet, lanterna, lista vazia/cheia, número curto) e navegação.
- **Plugin:** as permissões e `<queries>` novas aparecem no manifesto.
- **Kotlin:** as funções novas (lanterna, sinal, contatos) seguem o padrão do módulo, sem testes instrumentados nesta issue.
- **Aparelho real:** `docs/roteiro-teste-aparelho.md` ganha um passo por bloco, por tela nova e pela chamada recebida, com o resultado no Samsung.
- **Capturas** das telas, só no claro (ver "Decisões").

## O que fica para o construtor

- A divisão em componentes (bloco, cartão de contato, botão principal/contorno, cabeçalho com "Voltar") e se o tema vira hook ou constante.
- O limite de bateria fraca e a cor do círculo de cada contato.
- O nome das rotas, se houver motivo para fugir dos nomes acima.
- Netinfo ou Kotlin para o estado da internet.
