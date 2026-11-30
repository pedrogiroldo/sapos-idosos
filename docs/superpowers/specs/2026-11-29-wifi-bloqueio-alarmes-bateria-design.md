# Launcher seguro: Wi-Fi no app, bloqueio de telas, alarmes próprios e bateria — design

*29/11/2026 · branch `feat/launcher-tela-inicial-contatos` · complementa `2026-11-29-launcher-tela-inicial-contatos-design.md`*

## Intenção

O launcher já é a tela inicial do idoso, mas ele ainda consegue sair dela por vários caminhos: a barra de cima (configurações rápidas), os apps recentes, ou abrindo outro app de dentro de um app liberado. A Ingridy quer evitar duas coisas:

- o idoso **se perder** em telas que não conhece e não saber voltar (a maior preocupação);
- o idoso **cair num golpe** mexendo em configurações.

Fechar a barra de cima tira dele o atalho para o Wi-Fi. Por isso, **conectar numa rede Wi-Fi nova precisa existir dentro do app**.

Pelo mesmo motivo (não sair do app), o bloco Alarmes deixa de abrir o relógio do celular e passa a ter **telas de alarme próprias**. Elas seguem a estrutura do relógio da Samsung, simplificada para o idoso.

Por fim, o ícone de bateria passa a **encher conforme a porcentagem**. Hoje só existem dois desenhos, cheio e fraco.

**Sucesso:** no Samsung da equipe, com o app como tela inicial e o bloqueio ligado:
1. O idoso não chega a nenhuma tela fora do app e dos apps liberados. Se tentar, volta para a tela inicial com um aviso que ele entende.
2. Sem internet, o idoso conecta numa rede nova pelo app, sem passar pelas configurações do Android.
3. O idoso cria, desliga e apaga um alarme pelo app. O alarme toca na hora certa com o app fechado e depois de reiniciar o celular.
4. Pelo painel escondido, "Voltar ao celular normal" desliga o bloqueio e o vigia e abre a escolha da tela inicial do Android, que volta para a do fabricante com um toque.
5. O ícone de bateria mostra o nível certo (por exemplo, 64% ≈ dois terços cheio).

## Referências

- **Mockups (canvas):** https://claude.ai/artifact/SzoDFtroWuaC2CzzXg5yVQ. Cada grupo tem uma nota com o comportamento, e alguns quadros têm estados extras em Tweaks.
  - `3a · Parte fechada`, `3b · Código do responsável` (construída, mas ainda sem conferir; ver Bloqueio), `3c · Celular liberado`
  - `4a · Escolha a internet`, `4b · Senha da internet`, `4c · Falta um toque`, `4d · Conectando / pronto / senha errada`
  - `5a · Ícone da bateria`
  - `6a · Alarmes`, `6b · Novo alarme: que horas?`, `6c · Novo alarme: quando?`, `6d · Um alarme`, `6e · Apagar?`, `6f · Alarme tocando`
- **Design system "Launcher Sênior":** https://claude.ai/artifact/UndYzeqE7uz4hrPeXTWemS
- **Design anterior:** `docs/superpowers/specs/2026-11-29-launcher-tela-inicial-contatos-design.md`. Este documento **substitui** duas decisões dele:
  - "Alarmes próprios" deixa de estar fora do escopo, e o bloco Alarmes passa a abrir `/alarmes`;
  - "Tocar em internet abre Meu celular" muda quando não há internet (ver Wi-Fi).

## Objetivos

1. **Bloqueio de telas** por um serviço de acessibilidade (o "vigia"), com lista fixa de apps liberados e, por enquanto, saída por um botão no painel escondido.
2. **Wi-Fi no app:** listar as redes por perto, digitar a senha e conectar.
3. **Alarmes próprios:** lista, criar, ligar/desligar, mudar, apagar, tocar e adiar, com até 4 alarmes.
4. **Ícone de bateria proporcional**, na faixa da tela inicial e em "Meu celular".
5. Testes (`pnpm mobile test`) e roteiro de teste no aparelho atualizado.

## Fora do escopo

