# Leitura da tela do WhatsApp e bloqueio em caso de golpe: design

*29/11/2026 · issue #2 · branch `feat/motor-golpe-whatsapp` · em revisão com o João*

**Decisões de Claude, para o João conferir:**
- o contexto de 5 mensagens;
- só as mensagens com sinal vão para a IA;
- 1 notificação por conversa a cada 10 min;
- 1 chamada à IA a cada 10 s;
- o passo opcional na primeira execução;
- a frase de consentimento sem prometer mascarar nomes;
- 5 erros de código travam por 5 minutos;
- sem TOTP configurado, o app não bloqueia;
- o Messenger e os apps de SMS da Samsung e do Google também são bloqueados;
- o WhatsApp some do launcher durante o bloqueio.

## Por quê

O idoso não precisa mais copiar e colar a mensagem suspeita no app. Enquanto ele usa o WhatsApp, o app lê as mensagens recebidas da conversa aberta e avisa quando uma delas é golpe. O ponto cego que isso fecha é a conversa ao vivo, com o chat aberto: é ali que o golpista pressiona, e é quando o idoso está prestes a responder ou fazer o Pix.

Isso substitui a ideia de ler as notificações, que o João descartou. A lista de contatos e o número pré-definido para ligação ficam para outra issue.

## Objetivos

- Ler **só o WhatsApp** (`com.whatsapp`), e **só enquanto ele está na tela**. Fora dele, o serviço não recebe nada.
- Analisar só as mensagens **recebidas** da conversa aberta. As que o idoso escreve ficam de fora.
- **O dicionário é o portão:**
  - **sem nenhum sinal:** a mensagem não sai do aparelho e nada aparece;
  - **com um sinal ou mais:**
    - combinação forte: é golpe na hora, sem internet;
    - sem combinação forte: vai mascarada para a IA (`POST /verificacoes`).
- **Golpe** gera uma notificação. Ao tocar nela, abre a tela de instruções: título, motivos, o que fazer e o botão "Ligar para o Pedro" (`CONTATO_AJUDA`).
- **"Sem certeza" e "parece seguro"** não mostram nada. Isso é decisão do João: alerta demais ensina o idoso a ignorar.
- **Golpe com certeza bloqueia (decisão do João):** quando **as regras** dão golpe (`origem: 'regras'`, uma combinação forte), o app faz quatro coisas:
  - tira o idoso do WhatsApp na hora;
  - abre a tela de bloqueio;
  - **bloqueia o WhatsApp, o Facebook e o SMS** até o responsável liberar;
  - notifica.
- ~~Golpe dado só pela IA notifica, mas não bloqueia.~~ **Mudou (pedido do João, 29/11, noite):** golpe da IA também bloqueia, porque ela entende gírias e jeitos de falar fora do dicionário. A IA só é chamada quando a mensagem já passou pelo portão de sinais.
- **Liberação pelo responsável com código TOTP de 6 dígitos (decisão do João):**
  - o código muda a cada 30 s e é gerado no Google Authenticator do celular do responsável;
  - a chave é digitada uma vez, sem QR code;
  - o celular do idoso confere o código sem internet;
  - anotar não adianta, e o idoso não tem o código para passar ao golpista.
- **Durante o bloqueio**, a tela mostra os contatos de emergência: o responsável (`CONTATO_AJUDA`), Polícia 190, SAMU 192 e Bombeiros 193. A ligação comum nunca é bloqueada.
- Sai a tela de colar mensagem ou link (`app/golpe.tsx`) e o botão "Isso é golpe?" do launcher.

## Fora desta mudança

- Ler notificações (`NotificationListenerService`).
- O WhatsApp Business (`com.whatsapp.w4b`), SMS e outros apps.
- Avisar a família automaticamente.
- Lista de contatos configurável (o responsável continua sendo o `CONTATO_AJUDA`, e os números de emergência são fixos).
- Liberação à distância pelo celular do responsável. Isso depende do login e do vínculo da issue #5.
- Sobrepor alerta na tela (`TYPE_ACCESSIBILITY_OVERLAY`).
- iOS.
- Publicar no Google Play. É APK do hackathon, mas o texto de consentimento já é escrito pensando na revisão do Google.

**O número verificador pelo WAHA continua como está:** é outro canal e não lê nada do aparelho.

