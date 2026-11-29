# App como telefone padrão do Android — design

*29/11/2026 · continuação da issue #3 · branch `feat/telefone-padrao` (sai de `feat/launcher-tela-inicial-contatos`)*

## Intenção

O teste no Samsung (spike da Task 9 do plano do launcher, branch `spike/chamada-recebida`) mostrou que uma tela nossa abre por cima da chamada em menos de 0,1 s, e que "Atender" e "Recusar" funcionam. Mesmo assim, **a tela ou o pop-up de chamada do Samsung aparece junto em todos os casos**. Nada que o app faça como launcher impede isso: só o app que é o **Telefone padrão** do Android decide quais telas de ligação aparecem.

A Ingridy decidiu que o app vira o Telefone padrão. Com isso, toda ligação, recebida ou feita, passa a ter só telas nossas, e o idoso nunca cai na interface do fabricante. De bônus, a proteção contra golpe passa a valer também para números da agenda: hoje o Android só consulta o app para números fora dela.

**Sucesso:** no Samsung Galaxy A55 (Android 14), com o app como tela inicial e Telefone padrão:
1. Ligação recebida: aparece só a nossa tela de chamada recebida (1d), ou a de golpe (3b), sem nenhuma tela ou pop-up do Samsung, com a tela ligada, desligada, bloqueada e com outro app na frente.
2. "Atender" abre a tela de ligação (3a) com o tempo correndo; "Recusar" e "Não atender" encerram.
3. Ligação feita pelo app (contato ou teclado): depois do "Sim, ligar", aparece a tela 3a em "Chamando…", que vira "Em ligação com" quando a pessoa atende.
4. Viva-voz liga e desliga; "Desligar" encerra; com fone Bluetooth conectado, o som vai para o fone.
5. Encostar o celular na orelha apaga a tela, e afastar acende de novo.

## Referências

- Mockups (canvas): https://claude.ai/artifact/BX6C9m4yFtcrqHQwjKAN7r
  - `1d · Chamada recebida`: tocando, contato ou número desconhecido.
  - `3a · Ligação: chamando e em ligação`: Tweaks › estado.
  - `3b · Tocando: número de golpe`.
  - A nota azul "Telas de ligação" ao lado.
- Design do launcher: `docs/superpowers/specs/2026-11-29-launcher-tela-inicial-contatos-design.md`. Este documento substitui a seção "Chamada recebida (1d)" e o "Plano B" de lá.
- Design system Launcher Sênior: https://claude.ai/artifact/UndYzeqE7uz4hrPeXTWemS
- Resultado do spike: `.superpowers/sdd/2026-11-29-launcher-tela-inicial-contatos/progress.md` (linhas "Spike caso…") e o código em `spike/chamada-recebida` (`ChamadaSpike.kt`, `ChamadaSpikeActivity.kt`), que serve só de referência.

## Decisões tomadas com a Ingridy

| Assunto | Decisão |
| --- | --- |
| Papel no Android | O app vira o Telefone padrão (`ROLE_DIALER`) e desenha todas as telas de ligação. |
| Como construir | **Telas nativas em Kotlin** (abordagem A). |
| Durante a ligação | Só dois botões: **Viva-voz** e **Desligar**. |
| Teclado durante a ligação | Não tem. Consequência aceita: não dá para responder menus "digite 1". |
| Visual | Mockups 1d, 3a e 3b aprovados como estão. |
| Proteção | Ser o Telefone padrão conta para a faixa "Protegida". |
| Emergência | Depois da confirmação, o app liga direto e a ligação aparece na 3a. |
| Ligação perdida | Aviso nosso, que abre a confirmação para ligar de volta. |

## Abordagens consideradas

| | Como | Troca |
| --- | --- | --- |
| **A (escolhida)** | Serviço de ligação e telas nativas em Kotlin | Aparece na hora, mesmo com o app fechado, e não depende do React. O visual é copiado do tema para o Kotlin (telas pequenas). |
| B | Serviço em Kotlin abre rotas React | Reaproveita tema e componentes, mas com o app fechado o React leva 1–2 s para subir enquanto toca, e um erro de JS deixa sem tela para atender. |
| C | Tocando nativo, em ligação React | Dois jeitos de fazer tela de ligação, com uma passagem frágil no meio da chamada. |