- **Ser "dono do aparelho"** (device owner / modo quiosque com `setLockTaskPackages`). A Ingridy não quer exigir resetar o celular nem tirar a conta Google.
- **Tela de bloqueio própria** (um "launcher" da tela de bloqueio, que também resolveria a barra de cima puxada a partir dela). Vai ser outra task, e como fazer ainda vai ser decidido (decisão da Ingridy).
- **Escolher os apps liberados.** A lista é fixa por enquanto. Quem vai escolher é o responsável, na versão dele.
- **Código do responsável** e a ligação com o app do responsável, que outro dev vai fazer. Aqui ficam a tela 3b e as funções `conferirCodigo` e `restaurarCelular` (ver Bloqueio).
- **Alarme de remédio**, nome no alarme, som escolhido pelo idoso, alarmes em sequência.
- **Redes Wi-Fi corporativas** (EAP/802.1X), redes ocultas, esquecer uma rede salva.
- iPhone.

## Antiobjetivos (falha mesmo funcionando)

- **O idoso perder uma ligação ou um alarme por causa do vigia.** A tela de chamada do fabricante e a nossa tela de alarme estão sempre liberadas.
- **O idoso preso sem saída.** O vigia nunca pode levar a uma tela vazia, nem entrar em ciclo, por exemplo se o próprio app quebrar ao abrir. Toda tela nossa tem "Voltar" ou leva ao início.
- **Bloquear o próprio preparo do celular.** Enquanto o vigia não foi ligado, as telas de permissão e configuração que a primeira execução abre funcionam normalmente.
- **Toque longo, arrastar ou rolar** nas telas novas, incluindo a hora do alarme: nada de roda de rolar.
- **Alarme que parece salvo e não toca.** Se o Android negar o agendamento, a tela diz isso.
- **Dados reais** nos exemplos (regra do edital).

## Decisões tomadas com a Ingridy

| Assunto | Decisão |
| --- | --- |
| Por que bloquear | Principalmente para o idoso não se perder. Também para não cair em golpe mexendo em configurações. |
| Como bloquear | Vigia por acessibilidade (abordagem B abaixo). Nada de device owner nem reset. |
| O que bloquear | Qualquer app fora dos permitidos, a barra de cima (configurações rápidas e avisos) e os apps recentes. |
| Saída | O código fica fixo no app do responsável, feito por outro dev, e a ligação entre os apps vem depois. Por enquanto, um botão no painel escondido desliga o bloqueio. |
| Tela de bloqueio | Ter uma tela de bloqueio própria, mas numa task separada. |
| Wi-Fi | Conectar em rede não cadastrada dentro do app. Sem isso, fechar a barra de cima não funciona. |
| Bateria | O ícone enche conforme a porcentagem. |
| Alarmes | Telas próprias no Launcher Sênior, na estrutura do relógio da Samsung, mais fáceis para o idoso. |
| Cor dos alarmes | Mostarda (`#6B5300`) rejeitado. Fica o laranja queimado `#A34A00` (5,9:1 com o branco). |
| Tema dos alarmes | Todas as telas claras, inclusive "Alarme tocando". |
| Mockups | Aprovados no canvas acima, com os ajustes dos comentários (cor, seta do "Salvar", modo claro). |

## Abordagens consideradas para o bloqueio

| | Como | Troca |
| --- | --- | --- |
| A | O app vira dono do aparelho (`DevicePolicyManager`) e usa o modo quiosque do Android | É o bloqueio mais forte e ainda conecta no Wi-Fi sem perguntar. Mas exige resetar o celular e tirar a conta Google. **Rejeitada pela Ingridy.** |
| **B (escolhida)** | Serviço de acessibilidade que percebe a tela da frente e volta ao início quando ela não é liberada | Não precisa resetar. A tela proibida aparece por um instante, e quem conhece o Android consegue desligar o vigia. Para o motivo principal (se perder), basta. |
| C | Fixar a tela (`startLockTask` sem ser dono) | Não deixa abrir WhatsApp nem câmera, e sai segurando dois botões. Descartada. |

**Por que B:** resolve o problema de se perder sem preparo especial do celular. A fraqueza contra alguém que sabe desligar o vigia é aceita, porque o golpe não é a preocupação principal.

## Abordagens consideradas para o Wi-Fi