## Anti-objetivos (falhou mesmo funcionando)

- Mandar para o servidor uma mensagem sem nenhum sinal, nem como contexto, ou qualquer texto sem passar por `mascarar`. Nomes de pessoas não são mascarados: `mascarar` cobre CPF, telefone, cartão e e-mail, e a frase de consentimento promete só isso.
- Gravar ou registrar (log, `SharedPreferences`, banco) o texto das conversas ou o nome e número dos contatos. O que fica no aparelho é só o necessário para não repetir: um hash de cada mensagem já analisada.
- Notificar a mesma mensagem duas vezes, por exemplo quando o idoso rola a conversa.
- Ler o **conteúdo** de qualquer app que não seja o WhatsApp. Durante o bloqueio, o serviço precisa saber apenas **qual** app foi aberto (o pacote), e só isso.
- Bloquear por causa da IA.
- Deixar o idoso sem meio de pedir ajuda: o telefone e os contatos de emergência funcionam sempre.
- Ter uma liberação que o idoso consiga sozinho (código fixo, anotado, sem limite de tentativas).

## Restrições

- Expo SDK 58, React Native 0.88, `minSdkVersion` 29. O código nativo fica no módulo `apps/mobile/modules/protecao-android`, em Kotlin, junto do `TriagemService` e do `AlertaNotificacao`, e o manifesto é registrado pelo plugin `modules/protecao-android/plugin`.
- As regras são as de `@sapos/regras` (`mascarar`, `verificarDeterministico`, `extrairSinais`), com os 82 testes. Não são reescritas em Kotlin.
- Prazo: a entrega é em 30/11/2026 às 23:59, e vale o último commit no GitHub.
- Só dados sintéticos nos testes, nos exemplos e no vídeo (edital 6.9).
- A estrutura de tela do WhatsApp muda entre versões. A leitura fica isolada num arquivo, para ser trocada rápido.

## Abordagens consideradas

- **A. O serviço acorda o JavaScript (escolhida pelo João):**
  - o `AccessibilityService` em Kotlin extrai as mensagens recebidas e as entrega a uma tarefa em segundo plano do React Native (`HeadlessJsTaskService`);
  - essa tarefa roda `@sapos/regras`, o portão e o `verificador.ts`;
  - se for golpe, o módulo nativo mostra a notificação.
  - **A favor:** uma única versão das regras, já testada.
  - **Contra:** cerca de 1 s a mais na primeira mensagem, enquanto o JavaScript carrega.
- **B. Regras reescritas em Kotlin:** é mais rápido, mas cria duas versões das regras para manter iguais e é o que mais demora.
- **C. O Kotlin só mascara e filtra, e o servidor decide:**
  - perde o golpe detectado sem internet;
  - a máscara e o portão ficam duplicados em Kotlin;
  - mais mensagens saem do aparelho.

## Design

### 1. Serviço de acessibilidade (Kotlin): `LeitorWhatsappService`

- **Configuração** em `res/xml/leitor_whatsapp.xml`:
  - `android:packageNames="com.whatsapp"`;
  - `accessibilityEventTypes="typeWindowContentChanged|typeWindowStateChanged|typeViewScrolled"`;
  - `canRetrieveWindowContent="true"`;
  - `notificationTimeout` de cerca de 500 ms;
  - descrição em português simples (veja a seção 5).
- **O que o serviço faz:** a cada evento, com um intervalo mínimo de cerca de 700 ms entre leituras, lê a árvore da janela ativa e passa para o `ExtratorWhatsapp`. Confere de novo que `packageName == "com.whatsapp"`.
- **`ExtratorWhatsapp`:** uma função pura sobre uma árvore simplificada, para ter teste de unidade em JVM. Recebe a árvore e devolve `List<MensagemRecebida(texto: String)>` com as mensagens **recebidas** visíveis, em ordem.
  - **Recebida × enviada:** no WhatsApp atual, as bolhas enviadas trazem o indicador de status (os tiques, `com.whatsapp:id/status`), e as recebidas não. O texto fica em `com.whatsapp:id/message_text`. Esses IDs precisam ser **conferidos no Galaxy A57** com `uiautomator dump` antes de escrever o extrator. O teste usa uma árvore de exemplo tirada desse dump, sem texto real (os textos são trocados por sintéticos).
  - **Fora da conversa** (lista de conversas, status, chamadas): devolve vazio.