**Por que A:** atender e desligar é o que não pode falhar. As telas têm 2 ou 3 botões. Os dados que elas precisam (contatos, base de golpes, regra) já estão no Kotlin.

## Objetivos

1. O app pode virar o Telefone padrão: o manifesto declara o que o Android exige, e a primeira execução pede o papel.
2. Um serviço de ligação (`InCallService`) nativo recebe todas as ligações e abre as nossas telas.
3. Uma tela nativa de ligação com quatro estados (tocando, tocando com golpe, chamando, em ligação), seguindo 1d, 3b e 3a.
4. Golpe decidido dentro do serviço de ligação, para **todas** as ligações recebidas: "Avisar" mostra a 3b, e "Bloquear" recusa sem tocar.
5. Viva-voz, desligar, sensor de proximidade e Bluetooth automático.
6. Testes JVM para a lógica pura e roteiro no Samsung.

## Fora do escopo

- Teclado durante a ligação, mudo, trocar de fone à mão, juntar ligações (conferência), colocar em espera à mão.
- Ver ou apagar o histórico de ligações dentro do app.
- Correio de voz.
- Modo quiosque (impedir acesso às telas normais do celular). Fica para uma issue própria.
- iPhone.

## Antiobjetivos (falha mesmo funcionando)

- O idoso não conseguir atender ou desligar porque a nossa tela não apareceu ou travou. **Qualquer falha nossa ao mostrar a tela tem que deixar a ligação atendível de algum jeito.** Veja "Rede de segurança".
- Ligação de emergência atrapalhada pelo app.
- Duas telas de golpe ao mesmo tempo (a nossa 3b e o alerta antigo em React).
- Tela acesa encostada na orelha, com o rosto apertando botões.
- Tocar sem som: o toque continua sendo do Android.

## Como funciona

### Papel de Telefone

- **Manifesto, via o config plugin `modules/protecao-android/plugin/index.ts`:**
  - **Serviço de ligação.** `SaposInCallService` exportado, com `android.permission.BIND_INCALL_SERVICE`, intent-filter `android.telecom.InCallService` e o meta-data `android.telecom.IN_CALL_SERVICE_UI = true`. **Sem** `IN_CALL_SERVICE_RINGING`: com ele, o Android deixaria de tocar e vibrar, e o app teria que fazer isso. *(Decisão do Claude, apontada pela revisão: o toque continua sendo do Android.)*
  - **Discador.** A `MainActivity` ganha intent-filters de `android.intent.action.DIAL`: um sem dados e outro com `scheme="tel"`. É o que o Android exige de um Telefone padrão. Esses intents abrem a rota React `/discar`. Se vierem com número, ele já aparece digitado (o teclado `app/discar.tsx` passa a aceitar `?numero=`).
  - **Tela de ligação.** `ChamadaActivity`, não exportada, com `showWhenLocked`, `turnScreenOn`, `launchMode="singleInstance"`, `excludeFromRecents`, `taskAffinity` própria e retrato.
- **Pedir o papel:** `RoleManager.createRequestRoleIntent(ROLE_DIALER)`, num passo novo da primeira execução (ver "Primeira execução"). O módulo ganha `ehTelefonePadrao(): Boolean` e `pedirPapelTelefone(): Promise<Boolean>`, no mesmo molde do papel de triagem que já existe.
- **Se o app não for o Telefone padrão**, tudo continua como hoje: telas do Samsung e alerta "Cuidado!" pela triagem.

### Serviço de ligação

