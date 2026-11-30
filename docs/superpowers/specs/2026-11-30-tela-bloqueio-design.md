# Launcher seguro: tela de bloqueio própria — design

*30/11/2026 · branch `launcher-tela-bloqueio`*

## Intenção

Quando a pessoa idosa aperta o botão e a tela acende, hoje aparece a tela travada da Samsung. Dali dá para puxar a
barra de cima (avisos e configurações rápidas), e o vigia não age com o celular travado. Esta task troca essa tela
por uma nossa, no visual do Launcher Sênior, que mostra o que importa e abre com um toque, sem senha.

É a "tela de bloqueio própria" que ficou fora de `2026-11-29-wifi-bloqueio-alarmes-bateria-design.md`.

**Sucesso:** no Samsung da equipe, com o app como tela inicial e o bloqueio ligado:
1. Ao apertar o botão, a tela acende na nossa tela de bloqueio, e não na da Samsung. A tela inicial não pisca antes.
2. Ela mostra horário, data, bateria, internet, lanterna (que acende dali), a ligação perdida de um contato e,
   quando houver mensagem nova no WhatsApp, "Há mensagens no WhatsApp".
3. "Abrir" leva à tela inicial com um toque.
4. A barra de cima não abre a partir dela.

## Referências

- Mockup: quadro `7a · Tela de bloqueio` no canvas
  https://claude.ai/artifact/BX6C9m4yFtcrqHQwjKAN7r#artboard-Bloqueio (ajustado pela Ingridy em 30/11: sem a frase
  de rodapé).
- Design system "Launcher Sênior": https://claude.ai/artifact/UndYzeqE7uz4hrPeXTWemS.
- Vigia: `docs/superpowers/specs/2026-11-29-wifi-bloqueio-alarmes-bateria-design.md`.

## Objetivos

- Tela `/bloqueio` igual ao quadro 7a.
- O vigia abre essa tela quando a tela do celular apaga, para ela já estar lá quando acender.
- Um passo novo no preparo para a trava do Android ficar em "Nenhum".
- O aviso "Há mensagens no WhatsApp", sem nome e sem texto.

## Fora do escopo

- Senha, PIN ou qualquer coisa que impeça abrir. O celular abre sem senha (decisão da Ingridy).
- Mostrar de quem é a mensagem do WhatsApp ou o texto dela.
- Avisos de outros apps.
- Voltar, depois de "Abrir", para o app que estava aberto antes de a tela apagar: "Abrir" vai sempre para o início.
- iPhone.

## Antiobjetivos (falha mesmo funcionando)

- **Perder uma ligação ou um alarme por causa da tela de bloqueio.** A tela de chamada recebida e a de alarme tocando
  ficam sempre por cima dela.
- **Ligação cortada ou tela de ligação escondida** quando a tela apaga pelo sensor de proximidade durante a ligação.
- **Idoso preso:** "Abrir" sempre funciona, mesmo sem internet e sem os dados de bateria, perdida ou WhatsApp.
- **A tela inicial piscando** antes da tela de bloqueio ao acender.
- **Texto de mensagem na tela travada** (pode trazer link de golpe).
- Arrastar, deslizar ou toque longo na tela de bloqueio.

## Decisões tomadas com a Ingridy

| Assunto | Decisão |
| --- | --- |
| O que mostra | Notificações (ligação perdida e WhatsApp), horário, bateria, internet e lanterna. |
| Como entra | Sem senha, com um toque. |
| WhatsApp | Só "Há mensagens no WhatsApp" quando houver mensagem. |
| Visual | Quadro 7a, no design system Launcher Sênior. |
| Como substituir a tela da Samsung | Abordagem A (abaixo). |

## Abordagens

| | Como | Troca |
| --- | --- | --- |
| **A. Trava do Android em "Nenhum" + a nossa tela aberta pelo vigia quando a tela apaga (escolhida)** | Sem a trava do sistema, o vigia abre `/bloqueio` no `SCREEN_OFF`. "Abrir" só sai dela. | Mais simples, e a barra de cima já é fechada pela regra atual do vigia. Se o app quebrar, não sobra tela de bloqueio nenhuma. |
| B. Trava em "Deslizar" + a nossa tela por cima (`showWhenLocked`) | Igual à chamada recebida. "Abrir" chama `requestDismissKeyguard`. | A tela da Samsung fica por baixo e pode aparecer. A barra puxada da trava é da Samsung, e o vigia teria que agir com o celular travado, o que é arriscado para ligação e alarme. |
| C. Enfeitar a tela da Samsung | — | Não esconde a barra de cima. Descartada. |