- **Mensagens repetidas:** um conjunto em memória com `sha256(texto)` das mensagens já entregues, limitado às 200 mais recentes. Ele vale enquanto o serviço vive. Para não renotificar depois que o serviço reinicia, os hashes das mensagens que **já deram notificação** ficam em `SharedPreferences`, limitados a 200.
- **Entrega ao JavaScript:** as mensagens novas vão para o `AnaliseTaskService` (`HeadlessJsTaskService`), com o nome de tarefa `AnalisarMensagens` e os dados `{ mensagens: string[] }`. Só vão as recebidas que ainda não foram vistas, cada uma limitada a `LIMITE_TEXTO` (4000).

### 2. Análise (JavaScript): `src/analisarMensagens.ts`

- Cada mensagem nova passa por `mascarar` e depois por `extrairSinais`.
- **Portão:** sem sinal, para ali. Nada vai para o servidor.
- **Contexto da conversa (decisão de Claude):** o golpista costuma dividir o pedido em várias mensagens, como "troquei de número" e depois "faz um Pix". O serviço manda as últimas 5 mensagens recebidas visíveis junto com as novas: `{ novas: string[], contexto: string[] }`, terminando na mais nova. Quando a mensagem nova tem sinal:
  1. as **regras locais** rodam sobre o contexto inteiro, mascarado e juntado por quebra de linha. Isso não sai do aparelho, e assim "troca de número + dinheiro" bate mesmo em duas mensagens;
  2. se as regras ficarem em dúvida, vão para a IA (`POST /verificacoes`, com 15 s de prazo, e falha vira "sem certeza") **só as mensagens do contexto que têm sinal**, mascaradas. Mensagem sem sinal nunca sai do aparelho, nem como contexto.
  - Isso pede que `src/verificador.ts` aceite um texto para as regras e outro para a IA, ou que `analisarMensagens` chame as regras e a API em separado. A escolha é do builder, com o mesmo prazo e o mesmo "nunca lança erro".
- **Só golpe notifica:** chama `mostrarAlertaMensagem(resultado)` do módulo nativo. Se uma leitura tiver várias mensagens novas com sinal, a análise é **uma só**, sobre o contexto, e gera no máximo uma notificação.
- **Uma notificação por conversa a cada 10 minutos (decisão de Claude):** depois de um alerta, a mesma conversa não notifica de novo por 10 min, mesmo que uma mensagem nova (por exemplo "é urgente") repita o golpe por causa do contexto. A conversa é identificada pelo `sha256` do título da tela (`com.whatsapp:id/conversation_contact_name`), que vem do serviço junto com as mensagens. Só o hash e a hora ficam em `SharedPreferences`, nunca o nome.
- **Limite de chamadas (decisão de Claude):** no máximo uma chamada à IA a cada 10 s no aparelho. Uma análise que chega nesse intervalo fica só com as regras locais. Isso respeita o limite de 10 por minuto da API quando o idoso rola uma conversa antiga com muitas mensagens com sinal. Mensagens antigas que aparecem na tela pela primeira vez são analisadas, uma vez cada; um golpe antigo que o idoso reabre também merece aviso.
- **A tarefa nunca lança erro.** Qualquer falha termina em silêncio.

### 3. Notificação e tela de instruções

- **Canal novo:** `alerta_mensagem` ("Alerta de mensagem"), com importância alta. **Sem tela cheia**, porque o João quer que o idoso toque na notificação.
- **Notificação e não sobreposição:** a escolha é do João. Com o WhatsApp aberto, ela aparece no alto da tela por alguns segundos e continua na barra de notificações até ser tocada.
- **Texto:**
  - título: "Pare. É golpe.";
  - linha: o primeiro motivo (por exemplo, "Número novo pedindo dinheiro");
  - toque abre o app e se fecha sozinha (`setAutoCancel(true)`).