- `SaposInCallService` acompanha a lista de `Call` (`onCallAdded` / `onCallRemoved` e `Call.Callback`) e guarda num objeto único (`EstadoLigacao`) a ligação em foco, com estado, número, contato, golpe e início da conversa.
- **Ligação recebida (`STATE_RINGING`):**
  1. Lê o número (`call.details.handle`).
  2. Procura o contato com `ContatosLocais.acharPorNumero`.
  3. Pede a decisão de golpe com a mesma função `decidir` e a `BaseLocal` que a triagem usa hoje.
  4. Com `Bloquear`, faz `call.reject(false, null)` e não mostra nada, igual ao comportamento atual.
  5. Com `Avisar`, o estado da tela vira "golpe". Com `Permitir`, vira "tocando".
  6. Abre a `ChamadaActivity` **direto, sempre**. Um serviço de ligação e o app de tela inicial podem abrir telas mesmo em segundo plano. Também posta a **notificação de tela cheia** (categoria `CALL`, canal próprio de importância alta), que cobre a tela bloqueada e serve de reserva. Só a notificação não basta: com outro app na frente e a tela ligada, ela vira apenas um aviso no topo.
- **Ligação feita (`STATE_DIALING` / `STATE_CONNECTING`):** abre a tela direto em "chamando". O app está na frente, porque a ligação nasceu do "Sim, ligar".
- **`STATE_ACTIVE`:** guarda o início e a tela vira "em ligação".
- **`STATE_DISCONNECTED`:** fecha a tela, cancela as notificações e volta para onde o idoso estava.
- **Segunda ligação chegando** com outra em andamento ("em ligação" ou "chamando"): a tela passa a mostrar a nova em "tocando".
  - "Atender" põe a primeira em espera (`hold`) e atende a nova. Se a primeira ainda estava em "chamando", ela é encerrada.
  - "Recusar" recusa a nova e volta para a primeira.
  - Quando a segunda termina, o app tira a primeira da espera sozinho (`unhold`).
  - Enquanto uma está em espera, a 3a mostra uma linha "Ana está esperando" embaixo do tempo.
  - Se a operadora não aceitar espera e encerrar a primeira, a tela simplesmente segue com a nova.
  - Não tem botão de espera. *(Decisão do Claude.)*
- **Notificação contínua** enquanto houver ligação, exigida pelo Android para o serviço. Tocar nela volta para a `ChamadaActivity`.
- **Toque:** o Android (Telecom) continua tocando o toque e vibrando. O app não toca som.

### Tela de ligação (`ChamadaActivity`)

Uma activity nativa, com views simples. Ela lê `EstadoLigacao` e se atualiza quando ele muda. Os quatro estados seguem os mockups:

| Estado | Mockup | Conteúdo | Botões |
| --- | --- | --- | --- |
| tocando | 1d | "Estão ligando para você"; contato (inicial, nome, relação) ou número + "Não está nos seus contatos" | Atender (verde 112) · Recusar (contorno `sos` 88) · "Toque uma vez. Não precisa arrastar." |
| golpe | 3b | fundo `sosSurface`, ícone de alerta, "Cuidado!", descrição do tipo, número | Não atender (`sos` 112) · Atender mesmo assim (contorno 88) |
| chamando | 3a | "Chamando…", contato ou número | Viva-voz · Desligar |
| em ligação | 3a | "Em ligação com", contato ou número, tempo `mm:ss` | Viva-voz · Desligar |

- **Visual.** Cores, tamanhos e fonte são copiados do tema `src/temaSenior.ts` para recursos Android (`colors.xml`, `dimens.xml`). A fonte Atkinson Hyperlegible vai em `res/font/`, a partir dos mesmos .ttf de `assets/fonts/`. Cada valor copiado leva um comentário com o nome do token. A tela é sempre clara e fixa, sem rolagem.
- **Descrições de golpe** iguais às de `src/textos.ts` (`DESCRICOES`), copiadas para Kotlin: "Finge ser do banco" vira "Esse número finge ser do banco", e assim por diante.
- **Viva-voz:** `setAudioRoute(ROUTE_SPEAKER)`, ou `ROUTE_EARPIECE` para desligar. O botão mostra o estado real (`onCallAudioStateChanged`). Com Bluetooth conectado, o Android já manda o som para o fone. O botão de viva-voz continua funcionando e, ao desligar, volta para o Bluetooth se ele estiver conectado.
- **Sensor de proximidade:** em "chamando" e "em ligação", com o viva-voz desligado, um `PROXIMITY_SCREEN_OFF_WAKE_LOCK` apaga a tela perto da orelha.
- **Voltar do Android:** durante "tocando" e "golpe" não faz nada. Em "chamando" e "em ligação" leva para a tela inicial com a ligação seguindo. A notificação contínua traz de volta.
- **Toque duplo:** cada botão age uma vez só por estado.