A Ingridy escolheu a **A** (30/11).

## Como funciona

### 1. Abrir a tela de bloqueio (vigia)

- O `VigiaService` registra, em `onServiceConnected`, um receptor de `Intent.ACTION_SCREEN_OFF` (o Android só
  entrega esse aviso a receptores registrados em código, e o vigia vive enquanto estiver ligado). O receptor sai em
  `onUnbind`/`onDestroy`.
- No `SCREEN_OFF`, o vigia abre `saposidosos://bloqueio` (igual ao `mostrarAviso`, com `FLAG_ACTIVITY_NEW_TASK`).
  O Android deixa: um app com serviço de acessibilidade ligado pode abrir telas em segundo plano.
- Só abre quando **todas** valem (função pura `deveMostrarTelaBloqueio`, em Kotlin, com teste):
  1. o bloqueio está ativo (`EstadoLauncher.ativo`);
  2. o app é a tela inicial padrão;
  3. não está tocando nem em ligação (`emLigacao()`, a mesma do vigia). Cobre o sensor de proximidade;
  4. nenhum alarme está tocando (o `AlarmeSomService` está rodando);
  5. o Android não tem trava com senha (`KeyguardManager.isDeviceSecure == false`). Com PIN, a trava do Android
     viria primeiro e a nossa tela ficaria atrás dela, sem sentido.
- `+native-intent.tsx` passa a aceitar `saposidosos://bloqueio`.

### 2. A tela `/bloqueio`

Igual ao quadro 7a. De cima para baixo:

- **Relógio** (72 px) e **data por extenso** (24 px), centralizados, atualizando a cada minuto.
- **Faixa** com bateria, internet e lanterna, reaproveitando o componente da faixa de `inicio.tsx`. Bateria e
  internet só mostram o estado (não abrem "Meu celular"). A lanterna acende e apaga (`useLanterna`).
- **Avisos:**
  - **Ligação perdida de um contato:** o mesmo cartão de `inicio.tsx` (`perdidaDeContato()`), com "Ligar de volta",
    que abre a confirmação "Ligar para Ana?". Número fora da lista não aparece, como na tela inicial.
  - **"Há mensagens no WhatsApp"**, cartão em `fn-mensagens` com "Toque para abrir". Ao tocar, troca a rota para
    `/inicio` e abre o WhatsApp como o bloco da tela inicial, para quem voltar do WhatsApp cair no início, e não
    de novo na tela de bloqueio. "Ligar de volta" faz o mesmo: a confirmação entra por cima de `/inicio`.
  - Sem nenhum dos dois: "Nenhum aviso novo".
- **"Abrir"**: botão preto de 112 px. Leva a `/inicio` (`router.replace`).
- O botão Voltar do Android não faz nada nesta tela (`BackHandler`).
- A tela relê perdida e WhatsApp sempre que fica visível (`AppState` / foco), porque ela é aberta antes de a tela
  acender.

### 3. "Há mensagens no WhatsApp"

- Um `NotificationListenerService` novo (`OuvinteNotificacoes`), registrado pelo plugin com
  `BIND_NOTIFICATION_LISTENER_SERVICE`.
- Ele só olha o **pacote** (`com.whatsapp`) das notificações ativas, ignorando as de resumo de grupo e as fixas.
  Não lê título nem texto e não guarda nada além de um sim/não.
- `temMensagemWhatsapp()` no módulo: `true` quando há ao menos uma notificação ativa do WhatsApp. Ela some quando a
  pessoa lê no WhatsApp, porque o próprio WhatsApp tira a notificação.
- Sem a permissão, a função devolve `false` e o cartão não aparece. A tela continua funcionando.

### 4. Preparo (primeira execução)

