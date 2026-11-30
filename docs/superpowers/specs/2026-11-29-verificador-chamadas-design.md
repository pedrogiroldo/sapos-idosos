# Verificador de chamadas: assistente de IA que atende desconhecidos + sincronização da base — design

*29/11/2026 · issue #4 · Hack Brasil 2026*

## Intenção

Quando um número desconhecido liga para o idoso, o celular não toca. Uma assistente de voz conversa com quem ligou ("quem fala e o que deseja?") e decide: se parece legítimo, o celular toca com um resumo grande na tela ("Ana, da clínica, quer confirmar sua consulta. Atender?"); se parece golpe, a ligação é encerrada, o idoso nem fica sabendo e a família é avisada.

**Por quê:** o golpe por telefone depende de o idoso atender e conversar. A triagem que já existe só protege de números que já estão na base; o golpista novo passa. A assistente cobre esse buraco. E é a peça que a banca vê funcionando ao vivo.

**Sucesso (a cena da demo):** um jurado liga do próprio celular para o "celular da dona Maria" (Galaxy A55, Android 14).
1. Diz "sou do banco, preciso que ela confirme um código" → a assistente encerra; o evento "golpe barrado" fica registrado na API para o aviso à família.
2. Liga de novo: "sou a Ana, da clínica, confirmando a consulta de amanhã" → o celular toca com o resumo; a dona Maria toca em "Atender" e os dois conversam.

Parte menor desta issue: o app baixa da API a base de números denunciados.

## Contexto