### Ligação perdida

- O app declara que trata o aviso de ligação perdida: um receiver para `android.telecom.action.SHOW_MISSED_CALLS_NOTIFICATION`, que o Android manda ao Telefone padrão. O construtor confere na documentação atual qual permissão proteger o receiver e se o Samsung respeita isso. Com o receiver, o Samsung não mostra o aviso dele.
- O aviso nosso diz "Você perdeu uma ligação de Ana", ou "de (11) 4002-8922" quando o número não é contato. Com várias, diz "Você perdeu 3 ligações", com a última pessoa embaixo.
- Tocar no aviso abre a confirmação React `/ligar?numero=…` da última ligação perdida, para ligar de volta. O aviso some ao abrir o app.
- Ligação recusada pelo idoso ou bloqueada como golpe não gera aviso.

### Fluxo das ligações feitas

O "Sim, ligar" da confirmação (`src/ligar.ts`) continua usando `ACTION_CALL`. A exceção é a emergência com o app como Telefone padrão (ver "Rede de segurança"). Sem a permissão `CALL_PHONE`, o Telefone padrão também usa `TelecomManager.placeCall`, porque o `ACTION_DIAL` cairia no nosso teclado. Com o app como Telefone padrão, o Android põe a ligação no `SaposInCallService`, e a tela 3a aparece. A tela React de confirmação (`app/ligar.tsx`) deixa de mostrar "Chamando a Ana…" quando o app é o Telefone padrão: ela volta para a lista, porque a 3a assume.

### Golpe: uma tela só

- Com o app como Telefone padrão, a `TriagemService` deixa de mostrar o alerta React (notificação + `alerta-ligacao`). Ela continua respondendo ao Android como hoje: "bloquear" recusa antes de tocar, e **"avisar" silencia o toque** (`setSilenceCall(true)`, comportamento atual mantido). O aviso visual passa a ser a 3b, mostrada pelo serviço de ligação, que também faz `TelecomManager.silenceRinger()` ao mostrar a 3b, como garantia.
- Com o papel de Telefone, o Android já consulta a triagem do próprio app em todas as ligações. O passo "triagem" da primeira execução passa a contar como feito se o app tiver o papel de triagem **ou** o de Telefone. *(Decisão do Claude.)*
- Sem o papel de Telefone, nada muda: segue o alerta React de hoje.

### Rede de segurança

- Toda abertura de tela e toda ação (`answer`, `reject`, `disconnect`, rota de áudio) fica em `try/catch`, com log `SaposLigacao`. Se a activity não abrir, a notificação de tela cheia da ligação recebida tem os botões **Atender** e **Recusar** como ações. Assim a ligação continua atendível pela própria notificação.
- **Emergência (decisão da Ingridy):** com o app como Telefone padrão, `ACTION_DIAL` passaria a abrir o nosso próprio teclado, o que daria um laço. Então, no "Sim, ligar" da confirmação, número de emergência é ligado **direto** com `TelecomManager.placeCall` (o Telefone padrão pode). A ligação aparece na 3a como qualquer outra, e a confirmação continua sendo a proteção contra toque sem querer. Sem o papel de Telefone, segue o comportamento atual (`ACTION_DIAL` para o discador do Samsung).
- O serviço nunca deixa exceção escapar de `onCallAdded`, `onCallRemoved` e dos callbacks. Se o processo cair, o Android tenta religar o serviço, e a ligação continua existindo. Cobrir isso no roteiro do aparelho.
- A reserva por notificação depende de notificações e tela cheia liberadas. Isso já é o passo "avisar" da primeira execução, que conta para "Protegida". O canal novo das ligações entra na mesma conferência de `podeAvisar`. *(Decisão do Claude.)*