- **Link:** `saposidosos://veredito?r=<JSON url-encoded de { veredito, tipo, frase, motivos, origem }>`. O resultado viaja no link porque, quando a notificação é tocada, o app pode estar num processo novo e a memória do `ultimoResultado.ts` estar vazia. O link não leva o texto da mensagem: os motivos e a frase são textos fixos das regras ou da IA.
- **`app/veredito.tsx`:** passa a ler o resultado de `useLocalSearchParams().r`, validado com `resultadoVerificacaoSchema`. Se faltar ou for inválido, volta para `/inicio`. O resto da tela continua: título, motivos, frase, "Já fiz o Pix" e "Ligar para o Pedro".

### 3b. Bloqueio (Kotlin, `Bloqueio.kt` + `LeitorWhatsappService`)

- **Estado:** `{ bloqueado: Boolean, desde: Long, motivo: String }`, em `SharedPreferences` do módulo. O bloqueio continua depois de reiniciar o app ou o celular. O motivo é um texto fixo das regras, nunca o texto da mensagem.
- **Pacotes bloqueados**, numa constante:
  - `com.whatsapp`;
  - `com.facebook.katana` e `com.facebook.orca` (Messenger);
  - o app de SMS padrão do aparelho (`Telephony.Sms.getDefaultSmsPackage`), mais `com.google.android.apps.messaging` e `com.samsung.android.messaging`.
- **Ao bloquear:** `analisarMensagens` chama `bloquear(resultado)` do módulo nativo, que faz três coisas:
  - grava o estado;
  - chama `performGlobalAction(GLOBAL_ACTION_HOME)`;
  - leva para a tela inicial, que mostra o quadro de bloqueio (seção 3c).
- **Enquanto bloqueado:** o serviço troca a configuração em tempo real (`serviceInfo.packageNames` + `setServiceInfo`) para escutar também os pacotes bloqueados. **Fora do bloqueio, escuta só o `com.whatsapp`.** Ao liberar, volta para só o WhatsApp. Com o bloqueio ativo, o serviço **não lê conteúdo** de nenhum app: só olha o pacote do evento. Quando um pacote bloqueado vem para a frente, o serviço manda para a tela inicial (seção 3c).
- **Launcher:** os atalhos do WhatsApp em `src/atalhos.ts` e `app/inicio.tsx` somem enquanto houver bloqueio. Um selo "Pausado: fale com o Pedro" leva à tela de bloqueio.
- **Sem segredo TOTP configurado, não há bloqueio:** sem como liberar, o app só notifica. Isso evita deixar o idoso preso.

### 3c. Quadro de bloqueio na tela inicial (`src/QuadroBloqueio.tsx`, em `app/inicio.tsx`)

*Mudança pedida pelo João depois do teste no aparelho:* a tela separada prendia o idoso e escondia a câmera, as fotos e o telefone. O bloqueio passou a ser um quadro dentro da própria tela inicial.

- **Topo da tela inicial:** um quadro vermelho com:
  - o título "WhatsApp, Facebook e SMS estão pausados.";
  - o motivo e a frase do que fazer;
  - "Ligar para o Pedro" (grande);
  - uma linha com 190, 192 e 193.
  - Todos os botões têm pelo menos 64 px e ligam com `tel:`.
- **Atalhos:** Ligar, Câmera e Fotos continuam funcionando, e só o WhatsApp some.
- **No pé da tela:** "Responsável: liberar" abre ali mesmo o campo de 6 dígitos.
  - código certo: o quadro some e o WhatsApp volta;
  - 5 erros travam por 5 minutos.
- **Abrir um app pausado:** o serviço manda para a tela inicial (`GLOBAL_ACTION_HOME`). Se o App família não for a tela inicial padrão, abre `saposidosos://inicio`.
- **A tela inicial relê o bloqueio** ao voltar o foco e quando o app volta ao primeiro plano.

### 3c-bis. Carência depois de liberar (pedido do João)

- **O que grava:** `bloquear` grava o hash da conversa que causou o bloqueio. `liberar` grava essa conversa e a hora.
- **Os 5 minutos seguintes (`CARENCIA_MS`):** um golpe (das regras ou da IA) **na mesma conversa** não bloqueia. Em outra conversa, bloqueia normalmente.
- **A notificação continua valendo**, com a regra dela de 1 por conversa a cada 10 min.

### 3d. TOTP (Kotlin, `Totp.kt`)