Dois passos novos, fora de `ORDEM` (como o vigia), **depois da assistente e antes de "Prender o celular no app"**.
Com o celular preso, o app não abre configurações do Android, então eles precisam vir antes:

1. **"Tirar a senha da tela"**: explica e abre `Settings.ACTION_SECURITY_SETTINGS` (no Samsung, "Tela de
   bloqueio"), onde alguém escolhe "Nenhum". O passo conta como feito quando `isDeviceSecure` é falso e o vigia
   não marcou "viu a trava" (abaixo). Não tem "Fazer isso depois".
2. **"Avisar das mensagens"**: abre `Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS`. Pode ser pulado ("Fazer isso
   depois", válido até o app fechar, como `pulouPrender`). Sem ele, o cartão do WhatsApp nunca aparece. No Android
   13+, se continuar desligado depois de voltar, mostra a mesma ajuda de "Permitir configurações restritas" do passo
   do vigia.

**Detectar "Deslizar":** `isDeviceSecure` não diferencia "Nenhum" de "Deslizar". O vigia também registra
`ACTION_SCREEN_ON` e, nesse momento, guarda em `EstadoLauncher` se a trava do Android estava na frente
(`isKeyguardLocked`). Se estava, o passo 1 volta a ficar pendente. Com o celular preso, ele só reaparece quando o
responsável destravar (como os outros lembretes). Até lá, a pessoa vê a trava da Samsung, desliza e cai na nossa
tela: fica pior, mas nunca preso.

### 5. Textos (voz do Launcher Sênior)

- Passo 1: "Tirar a senha da tela" / "Assim o celular abre com um toque. Na próxima tela, escolha **Nenhum**." /
  botão "Abrir a tela de bloqueio".
- Passo 2: "Avisar das mensagens" / "Para a tela de bloqueio dizer quando chegar mensagem no WhatsApp. Ligue o
  Sapos Idosos na próxima tela." / "Ligar o aviso" e "Fazer isso depois".

## Decisões do Claude (podem ser corrigidas)

- "Abrir" leva sempre ao início, e não ao app que estava aberto (era assim no mockup).
- Bateria e internet não abrem nada na tela de bloqueio: menos coisas para tocar sem querer no bolso.
- O passo do WhatsApp pode ser pulado; o da senha, não (sem ele a tela da Samsung continua aparecendo).
- Os dois passos vêm antes de "Prender o celular", porque depois de preso o app não abre configurações.
- Com PIN no Android, a nossa tela não abre (condição 5), para não ficar escondida atrás da trava.
- A abertura de `/bloqueio` acontece no `SCREEN_OFF`, não no `SCREEN_ON`, para não piscar a tela inicial.

## Testes

- Kotlin: `deveMostrarTelaBloqueio` com cada condição; o filtro do ouvinte (só `com.whatsapp`, ignora resumo de
  grupo e fixas).
- Plugin: o serviço `OuvinteNotificacoes` no manifesto.
- JS (`pnpm mobile test`):
  - `/bloqueio` mostra relógio, data, faixa e "Abrir", e "Abrir" vai para `/inicio`;
  - mostra a perdida quando `perdidaDeContato()` devolve uma, e "Ligar de volta" abre a confirmação;
  - mostra "Há mensagens no WhatsApp" quando `temMensagemWhatsapp()` é `true`, e "Nenhum aviso novo" sem avisos;
  - a lanterna alterna;
  - `+native-intent` aceita `saposidosos://bloqueio`;
  - os dois passos novos da primeira execução.
- No aparelho (roteiro de teste, APK release):
  - apagar e acender a tela: aparece a nossa, sem piscar;
  - puxar a barra de cima na nossa tela: fecha;
  - receber ligação com a tela apagada: a tela de chamada aparece por cima;
  - durante a ligação, aproximar do rosto e afastar: a ligação continua na frente;
  - alarme com a tela apagada: a tela do alarme aparece;
  - mensagem no WhatsApp com a tela apagada: aparece o cartão; ler no WhatsApp: some.

## O que fica para quem constrói

- Onde ficam o componente da faixa e o cartão da perdida compartilhados entre `inicio.tsx` e `bloqueio.tsx`.
- Como saber se o alarme está tocando (o serviço já tem estado próprio).
- O intervalo exato de atualização do relógio.