### Primeira execução

Novo passo **"Ser o telefone do celular"** (`telefone`), logo depois de "Tela inicial" na `ORDEM` de `src/estadoPermissoes.ts`: título "Usar este app para as ligações" e botão "Ativar". **Conta para a faixa "Protegida"** (decisão da Ingridy): sem o papel, a faixa mostra "Ativar a proteção" e leva à primeira execução, como acontece com "Tela inicial". Depois de duas recusas no diálogo do Android, o passo abre a tela de apps padrão do sistema (`MANAGE_DEFAULT_APPS_SETTINGS`), no mesmo molde do papel de triagem.

## Testes

- **JVM (Kotlin):**
  - `TelaLigacaoTest`: função pura `estadoDaTela(callState, decisaoGolpe, contato)` → tocando, golpe, chamando, em ligação ou fechar, para todas as combinações, inclusive `Bloquear` → fechar e número `null`.
  - Formatação do tempo `mm:ss` (59 s, 60 s, 3600 s).
  - Texto de golpe por tipo, igual a `DESCRICOES`.
  - Decisão de segunda ligação.
  - Texto do aviso de ligação perdida (contato, número, várias).
- **JS:**
  - plugin (manifesto: serviço, meta-data, intent-filters de DIAL, activity);
  - `/discar?numero=` preenche o número;
  - passo novo da primeira execução;
  - `app/ligar.tsx` não mostra "Chamando…" quando é Telefone padrão.
- **Aparelho (Samsung A55), roteiro:**
  1. recebida com tela ligada, desligada, bloqueada e com outro app na frente;
  2. número de golpe (número de teste do painel de demo);
  3. contato da lista;
  4. ligação feita para contato e por teclado;
  4b. ligação perdida: aviso nosso, e tocar nele abre a confirmação;
  5. viva-voz;
  6. Bluetooth, se houver fone;
  7. proximidade;
  8. segunda ligação;
  9. quem liga desiste;
  10. recusar;
  11. emergência só até o discador abrir;
  12. reiniciar o aparelho e receber.

  Em todos: **nenhuma tela ou pop-up do Samsung**.

## O que fica para o construtor

- Views XML ou views criadas em código na `ChamadaActivity`.
- Como `EstadoLigacao` avisa a activity (listener, `LiveData`, `StateFlow`).
- IDs de notificação e nomes de canal.
- A ordem exata dos commits dentro de cada tarefa.

## Adendo (29/11, teste no aparelho): ligação perdida na tela inicial

No teste no Samsung, o aviso de ligação perdida foi parar só na barra de notificações, que o idoso dificilmente abre. Decisão da Ingridy (mockup `1b · Início`, Tweaks › aviso):

- A faixa "Protegida" **sai** da tela inicial. No lugar dela fica uma **faixa de aviso**, que só existe quando há algo a mostrar:
  1. **proteção pendente:** "Ativar a proteção" (como hoje). Tem prioridade;
  2. **ligação perdida de um contato da lista:** inicial do contato, "{nome} ligou", embaixo "Você perdeu uma ligação" (ou "Você perdeu {n} ligações", contando só as de contatos da lista), e o botão verde "Ligar de volta", que abre a confirmação `/ligar?numero=<número do contato>`;
  3. **nada:** a faixa não existe e os blocos ocupam o espaço.
- Só contatos da lista do app geram a faixa. Números fora da lista continuam só com o aviso na barra de notificações. Golpe não gera nada.
- Mostra o contato da perdida mais recente.
- A faixa some quando as perdidas são marcadas como vistas: ao abrir a confirmação, que já chama `cancelarAvisoPerdidas()`, ou quando o Android as marca como vistas.
- A tela inicial relê a faixa ao ganhar foco e quando o app volta ao primeiro plano.