| | Como | Troca |
| --- | --- | --- |
| **1 (escolhida)** | Tela nossa com a lista e a senha. Depois `Settings.ACTION_WIFI_ADD_NETWORKS` (Android 11+), que abre a janela do sistema "Salvar esta rede?" | Um toque a mais na janela do Android. O vigia libera só essa janela. |
| 2 | `WifiNetworkSuggestion` | O Android avisa pela barra de cima, que estará fechada. Também não garante que conecte. Fica só como plano B para Android 10. |
| 3 | `Settings.Panel.ACTION_WIFI` (painel do sistema) | Mostra jargão e tem atalho para as configurações completas, ou seja, uma saída. Descartada. |

## Como funciona

### 1. Bloqueio de telas (o vigia)

**O serviço.** Um `AccessibilityService` em Kotlin (`VigiaService`), registrado pelo plugin com `BIND_ACCESSIBILITY_SERVICE` e um XML de configuração (`typeWindowStateChanged`, `canRetrieveWindowContent=false`, `notificationTimeout` baixo). Ele ouve a troca de janela (`TYPE_WINDOW_STATE_CHANGED`) e olha o pacote da janela da frente.

**Liberados.** O que fica liberado:
- o nosso app;
- `com.whatsapp`;
- o app que responde a cada intent dos blocos (câmera de foto, câmera de vídeo, galeria), resolvido em tempo de execução com `PackageManager.resolveActivity`, como o atalho já faz;
- o discador e a tela de chamada do fabricante (`TelecomManager.getDefaultDialerPackage()` e, no Samsung, `com.samsung.android.incallui`);
- o teclado ativo (`Settings.Secure.DEFAULT_INPUT_METHOD`);
- o diálogo de permissão do Android (`com.google.android.permissioncontroller` / `com.android.permissioncontroller`), para o `CALL_PHONE` pedido na hora;
- a janela "Salvar esta rede?" do `ACTION_WIFI_ADD_NETWORKS`. Essa é liberada só enquanto o fluxo de Wi-Fi está esperando a resposta, e não o pacote de configurações inteiro.

A lista fica num lugar só, em Kotlin, com teste. Pacotes que o aparelho não tem são ignorados.

**O que acontece numa tela não liberada:**
- **Outro app ou Configurações:** `performGlobalAction(GLOBAL_ACTION_HOME)`, que leva à nossa tela inicial, e por cima a tela **3a "Essa parte do celular está fechada"**. Ela fecha sozinha em 10 s ou no botão "Ir para o início".
- **Barra de cima / configurações rápidas** (janela do `com.android.systemui`): fecha na hora com `GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE` (Android 12+) ou `GLOBAL_ACTION_BACK` (Android 10–11). Sem aviso, porque não houve troca de tela.
- **Apps recentes** (no Samsung pertencem ao One UI Home, `com.sec.android.app.launcher`, mesmo quando outro app é a tela inicial): `GLOBAL_ACTION_HOME`, sem aviso.
- **Aviso 3a:** aparece no máximo uma vez a cada 10 s, para não piscar se o idoso insistir.

**Proteção contra ciclo.** Se a tela não liberada vier logo depois de o nosso próprio app fechar sozinho (por exemplo, ele quebrou), o vigia leva ao início uma vez. Se o app não subir em poucos segundos, o vigia para de agir até o app voltar. *(Decisão do Claude: atende ao antiobjetivo "preso sem saída".)*

**Quando o vigia age.** Só quando estas três coisas valem:
1. o serviço está ligado nas configurações de acessibilidade;
2. o bloqueio está ativo no estado do app (arquivo no armazenamento interno, lido pelo Kotlin);
3. o app é a tela inicial padrão.

**Ligar o bloqueio.** É um passo novo no fim da primeira execução, "Prender o celular no app". Ele:
- explica, abre a tela de acessibilidade do Android e espera o serviço ser ligado;
- ao voltar com o serviço ligado, ativa o bloqueio.

Esse passo **não entra em `ORDEM`** (`src/estadoPermissoes.ts`) e não mexe na faixa "Protegida", igual ao `CALL_PHONE` no design anterior.

**Configuração restrita (Android 13+).** Como o app é instalado por APK, o Android bloqueia ligar a acessibilidade até alguém tocar em "Permitir configurações restritas" no menu ⋮ da tela de informações do app. O passo da primeira execução detecta isso (o serviço continua desligado depois de voltar) e mostra a instrução com os três toques. Isso também entra no roteiro de preparo.