- Issue: https://github.com/pedrogiroldo/sapos-idosos/issues/4
- Design do app atual: `docs/superpowers/specs/2026-11-19-prototipo-modo-protegido-design.md` (stack: Expo + módulo Kotlin, API NestJS + Prisma + Better Auth + Mastra, `packages/regras`).
- Pesquisa anterior (preços, operadoras, fontes): artefato "IA atende antes do idoso" (https://claude.ai/artifact/2t67B6pZu39xd1RpV765mH) e as notas `ia-atende-ligacao/fonte.md` da discussão do time.
- Código que já existe: `apps/mobile/modules/protecao-android` (`TriagemService`, `decidir`, `BaseLocal` com `gravar(numeros, versao)`, alerta em tela cheia). `apps/api` e `packages/regras` **não existem ainda**.

## Objetivos

- Ligação de desconhecido é atendida pela assistente sem o celular tocar; legítimo chega com resumo; golpe é encerrado e registrado.
- Funciona sem configurar nada na operadora e sem número brasileiro nosso.
- Qualquer falha (sem internet, API fora, Twilio fora, operadora sem conferência) cai em "a ligação toca, com a tela de cuidado". Nunca em ligação perdida.
- A base de números denunciados vem da API e é lida pelo Kotlin sem acordar o JavaScript.

## Fora do escopo

- Painel e aviso push para a família (issue #5). Aqui só se **grava o evento** e se expõe a rota de leitura.
- Motor de verificação de mensagens e WhatsApp (issue #2). Aqui só se **consome** o motor por uma interface.
- Launcher (issue #3), a não ser o atalho "Ligar".
- iPhone. Servidor de voz próprio (LiveKit/FreeSWITCH): descrito como troca futura, não construído.
- Lista de contatos, histórico de ligações, correio de voz e discagem rápida no nosso discador: continuam no app de telefone do fabricante.
- Alimentar automaticamente a base de números a partir das decisões da assistente (só se registra o evento).
- Publicação na Play Store.

## Antiobjetivos (falha mesmo funcionando)

- Ligação de desconhecido se perder em silêncio porque algo nosso caiu.
- O idoso ficar sem conseguir ligar ou receber ligação (inclusive 190/192) por causa do nosso discador.
- O idoso ouvir a conversa da assistente com o golpista, ou o golpista ouvir o ambiente do idoso.
- A assistente fingir ser gente, ou dizer "é seguro". O máximo é "parece".
- Gravar áudio da ligação. Guardar a fala de terceiros sem máscara.
- Chave da Twilio ou do provedor de IA no APK ou no git.
- A decisão da triagem (`onScreenCall`) esperar a rede.
- Jargão na tela do idoso ("spam", "fraude", "phishing").

## Restrições

- Android 10+ (API 29). Aparelho de teste: Galaxy A55, Android 14.
- App comum não acessa o áudio da ligação (Android, "Sharing audio input", https://developer.android.com/media/platform/sharing-audio-input). O áudio tem que ser juntado pela rede.
- Só o discador padrão (`ROLE_DIALER`) atende e junta ligações (`InCallService`, `Call.answer`, `Call.conference`): https://developer.android.com/develop/connectivity/telecom/dialer-app
- "The preloaded dialer will ALWAYS be used when the user places an emergency call" (mesma página): ligação de emergência não passa pelo nosso discador.
- O `InCallService` que declara `IN_CALL_SERVICE_RINGING` "is responsible for playing the ringtone for incoming calls" e não deve tocar quando a triagem pediu silêncio (`EXTRA_SILENT_RINGING_REQUESTED`).
- A triagem responde em até 5 s e não é chamada para contatos salvos (https://developer.android.com/develop/connectivity/telecom/dialer-app/screen-calls).
- A operadora (Claro e TIM testadas no começo) precisa permitir conferência no chip. Funcionalidade fica limitada às operadoras/planos em que o teste de instalação passar (decisão do Pedro).
- Edital (REG 6.9): só dados sintéticos versionados. Números reais só em tempo de execução.
- Sem CNPJ (decisão do Pedro).

## Abordagens consideradas

### Como a ligação chega até a assistente

| | Como | Custo | Troca |
|---|---|---|---|
| **A. Conferência no celular do idoso (escolhida)** | O app, como discador padrão, atende em silêncio, a Twilio liga para o celular, o app junta as duas ligações na conferência da operadora. | Sem custo fixo além do número Twilio (US$ 1,15/mês). ~US$ 0,14/min só enquanto a assistente fala (Twilio para celular BR US$ 0,0663 + ConversationRelay US$ 0,07). Depois de aprovada, a conversa do idoso não custa nada (a perna da Twilio sai). | Exige virar o discador padrão (tela de chamada nossa). Depende de a operadora permitir conferência. Quem liga espera alguns segundos. |
| B. Desvio da operadora + número brasileiro (DIDWW) | O app recusa; o desvio "quando ocupado" manda para um número fixo brasileiro (DIDWW, sem cadastro, US$ 6/mês com 2 canais), entregue por SIP à Twilio. É o que o Truecaller Assistant faz. | US$ 6/mês total + ~US$ 0,08/min com a assistente + ~US$ 0,07/min do idoso conversando. | A família configura um código na operadora; código muda por operadora; TIM não tem no pré-pago; operadora cobra o desvio do idoso. Nos testes de 29/11 o desvio nunca completou de ponta a ponta (número americano recusado; teste com número BR gravou "todas as chamadas" por engano). |
| C. A assistente liga de volta | O app recusa e avisa a API; a Twilio liga para quem ligou. | ~US$ 0,14/min. | Quem ligou vê um +1 retornando e tende a não atender. Não funciona com número oculto nem central. |
| D. Tudo no aparelho (só conhecidos tocam, tela de cuidado, aviso antes do banco, escuta por acessibilidade) | Sem nuvem. | Zero. | Não há IA conversando. Não impressiona. Fica como ideia de complemento. |

O Pedro escolheu **A** depois de testar na mão que a operadora mescla duas ligações ("deu certo mesclar"). **B** fica documentada como reserva se o teste de código da Fase 0 falhar. Recusadas por ele: SMS para quem ligou ("ninguém usa SMS"), número com cadastro/CNPJ, provedores de R$ 35+/mês.

### Quem ouve, pensa e fala

| | Como | Custo/min | Troca |
|---|---|---|---|
| **Twilio ConversationRelay + Mastra na nossa API (escolhida)** | A Twilio transcreve e fala (pt-BR: voz ElevenLabs padrão, transcrição Deepgram `nova-3-general`); manda texto por WebSocket para a API; um agente Mastra responde. | US$ 0,07 + modelo (Haiku, frações de centavo) | Uma conta só (o time já tem Twilio). O raciocínio fica no nosso código e reaproveita o motor da issue #2. |
| Plataforma pronta (Vapi / Retell) | A plataforma faz tudo e chama a API no fim. | Vapi ~US$ 0,08–0,13; Retell US$ 0,07–0,31 | Conversa mais polida, mas outra conta, e o cérebro fica fora do nosso código. Reserva se a voz da Twilio em pt-BR for ruim. |
| Servidor próprio (LiveKit / FreeSWITCH + transcrição + voz) | Recebe SIP direto; nós ligamos as peças. | poucos centavos + servidor fixo | Mais barato em escala; muito mais código antes da primeira ligação. É a troca futura. |

O Pedro escolheu começar com a Twilio. ConversationRelay + Mastra é decisão de Claude dentro disso.

**Estado da conta Twilio:** conta de teste (trial), já com um número americano (dito pelo Pedro em 29/11). Consequências, a conferir no teste 0.2: (1) a Twilio só liga para números verificados, então o número do celular do idoso é verificado no painel (Verified Caller IDs); quem liga para o idoso vem pela rede comum e não é afetado. (2) Cada ligação da Twilio começa com um aviso em inglês que espera uma tecla: o app, como discador, manda o tom de um dígito (`Call.playDtmfTone`) logo depois de atender a perna da Twilio e só junta as ligações quando a API disser que a assistente conectou (`estado: 'conectada'`, vindo do `setup` do WebSocket). Esse passo fica atrás de uma chave (`contaDeTeste`) em `GET /chamadas/config`, desligada quando a conta for paga. (3) Se o ConversationRelay não estiver liberado em conta de teste (teste 0.6), é preciso pôr crédito.

Fontes de preço (lidas em 29/11/2026): https://www.twilio.com/en-us/voice/pricing/br · https://twilio.com/en-us/products/conversational-ai/pricing · https://twilio.com/voice/pricing · https://vapi.ai/pricing · https://www.retellai.com/pricing · busca de cobertura na DIDWW (conta do Pedro).

## Decisões do Pedro

- O plano é para execução imediata.
- Começar na conta de teste da Twilio que o time já tem (com número); pôr crédito só se a medição pedir.
- Design aprovado pelo Pedro em 29/11.
- **Uma pergunta só** (29/11, durante a execução): a assistente não conversa com quem liga. Faz uma pergunta ("quem fala e o que deseja?"), ouve uma resposta e decide, como a triagem de chamadas do iPhone. Onde este documento fala em "conversa", "até 4 falas" ou "90 s", vale: uma resposta, 30 s de espera.
- Sem CNPJ; nada de número com análise de documentos.
- Operadora: Claro ou TIM; a funcionalidade vale só onde funcionar, por enquanto.
- Twilio no começo; trocar por servidor próprio depois, se escalar.
- Caminho A (conferência no celular do idoso).
- SMS para quem ligou: não.
- O objetivo é impressionar ao vivo: a IA atendendo é o centro.

## Desenho

### Fase 0: os testes que decidem (antes de qualquer peça)

Quem roda: uma pessoa com o Galaxy A55, o chip da demo, um segundo celular e acesso ao painel da Twilio. Só o primeiro foi feito (pelo Pedro, na mão, em 29/11: "deu certo mesclar"; falta confirmar que foi no A55 com o chip da demo).

| # | Pergunta | Como testar | Passa se | Se falhar |
|---|---|---|---|---|
| 0.1 | O chip permite conferência? | Na mão: receber uma ligação, receber/fazer outra, tocar "Mesclar". Repetir por operadora e plano disponíveis (Claro/TIM, pré e pós) e anotar. | Os três se ouvem. | Assistente desligada naquele chip. |
| 0.2 | A Twilio alcança o celular? Que número aparece? Quanto custa? | Pelo painel ou `curl`, a Twilio liga para o A55 e fala uma frase em pt-BR. Anotar o número que aparece na tela e o preço no registro da ligação. | Toca, fala, o número exibido é sempre o mesmo. | Ligar as permissões geográficas do Brasil; sair da conta de teste. Se o número chegar oculto ou trocado: a perna da assistente passa a ser reconhecida pela janela de tempo (ver Estados). |
| 0.3 | A ligação da Twilio entra na conferência? | Com uma ligação comum ativa, disparar a da Twilio, atender e mesclar na mão. | Quem ligou ouve a frase da Twilio. | Caminho B ou C. |
| 0.4 | O app faz isso sozinho? | Código descartável (fora do repositório principal): app mínimo com o papel de discador que atende mudo, atende a segunda ligação, chama `conference` e registra tempos, capacidades e erros. | Mescla sem toque em 3 tentativas seguidas; quem ligou espera até 8 s; com o aparelho na mesa não se ouve a conversa. | Parar e voltar ao Pedro com o que foi medido. B e C ficam descritas, não planejadas em tarefas. |
| 0.5 | Com o app como discador, a triagem roda antes e só para não-contatos? | No mesmo código descartável: registrar a ordem `onScreenCall` × `onCallAdded` para contato e para desconhecido. | Triagem antes; contato não passa por ela. | O serviço de chamadas decide consultando os contatos (`READ_CONTACTS`). |
| 0.6 | A voz em pt-BR presta? | Servidor de eco de poucas linhas atrás de um túnel, ligado ao ConversationRelay; ligar e conversar. Exige aceitar o adendo de IA no painel da Twilio. | Entende e responde em até ~1,5 s, voz natural. | Trocar voz/provedor de fala; depois Vapi. |

### Ordem de prioridade

1. As duas cenas da demo de ponta a ponta (triagem → assistente → resumo/encerrar).
2. Queda segura: toda falha vira "toca com a tela de cuidado".
3. Ligações comuns pelo nosso discador (receber, fazer, desligar).
4. Sincronização da base.
5. Teste de instalação, eventos para a família, limpeza de 30 dias, teclado `/discar`, lista local de ligações atendidas.

Se faltar fôlego, corta-se de baixo para cima. Enquanto o teste de instalação não existir, a assistente é ligada à mão pelo painel de demo.

### O caminho de uma ligação

```
desconhecido liga
  └─ TriagemService (local, sem rede)
       ├─ na base de golpes ............ como hoje ("Cuidado!" ou bloqueia)
       ├─ assistente desligada/indisponível  toca normal + tela de cuidado
       └─ assistente ligada ............ silencia e marca "vai para a assistente"
            └─ ServicoChamadas (nosso InCallService) + MaquinaAssistente
                 1. POST /chamadas  (ligação ainda chamando para quem ligou)
                      falhou ou passou de 3 s → toca normal + tela de cuidado
                 2. API pede à Twilio para ligar para o celular do idoso
                 3. app atende a 1ª ligação com o microfone mudo
                 4. chega a ligação da Twilio → app atende → junta as duas
                      não chegou em 10 s, ou não juntou → toca + tela de cuidado
                 5. POST /chamadas/:id/mesclada → a assistente se apresenta
                 6. conversa (até 4 falas ou 90 s) → decisão
                      legítimo ...... assistente: "Um momento." celular toca com o resumo
                           Atender → microfone abre, perna da Twilio é desligada
                           Não atender → assistente avisa e tudo desliga
                      sem certeza ... igual a legítimo, com a tela de cuidado
                      golpe ......... assistente se despede, tudo desliga, evento gravado
                      quem ligou desligou → evento "desistiu"
```

Contato salvo não passa pela triagem: toca normal pela nossa tela de chamada.

### Estados (lógica pura em Kotlin, testada na JVM)

`MaquinaAssistente` recebe eventos e devolve comandos; não toca em Android nem em rede.

- Estados: `Ociosa`, `Pedindo`, `AguardandoAssistente`, `Conversando`, `TocandoResumo`, `ComIdoso`, `Encerrada`.
- Eventos: `ChegouDesconhecida(numero)`, `ApiAceitou(id)`, `ApiFalhou`, `ChegouLigacaoAssistente`, `Mesclou`, `NaoMesclou`, `Decisao(tipo, frase)`, `IdosoAtendeu`, `IdosoRecusou`, `QuemLigouDesligou`, `TempoEsgotou`.
- Comandos: `PedirAssistente`, `AtenderPrimeira(mudo)`, `AtenderAssistente`, `Juntar`, `AvisarMesclada`, `Tocar`, `MostrarResumo(frase, cuidado)`, `MostrarCuidado`, `AbrirMicrofone`, `DesligarAssistente`, `DesligarTudo`, `AvisarResultado(tipo)`.
- Regra de ouro: de qualquer estado antes de `ComIdoso`, `ApiFalhou`/`NaoMesclou`/`TempoEsgotou` levam a `Tocar` + `MostrarCuidado` (o idoso decide), nunca a desligar.
- Uma ligação vinda do número da assistente só é atendida sozinha em `AguardandoAssistente`. Fora disso, é um desconhecido qualquer (protege contra quem falsificar o nosso número). Se o teste 0.2 mostrar que o número chega oculto ou trocado, vale a janela: a primeira ligação que chegar em até 10 s depois de `ApiAceitou` é a da assistente.
- Número oculto ou de fora do Brasil também vai para a assistente (`numero` nulo ou sem normalizar); é caso comum de golpe. Na API, `numeroOrigem` é opcional.
- Uma segunda ligação de fora durante o fluxo é recusada (ocupado).

### `apps/mobile/modules/protecao-android` (Kotlin)

- **`Decisao.kt`:** novo caso `Decisao.Assistente(numero)`. `decidir(...)` ganha `assistenteAtiva: Boolean`: número fora da base + assistente ativa → `Assistente`; senão, como hoje. Assistente ativa = ligada na configuração **e** app é o discador padrão **e** o teste de instalação passou **e** há conexão de dados (lido do `ConnectivityManager`, sem chamada de rede).
- **`TriagemService`:** para `Assistente`, responde `setSilenceCall(true)` e registra em `FilaAssistente` (memória, com validade de 10 s) o número que vai para a assistente.
- **`ServicoChamadas : InCallService`** (novo): recebe todas as ligações. Para cada uma: se está na `FilaAssistente` (ou é a perna da Twilio esperada), entrega à `MaquinaAssistente`; senão, abre a tela de chamada normal e toca a campainha (a não ser que a triagem tenha pedido silêncio). Executa os comandos: `Call.answer`, `setMuted(true)`, `getConferenceableCalls()` + `Call.conference(outra)`, `Call.disconnect`.
- **`ClienteChamadas`:** HTTP em Kotlin puro (`HttpURLConnection`, sem acordar o JS) para `POST /chamadas`, `POST /chamadas/:id/mesclada`, `POST /chamadas/:id/resultado` e para consultar a decisão a cada 1 s em `GET /chamadas/:id`. URL e token ficam em `SharedPreferences`, gravados pelo JS.
- **Funções novas para o JS:** `temPapelDiscador()`, `pedirPapelDiscador()`, `definirConexao(url, token)`, `definirAssistente({ ativa, numeroAssistente })`, `estadoChamada()`, `atender()`, `recusar()`, `desligar()`, `alternarMudo()`, `alternarVivaVoz()`, `enviarTecla(digito)`, `ligar(numero)`, evento `aoMudarChamada`.
- **Config plugin:** registra `ServicoChamadas` (`BIND_INCALL_SERVICE`, metadados `IN_CALL_SERVICE_UI` e `IN_CALL_SERVICE_RINGING`), o filtro `ACTION_DIAL` com `tel:` na atividade principal e as permissões `CALL_PHONE`, `INTERNET`, `ACCESS_NETWORK_STATE`.

Enquanto a assistente conversa, o celular fica com a tela como estava (sem tela de chamada), microfone mudo e áudio no fone de ouvido do aparelho, no volume mínimo.

### `apps/mobile` (telas)

- **`/chamada`** (nova): tela de chamada mínima, nos tokens do modo protegido. Recebendo: nome ou número, "Atender" e "Não atender". Em andamento: "Desligar" (maior), "Viva-voz", "Mudo", "Teclado". Vale para toda ligação comum.
- **`/chamada-resumo`** (nova): a tela do momento principal.
  ```
  ┌──────────────────────────────┐
  │  A assistente atendeu        │
  │                              │
  │  Ana, da clínica, quer       │
  │  confirmar sua consulta.     │
  │                              │
  │  (11) 98888-0001             │
  │                              │
  │  [        Atender        ]   │
  │  [      Não atender      ]   │
  └──────────────────────────────┘
  ```
  Variante "sem certeza": fundo de alerta, título "Atenda com cuidado", frase "Não deu para saber quem é. Não passe senha nem código." e "Não atender" primeiro.
- **`/discar`** (nova): teclado numérico simples que responde ao `ACTION_DIAL`. O atalho "Ligar" da tela inicial continua abrindo o app de telefone do fabricante (contatos e histórico ficam lá); as ligações feitas por ele aparecem na nossa `/chamada`.
- **Primeira execução:** novo passo "Deixar a assistente atender desconhecidos": pede o papel de discador, o número do celular e como chamar a pessoa ("dona Maria"), e roda o **teste de instalação** (a API liga duas vezes para o aparelho e o app tenta juntar; passou → assistente ligada; não passou → "Neste chip a assistente não funciona. As outras proteções continuam.").
- **Painel de demo:** liga/desliga a assistente, mostra o estado da última chamada e o tempo de cada etapa.
- **Depois de um golpe barrado, o idoso não vê nada** (nem tela, nem notificação). O registro fica numa lista local "Ligações que a assistente atendeu" (`/ligacoes-atendidas`), aberta pelo painel de demo nesta rodada; quem recebe o aviso é a família (issue #5). É por essa lista e pelos eventos da API que se descobre um engano.

### `apps/api` (NestJS)

Módulo `chamadas`:

- `POST /chamadas` `{ numeroOrigem }` → cria `ChamadaAssistida` e chama a Twilio (`Calls.create`: `To` = telefone do idoso, `From` = nosso número, `Url` = `/voz/twiml?chamada=<id>`, `TimeLimit` 180, `StatusCallback`). Responde `{ id }` assim que a Twilio aceitar o pedido. Limite: 6 por hora por sessão.
- `POST /chamadas/:id/mesclada` → libera a apresentação da assistente.
- `GET /chamadas/:id` → `{ estado, decisao?, frase? }` (o app consulta a cada 1 s).
- `POST /chamadas/:id/resultado` `{ resultado: 'atendeu' | 'recusou' | 'falhou' }`.
- `GET /chamadas/eventos?desde=` → eventos para a família (consumido pela issue #5).
- `PUT /chamadas/config` `{ telefone, tratamento, ativa }`; `GET /chamadas/config` → inclui `numeroAssistente`.
- `POST /chamadas/teste` → dispara o teste de instalação.
- `POST /voz/twiml` (webhook da Twilio, assinatura validada) → `<Connect action="/voz/fim"><ConversationRelay url="wss://…/voz/ws" language="pt-BR" …><Parameter name="chamada" value="<id>"/></ConversationRelay></Connect>`, sem `welcomeGreeting` (a apresentação só sai depois de "mesclada").
- `WS /voz/ws` (gateway `ws`): recebe `setup`, `prompt`, `interrupt`, `error`; manda `text` (em pedaços, `last` no fim) e `end`.
- `POST /voz/fim` e `POST /voz/status` (webhooks) → fecham o registro; `/voz/fim` responde `<Hangup/>`.

Agente Mastra `atendente` (modelo `claude-haiku-5-5`, chave em variável de ambiente):
- Apresentação fixa: "Oi, aqui é a assistente virtual da {tratamento}. Eu sou um programa de computador e atendo as ligações dela. Quem fala e o que deseja?"
- Conduz no máximo 4 falas de quem ligou. Frases curtas. Nunca passa dado nenhum do idoso. Nunca diz que é gente.
- Saída estruturada (zod) a cada fala: `{ fala, decisao: 'continuar' | 'legitimo' | 'golpe' | 'sem_certeza', quem?, motivo?, frase? }`. `frase` é o que aparece na tela do idoso (até 90 caracteres, sem jargão).
- Antes de decidir, passa o que foi dito pelo `MotorVerificacao`. O veredito `golpe` do motor obriga: o agente não pode aprovar. Qualquer outro veredito é só um sinal: quem decide `legitimo` é o agente (por isso a cena "Ana, da clínica" funciona mesmo com o motor provisório, que nunca diz "parece seguro").
- Ao barrar, a assistente diz: "Não posso passar esta ligação. Se for importante, fale com a família dela." Assim, um legítimo barrado por engano tem saída.
- Tempo esgotado (90 s) ou erro do modelo → `sem_certeza`.

**Interface com a issue #2:** `MotorVerificacao { verificar(texto: string): Promise<{ veredito: 'golpe' | 'parece_seguro' | 'sem_certeza'; tipo?: TipoGolpe; motivos: string[] }> }`. Enquanto o motor do João não existir, o módulo usa `MotorVerificacaoProvisorio` (regras mínimas: pedido de código, senha, Pix, "sou do banco/INSS" → `golpe`; resto → `sem_certeza`). Trocar é mudar o provedor no módulo.

**Interface com a issue #5:** o evento `EventoChamada { id, usuarioId, tipo: 'golpe_barrado' | 'ligacao_aprovada' | 'sem_certeza' | 'desistiu' | 'falhou', numeroOrigem, frase, criadoEm }` e a rota `GET /chamadas/eventos`. O aviso push e o painel são do Luiz. `telefone`, `tratamento` e `ativa` ficam em `ConfigChamadas` (nossa) até existir o modelo de dispositivo dele; a configuração remota pela família passa por `PUT /chamadas/config`.

Módulo `numeros-denunciados` (a parte menor):
- `GET /numeros-denunciados?desde=<versao>` → `{ versao, alterada: false }` se `desde` é a versão atual; senão `{ versao, alterada: true, numeros: [{ numero, tipo }] }` com a lista inteira. (Lista inteira em vez de diferença: a base é pequena e o `gravarBase` do app já substitui tudo.)
- Seed com ~50 números inventados; número real de demo em `prisma/seed.demo.json`, fora do git.
- No app: `src/sincronizarBase.ts` roda ao abrir e ao voltar para a frente (o app é a tela inicial, então isso acontece o dia todo) e chama `gravarBase`. A leitura na triagem já é só Kotlin. Sincronizar com o app fechado (WorkManager) fica fora.

**O que este trabalho precisa do esqueleto de `apps/api`** (ainda não existe; as issues #2 e #5 também dependem dele):
- NestJS rodando, com Prisma + Postgres (`docker-compose.yml`), variáveis de ambiente e testes (jest + supertest).
- Better Auth com sessão anônima e um guard que entregue `usuarioId` às rotas.
- Mastra instalado e a chave do provedor de IA.
- Uma URL pública com HTTPS/WSS (túnel em desenvolvimento) para os webhooks e o WebSocket da Twilio.

Se ninguém tiver criado o esqueleto quando este plano começar, o plano traz a tarefa para criá-lo no mínimo necessário; quem chegar depois constrói em cima.

### LGPD

- **Aviso:** a assistente se apresenta como programa de computador na primeira frase, sempre. A família é avisada na instalação de que desconhecidos falam primeiro com a assistente.
- **O que se guarda:** número de quem ligou, data, duração, decisão e a frase de resumo (uma linha, passada pela máscara de CPF/telefone/cartão). **Não se guarda** áudio (gravação da Twilio desligada) nem a transcrição: ela vive só na memória durante a ligação.
- **Por quanto tempo:** 30 dias; depois o registro é apagado (limpeza a cada inicialização da API e uma vez por dia).
- **Quem vê:** o idoso (no aparelho) e a família pareada (issue #5).
- **Fora de nós:** a Twilio guarda o registro da ligação (números e duração) e processa o áudio para transcrever e falar; o provedor de IA recebe o texto. Isso entra no aviso à família.
- **No hackathon:** só ligações do time e da banca; base e seed só com números inventados.
- Base legal e texto final do aviso: decisão do time antes de uso com gente de fora. Não é parecer jurídico.

### Riscos

| Risco | O que decide | Se falhar |
|---|---|---|
| O app não conseguir, por código, atender em silêncio e juntar as ligações no A55 (Samsung/operadora) | Fase 0, teste de código descartável | Caminho B (desvio + DIDWW) ou C (ligar de volta) |
| A operadora não permitir conferência em algum chip (pré-pago) | Teste de instalação no app; tabela por operadora na Fase 0 | Assistente fica desligada naquele chip |
| A Twilio (+1) não completar ligação para celular BR, ou conta de teste restringir | Fase 0 | Liberar o Brasil nas permissões geográficas; sair da conta de teste |
| Quem liga esperar demais em silêncio | Medição na Fase 0 (meta: até 8 s) | Atender só quando a perna da Twilio já estiver chamando; reduzir etapas |
| O idoso ouvir a conversa | Teste com o aparelho na mesa | Rota de áudio e volume; em último caso, aceitar e documentar |
| Voz pt-BR ruim ou lenta | Fase 0 | Trocar `ttsProvider`/voz; depois Vapi |
| A IA errar (barrar legítimo, aprovar golpe) | Roteiro com 10 ligações encenadas (5 e 5) | Ajustar prompt; na dúvida a regra é "sem certeza", que toca com cuidado |
| A triagem não rodar antes do `InCallService`, ou rodar para contatos, com o app como discador | Fase 0 | `ServicoChamadas` decide sozinho consultando os contatos (permissão `READ_CONTACTS`) |
| Nosso discador quebrar ligações comuns | Roteiro no aparelho: receber, fazer, emergência, fone Bluetooth | Botão no painel para devolver o papel ao discador do fabricante |
| Custo por abuso (alguém ligando sem parar) | Limite de 6 por hora e 180 s por ligação | — |

## Deixado para quem constrói

- Versões e APIs exatas de NestJS, Prisma, Better Auth, Mastra, Twilio SDK e Expo Modules: consultar a documentação atual antes de usar.
- Como validar a assinatura no handshake do WebSocket (a documentação da Twilio não deixa claro se a URL assinada usa `wss://` ou `https://`); no mínimo, o `id` da chamada na conexão tem que existir e estar no estado certo.
- Voz e provedor de fala em pt-BR, depois de ouvir no teste.
- Textos finais das telas (dentro das regras de voz do design system).
- Rota de áudio/volume exatos para o idoso não ouvir a assistente.
- Como o `InCallService` abre as telas React Native (mesmo mecanismo de deep link/tela cheia do alerta atual).
- Formato do túnel de desenvolvimento.