- **Padrão:** RFC 6238, com HMAC-SHA1, 6 dígitos e período de 30 s. Aceita ±2 períodos (1 minuto) de diferença de relógio.
- **Implementação:** `javax.crypto.Mac`, sem biblioteca. Teste com os vetores da RFC.
- **Segredo:** 20 bytes aleatórios (`SecureRandom`), guardados em `SharedPreferences` cifradas com uma chave do Android Keystore.
- **Funções:**
  - `gerarSegredoTotp(): String` devolve a chave em base32 (32 caracteres, sem padding), para digitar no Google Authenticator. Ela **só existe durante a configuração**;
  - `confirmarTotp(codigo): Boolean` fixa o segredo, mas só quando o primeiro código bate. Isso prova que o responsável cadastrou;
  - `liberar(codigo): Boolean` confere o código, conta as tentativas e desfaz o bloqueio;
  - `temTotp(): Boolean`.
- **O segredo nunca vai para o JavaScript depois da configuração**, nem para o log ou o servidor.
- **Um código já usado não vale de novo** no mesmo período.

### 3e. Configuração do responsável (primeira execução)

- **Passo novo:** `responsavel`, opcional como os outros, logo depois de `leitorWhatsapp`.
- **Aviso em destaque, antes de tudo (pedido do João):** "O responsável precisa ter o Google Authenticator instalado no celular dele. É com esse app que ele libera o WhatsApp, o Facebook e o SMS se aparecer um golpe. Ele é grátis, na Play Store e na App Store."
- **Passos numerados:**
  1. "No celular do responsável, abra o Google Authenticator, toque em + e depois em Inserir chave de configuração."
  2. "Digite a chave abaixo."
  3. "Digite aqui o código de 6 números que aparecer."
- **Sem QR code (decisão do João).** A tela mostra:
  - a chave em base32, com 32 caracteres em grupos de 4 (`JBSW Y3DP …`), em fonte grande e monoespaçada;
  - o nome da conta a usar ("App família");
  - o tipo "Baseada em tempo".
- **Confirmação:** o responsável digita o primeiro código de 6 dígitos no celular do idoso. Depois de confirmada, a chave **não aparece mais**.
- **Frase de consentimento do passo `leitorWhatsapp`:** acrescenta "Se aparecer um golpe, o app pausa o WhatsApp, o Facebook e o SMS até o responsável liberar."

### 4. O que sai

- `app/golpe.tsx`, `__tests__/golpe.test.tsx` e o botão "Isso é golpe?" de `app/inicio.tsx`.
- `src/ultimoResultado.ts`, se nada mais usar.
- O `verificador.ts` fica, porque agora é a análise em segundo plano que o chama.

### 5. Primeira execução e consentimento

- **Passo novo**, `leitorWhatsapp`, em `src/estadoPermissoes.ts`. A ordem passa a ser `telaInicial, triagem, avisar, leitorWhatsapp, encerrar`, porque quem lê precisa poder avisar. O passo é **opcional**, como os outros: o botão "Fazer isso depois" já existe, e o pedido volta só na primeira visita ao `/inicio` em cada execução do app, como hoje.
  - **frase:** "Para avisar quando uma mensagem do WhatsApp for golpe, o app precisa ver a tela do WhatsApp. Ele só olha o WhatsApp. As mensagens não saem do celular, a não ser as suspeitas, e mesmo essas vão sem CPF, telefone, cartão ou e-mail.";
  - **botão:** "Ativar proteção do WhatsApp".
- **A ação:** abre `Settings.ACTION_ACCESSIBILITY_SETTINGS`. Lá, o idoso, ou quem estiver ajudando, liga o "App família".
- **O estado:** o módulo nativo ganha `leitorAtivo(): boolean`, que confere se o serviço está em `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES`.
- **Plugin:** registra o serviço com `android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"`, `exported=false`, o `intent-filter` `android.accessibilityservice.AccessibilityService` e o `meta-data` com o XML. Também registra o `AnaliseTaskService`.

### 6. API do módulo nativo (novas funções)

- `leitorAtivo(): boolean`
- `abrirConfiguracaoAcessibilidade(): void`
- `mostrarAlertaMensagem(resultado: ResultadoVerificacao): void`
- `bloquear(resultado: ResultadoVerificacao): void`, `estaBloqueado(): { bloqueado: boolean; motivo: string; frase: string } `
- `liberar(codigo: string): 'liberado' | 'codigo_errado' | 'travado'`
- `temTotp(): boolean`, `gerarSegredoTotp(): string`, `confirmarTotp(codigo: string): boolean`