**Com o bloqueio ativo, o app não abre configurações do Android.** Os passos pendentes da primeira execução e o lembrete em "Meu celular" ficam escondidos enquanto o bloqueio estiver ativo. Eles voltam quando o bloqueio é desligado. *(Decisão do Claude: abrir uma tela de configuração seria uma saída para o idoso se perder.)*

**Voltar ao celular normal.** É o que o código do responsável vai fazer quando existir: devolver o celular às configurações normais e tirar o launcher. Fica numa função só, `restaurarCelular()` no módulo Kotlin, que:
1. marca o bloqueio como inativo no estado do app;
2. desliga o vigia com `AccessibilityService.disableSelf()`, para ele sair da lista de acessibilidade ligada;
3. abre `Settings.ACTION_HOME_SETTINGS` (já existe `abrirEscolhaTelaInicial`), onde se escolhe a tela inicial do fabricante.

Sem ser dono do aparelho, o app não consegue trocar a tela inicial sozinho. Por isso o passo 3 abre a escolha do Android, e é só um toque nela.

**Por enquanto: botão no painel escondido.** O painel escondido (segurar o relógio por 1 s, como o demo) ganha o botão "Voltar ao celular normal". Ele chama `restaurarCelular()` com um toque, sem código, para quem apresenta e para a equipe testar.

Se depois disso alguém voltar para o app sem ter trocado a tela inicial, aparece a **3c "Celular liberado"**:
- "Escolher a tela inicial" abre de novo a escolha do Android;
- "Bloquear de novo" refaz o passo "Prender o celular no app".

**Tela do código do responsável (3b): construída, mas ainda sem conferir.** O código fica fixo no app do responsável, que outro dev vai fazer, e a ligação entre os dois apps ainda não está definida (decisão da Ingridy).
- Nesta task, a 3b é construída como no canvas: teclado 3×4, quatro caixas e "Liberar o celular".
- Ela abre pelo painel escondido, num segundo botão: "Digitar o código do responsável". O idoso não chega nela.
- A conferência passa por uma função só, `conferirCodigo(codigo)`, que hoje sempre devolve "ainda não dá". Nesse caso a tela mostra "Ainda não dá para conferir o código neste celular." e não libera nada. *(Decisão do Claude: não fingir que o código foi aceito nem dizer que está errado.)*
- Quando a ligação com o app do responsável existir, `conferirCodigo` passa a conferir de verdade. Com código certo, chama `restaurarCelular()`, e o código errado mostra "Código errado. Tente de novo."

**Dentro dos apps liberados.** Se o WhatsApp abrir um link no navegador, ou um app liberado abrir outro, o vigia trata como tela não liberada e mostra a 3a. Isso é esperado e entra no roteiro de teste.

### 2. Wi-Fi no app

**Entrada:**
- Na faixa da tela inicial, "Sem internet" passa a abrir `/wifi`. "Internet" (com internet) continua abrindo "Meu celular".
- Em "Meu celular", tocar no cartão de internet abre `/wifi`, com ou sem internet.

**4a "Escolha a internet" — `app/wifi.tsx`:**
- Lê as redes por perto com `WifiManager.startScan()` e `getScanResults()`, numa função nova do módulo Kotlin.
- Junta as redes de mesmo nome (SSID) e mostra cada uma com a força do sinal (3 níveis, como no mockup) e o cadeado de "Com senha" / "Sem senha".
- Esconde as redes sem nome. Ordena por sinal. Mostra no máximo 5 sem rolar; o resto fica de fora. *(Decisão do Claude.)*
- **Estados:**
  - procurando: "Procurando internet por perto…";
  - nenhuma rede: "Não achamos nenhuma internet";
  - sem permissão: pede a permissão (abaixo).
- "Procurar de novo" chama o scan de novo. O Android limita os scans (4 a cada 2 minutos em primeiro plano). Se o scan for recusado, mostra a última lista sem erro.
- Se o celular já estiver numa rede, ela aparece em cima com "Ligado nesta". *(Decisão do Claude.)*

**4b "Senha da internet":**
- O campo usa o teclado do próprio celular, com "Mostrar a senha" / "Esconder a senha".
- "Conectar" fica apagado até ter 8 caracteres, o mínimo do WPA.
- Rede sem senha pula esta tela.