## Testes

- **Kotlin (JVM), `ExtratorWhatsappTest`:**
  - separa recebidas de enviadas na árvore de exemplo;
  - fora da conversa, devolve vazio;
  - ignora bolhas sem texto, como foto ou áudio.
- **Kotlin, mensagens repetidas:** a mesma mensagem não é entregue duas vezes, e o limite de 200 é respeitado.
- **JavaScript, `analisarMensagens`:**
  - sem sinal, não chama `fetch` nem notifica;
  - golpe pelas regras notifica sem chamar `fetch`;
  - golpe dividido em duas mensagens notifica;
  - quando as regras ficam em dúvida, o corpo enviado ao `fetch` só tem as mensagens do contexto com sinal;
  - a mesma conversa não notifica de novo antes de 10 min;
  - a segunda chamada à IA em menos de 10 s não sai;
  - "sem certeza" da IA não notifica;
  - falha de rede não lança erro;
  - o texto enviado ao `fetch` vem mascarado.
- **JavaScript, tela de veredito:** o parâmetro `r` válido mostra o veredito, e o parâmetro inválido volta para `/inicio`.
- **JavaScript, primeira execução:** mostra o passo novo quando `leitorAtivo()` é `false`.
- **Plugin:** o manifesto tem o serviço, a permissão de bind, o `meta-data` e o serviço da tarefa em segundo plano.
- **No aparelho (Galaxy A57):** a partir de um segundo número, mandar o caso-base em duas mensagens com a conversa aberta. Esperado: a notificação "Pare. É golpe."; o toque abre as instruções; rolar a conversa não gera outra notificação.

- **Kotlin, `TotpTest`:**
  - os vetores da RFC 6238 em SHA1 com 6 dígitos;
  - aceita ±2 períodos e recusa ±3;
  - um código já usado não vale de novo;
  - 5 erros travam por 5 minutos.
- **Kotlin, `BloqueioTest`:**
  - um pacote bloqueado manda para a tela de bloqueio, o telefone não;
  - o estado continua depois de "reiniciar";
  - sem TOTP, `bloquear` não bloqueia.
- **JavaScript:**
  - golpe das regras ou da IA chama `bloquear` e `mostrarAlertaMensagem`;
  - golpe da IA só chama `mostrarAlertaMensagem`;
  - a tela de bloqueio tem os 4 contatos com `tel:`;
  - o código certo volta para `/inicio`;
  - "travado" mostra a espera;
  - o launcher esconde o WhatsApp quando bloqueado.
- **No aparelho:**
  1. Caso-base com a conversa aberta. Esperado: o WhatsApp fecha, aparece a tela de bloqueio, e abrir o WhatsApp ou o SMS volta para ela.
  2. O código do Google Authenticator libera.

## O que fica com o builder

- Os IDs exatos da tela do WhatsApp, a partir do dump no aparelho.
- O intervalo entre leituras e o `notificationTimeout`.
- Como o `HeadlessJsTaskService` é registrado com o Expo (`AppRegistry.registerHeadlessTask` no ponto de entrada do app).
- Se o `ExtratorWhatsapp` recebe `AccessibilityNodeInfo` por um adaptador ou uma árvore própria. Precisa ter teste em JVM.

## Riscos

- **A tela do WhatsApp muda:** o extrator quebra. Por isso ele fica isolado e testado com um dump.
- **Acessibilidade em aparelhos Samsung:** a One UI pode desligar o serviço para economizar bateria. O README avisa para tirar o app da otimização de bateria.
- **Contornar o bloqueio:** o idoso, ou o golpista orientando por ligação, pode desligar a acessibilidade nas Configurações. Isso fica fora do escopo desta versão; o README registra a limitação. Usar `setPackagesSuspended` exigiria que o app fosse dono do dispositivo, o que não é viável num celular de verdade.
- **O relógio do aparelho errado:** o TOTP aceita 1 minuto de diferença. Fora disso, o responsável precisa acertar a hora.
- **Consentimento:** o app lê as conversas privadas do idoso e de terceiros. O portão, a máscara e o fato de nada ser gravado são a defesa. O vídeo deve mostrar a tela de consentimento.