**4c "Falta só um toque":** explica a janela do Android, com o desenho de exemplo e a seta no "Salvar". Aparece só na primeira vez (guardado no estado do app). "Entendi" dispara o próximo passo.

**Conectar:**
- **Android 11+:** `Intent(Settings.ACTION_WIFI_ADD_NETWORKS)` com `EXTRA_WIFI_NETWORK_LIST` contendo uma `WifiNetworkSuggestion` (SSID + WPA2/WPA3 ou aberta). O resultado vem em `EXTRA_WIFI_NETWORK_RESULT_LIST`. Durante esse pedido, o Kotlin marca a janela como liberada para o vigia.
- **Android 10:** `WifiManager.addNetworkSuggestions`, com a explicação de que o celular entra sozinho quando a rede estiver por perto. *(Plano B; a equipe não tem Android 10 para testar, fica "não testado".)*

**4d (resultado):**
- **Conectando:** espera a rede virar a atual pelo netinfo (`type === 'wifi'` e o SSID certo, se o Android informar), com tempo máximo de 20 s.
- **Pronto:** "O celular está na internet Casa da Ana", e "Voltar para o início".
- **Não deu certo** (tempo esgotado, ou o Android avisou falha de autenticação): "A senha pode estar errada", com "Digitar a senha de novo" e "Escolher outra internet".
- **Idoso tocou em "Cancelar"** na janela do Android: volta para a 4b, sem mensagem de erro.

**Permissões:**
- `ACCESS_FINE_LOCATION`, pedida na primeira vez que a 4a abre. Até o Android 12, sem ela o Android não entrega a lista de redes.
- `NEARBY_WIFI_DEVICES` com `usesPermissionFlags="neverForLocation"` no Android 13+.
- `ACCESS_WIFI_STATE` e `CHANGE_WIFI_STATE`, sem pedido na tela.
- **A confirmar no aparelho:** com a localização do celular desligada, os resultados podem vir vazios mesmo com a permissão. Se for assim, a 4a mostra "Peça para alguém da família ligar a localização deste celular", sem abrir configurações, porque o vigia bloquearia.

### 3. Ícone de bateria proporcional

- Componente novo `IconeBateria` (SVG, `react-native-svg`, que já vem com o `lucide-react-native`), desenhado como no mockup 5a: contorno, ponta e miolo com largura `19 × porcentagem / 100` (viewBox 30×16).
- Usado na faixa da tela inicial e no cartão de "Meu celular", no lugar de `Battery` / `BatteryLow`.
- **Até 15%:** a faixa continua invertida (fundo escuro), com "Carregar". O miolo fica branco.
- **Carregando** (proposta do Claude, aceita junto com os mockups): `getBatteryStateAsync` e `addBatteryStateListener` do `expo-battery`, que já é dependência. Mostra um raio no miolo e "Carregando". Carregando nunca mostra "Carregar", mesmo com 15% ou menos.
- Bateria desconhecida (`null`): ícone vazio e "Bateria", como hoje.

### 4. Alarmes próprios

**Bloco.** Alarmes passa a abrir `/alarmes` (`router.push`), sem intent. A cor `fnAlarmes` em `src/temaSenior.ts` muda de `#6B5300` para `#A34A00`, com o comentário de que ainda não é token do design system.

**Armazenamento.** Arquivo JSON no armazenamento interno, gravado e lido pelo módulo Kotlin, como os contatos (`ContatosLocais.kt`). O receptor que toca o alarme e o que reagenda depois de reiniciar rodam em Kotlin. Formato:

```json
{
  "versao": 1,
  "alarmes": [
    { "id": "a1", "hora": 7, "minuto": 0, "repetir": "todoDia", "dias": [], "ligado": true }
  ]
}
```

- `repetir`: `todoDia` | `semana` (segunda a sexta) | `umaVez` | `dias` (com `dias` de 0 = domingo a 6 = sábado, pelo menos um).
- Até 4 alarmes, para caber sem rolar. A gravação recusa mais que isso, e "Novo alarme" fica apagado, com "Já tem 4 alarmes. Apague um para criar outro."
- Um alarme `umaVez` desliga sozinho depois de tocar, mas continua na lista.

**Agendar:**
- `AlarmManager.setAlarmClock` para o próximo disparo de cada alarme ligado. É o tipo que o Android trata como despertador, mais confiável que os outros com o celular em economia de bateria.
- Permissão `USE_EXACT_ALARM` (Android 13+, própria de app de alarme, concedida na instalação) e `SCHEDULE_EXACT_ALARM` até o Android 12.
- Se `canScheduleExactAlarms()` for falso, a tela diz "Este celular não deixou criar o alarme" e não salva.
- `RECEIVE_BOOT_COMPLETED`: um receptor reagenda tudo depois de reiniciar. Mudança de hora ou de fuso também reagenda (`TIME_SET`, `TIMEZONE_CHANGED`).

**Tocar (6f):**
- O disparo abre uma notificação de tela cheia (`USE_FULL_SCREEN_INTENT`, já usada) que abre a tela 6f. A tela aparece também com a tela desligada.
- O som é o toque de alarme padrão do celular, em volume de alarme e em repetição, com vibração. Um serviço em primeiro plano (`FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_MEDIA_PLAYBACK`) segura o som.
- **"Desligar":** para o som e fecha a tela.
- **"Tocar de novo em 10 minutos":** para o som e agenda um disparo único daqui a 10 min.
- Sem resposta em 10 minutos, o som para sozinho e o alarme fica como tocado. *(Decisão do Claude.)*
- **Durante uma ligação:** o alarme não interrompe a chamada. Ele espera a ligação acabar e então toca. *(Decisão do Claude.)*
- **Activity nativa ou rota React** para a 6f: escolha do construtor. Vale o mesmo critério da chamada recebida no design anterior (a nativa abre mais rápido com o app fechado).

**Telas (React, Launcher Sênior):**
- **6a `app/alarmes.tsx`:**
  - no topo, "O próximo alarme toca amanhã às 7:00 da manhã" (calculado);
  - um cartão por alarme, com a hora grande, "da manhã" / "da tarde" / "da noite" / "da madrugada", a repetição e o selo "Vai tocar" ou "Desligado" (texto, não chave);
  - "Novo alarme" embaixo;
  - lista vazia: "Nenhum alarme ainda" e "Novo alarme";
  - depois de salvar, a faixa verde "Pronto! O alarme das 7:00 vai tocar amanhã." aparece por alguns segundos no lugar do "próximo alarme".
- **6b `app/alarme-hora.tsx`:**
  - "Mais cedo" / "Mais tarde" mudam a hora; "− 5 min" / "+ 5 min" mudam os minutos;
  - a hora dá a volta (23 → 0);
  - começa às 7:00 num alarme novo e na hora atual do alarme ao editar.
- **6c `app/alarme-quando.tsx`:**
  - "Todo dia", "Segunda a sexta", "Só uma vez", "Escolher os dias";
  - "Escolher os dias" abre 7 botões em duas linhas (Dom … Sáb, com o nome completo no `accessibilityLabel`);
  - "Salvar alarme" grava e volta para a 6a;
  - com "Escolher os dias" e nenhum dia marcado, "Salvar alarme" fica apagado.
- **6d `app/alarme.tsx`:** a hora, a repetição e o selo. Botões:
  - "Desligar este alarme", ou "Ligar este alarme" (verde, quando desligado);
  - "Mudar a hora ou os dias", que volta à 6b com os valores do alarme;
  - "Apagar este alarme".
- **6e:** "Apagar o alarme das 7:00?", com "Sim, apagar" (preto, porque o vermelho é reservado para emergência) e "Não, voltar".

**Hora:** sempre no formato de 12 horas com o período ("8:00 da noite"), na tela e no texto lido pelo leitor de tela. Períodos:
- 0–4: da madrugada;
- 5–11: da manhã;
- 12–17: da tarde;
- 18–23: da noite.

As regras (próximo disparo, período, texto da repetição) ficam em `src/alarmes.ts`, puras, com testes. O próximo disparo também é calculado em Kotlin para agendar; os dois lados precisam bater, com os mesmos casos de teste.

### Permissões novas

| Permissão | Para quê | Onde pedir |
| --- | --- | --- |
| `BIND_ACCESSIBILITY_SERVICE` (no serviço) | vigia | passo "Prender o celular no app" na primeira execução |
| `ACCESS_FINE_LOCATION` | lista de redes (até Android 12) | ao abrir a 4a pela primeira vez |
| `NEARBY_WIFI_DEVICES` (`neverForLocation`) | lista de redes (Android 13+) | ao abrir a 4a pela primeira vez |
| `ACCESS_WIFI_STATE`, `CHANGE_WIFI_STATE` | scan e sugestão de rede | sem pedido |
| `USE_EXACT_ALARM` / `SCHEDULE_EXACT_ALARM` | alarmes | sem pedido (concedida na instalação) |
| `RECEIVE_BOOT_COMPLETED` | reagendar alarmes | sem pedido |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` | som do alarme | sem pedido |

Todas entram em `PERMISSOES` do plugin (`modules/protecao-android/plugin/index.ts`), junto com o serviço de acessibilidade, os receptores e o serviço do alarme no manifesto, com testes no `plugin.test.ts`. Nenhuma entra em `ORDEM`. A Play Store restringe acessibilidade usada fora da finalidade de acessibilidade, mas a publicação está fora do escopo (APK direto).

## Testes

- **Unitários (`pnpm mobile test`):**
  - `src/alarmes.ts`:
    - próximo disparo para cada tipo de repetição, incluindo a virada do dia e da semana e o "só uma vez" que já passou hoje;
    - período, formato de 12 horas e texto da repetição;
  - armazenamento de alarmes com o módulo nativo simulado: limite de 4, desligar, apagar, editar;
  - `IconeBateria`: largura do miolo em 0, 15, 64 e 100; carregando; desconhecido;
  - telas 3a, 3b, 3c, 4a–4d, 6a–6e: render, estados dos mockups e navegação;
  - faixa da tela inicial: "Sem internet" abre `/wifi`;
  - painel escondido, com o módulo simulado:
    - "Voltar ao celular normal" chama `restaurarCelular()`;
    - "Digitar o código do responsável" abre a 3b, que mostra "Ainda não dá para conferir…" e não chama `restaurarCelular()`.
- **Plugin:** serviço de acessibilidade (com o XML), receptores, serviço do alarme, permissões e `usesPermissionFlags` no manifesto.
- **Kotlin:**
  - a decisão do vigia (pacote → liberar, voltar ao início ou fechar a barra) e o cálculo do próximo alarme ficam em funções puras;
  - testes JVM (`src/test`) se o módulo já aceitar. Senão, a cobertura fica no roteiro, e isso precisa ser anotado.
- **Aparelho real:** `docs/roteiro-teste-aparelho.md` ganha os passos abaixo, com o resultado no Samsung.
  - **Preparo:** "Permitir configurações restritas" e ligar o vigia.
  - **Bloqueio:**
    - cada saída: barra de cima, recentes, link do WhatsApp, Configurações por qualquer caminho;
    - cada app liberado abrindo;
    - receber uma ligação com o bloqueio ligado;
    - "Voltar ao celular normal" pelo painel escondido: o vigia sai da acessibilidade e a escolha da tela inicial abre; depois, a tela do fabricante volta a funcionar normalmente;
    - a tela 3b abre e mostra "Ainda não dá para conferir…".
  - **Wi-Fi:** rede com senha certa, senha errada, rede aberta, "Cancelar" na janela do Android, localização desligada.
  - **Alarmes:**
    - toca com o app aberto, fechado há horas, com a tela desligada e depois de reiniciar;
    - "Tocar de novo";
    - durante uma ligação.
  - **Bateria:** porcentagem e carregando.

## O que fica para o construtor

- Activity nativa ou rota React para a tela 6f.
- A divisão em componentes. O cabeçalho com "Voltar", o botão principal e o botão com contorno já existem no app e devem ser reaproveitados.
- Nomes das rotas, se houver motivo para fugir dos sugeridos.
- Como o vigia mostra a 3a por cima do início: rota do app aberta por intent, ou parâmetro na tela inicial.
- O som exato do alarme, se o padrão do celular não tocar em volume de alarme.
- A ordem de construção. O bloqueio depende do Wi-Fi no app (sem ele, o idoso fica sem como mudar de rede) e dos alarmes próprios (sem eles, o bloco Alarmes cairia no relógio bloqueado). Então o vigia deve ser ligado por último.
