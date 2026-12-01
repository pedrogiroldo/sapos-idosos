# Roteiro de teste no aparelho real

Verifica a triagem de ligações suspeitas (Android 10+) num celular de verdade.
Emulador não serve: ele não recebe ligação de um número de fora.

Não escreva números de telefone reais neste arquivo. Use apenas "celular de teste" nos campos abaixo.

## Identificação do aparelho (preencher)

| Campo | Valor |
|---|---|
| Marca | |
| Modelo | |
| Versão do Android | |
| Data do teste | |
| Quem testou | |

Teste em pelo menos duas marcas (uma Xiaomi/Redmi/Poco e uma Samsung): essas marcas
costumam matar apps em segundo plano e podem impedir o serviço de triagem de rodar.
Use uma tabela de resultados por marca (copie a tabela do fim do arquivo).

## Pré-requisitos

- Celular com depuração USB ligada e conectado (`adb devices` lista o aparelho).
- Um segundo celular (o "celular de teste") para fazer as ligações.
- Um terceiro celular, com número fora da base, para o passo (e).
- O número do celular de teste NÃO pode estar na lista de contatos do aparelho testado.
  O Android só envia à triagem ligações de números que não são contatos.
- Aparelho testado com chip e rede móvel funcionando.

## Instalação

Os testes (a) a (h) rodam num build **release**, com o JavaScript embutido no APK:
assim o alerta abre mesmo com o app fechado à força e sem computador por perto.
O template do Expo assina o release com a chave de depuração, então não precisa de chave própria.

```bash
export JAVA_HOME=~/.sdkman/candidates/java/17.0.13-tem
export ANDROID_HOME=/home/pedrogiroldo/Android/Sdk
cd apps/mobile
npx expo run:android --variant release --device
```

Não precisa do Metro para o build release.

### Só para desenvolvimento (não use para os testes (a)–(h))

O build de desenvolvimento depende do Metro rodando no computador:

```bash
cd apps/mobile
npx expo run:android --device        # instala o build de desenvolvimento
npx expo start --dev-client          # em outro terminal
```

Com o aparelho no USB, se o app não achar o Metro: `adb reverse tcp:8081 tcp:8081`.

Log do serviço de triagem (deixe aberto durante o teste):

```bash
adb logcat -s TriagemService:V ProtecaoAndroid:V
```

Só aparecem linhas quando algo dá errado (erro na triagem cai em "a ligação vai passar normalmente").

## Preparação (uma vez)

1. Abra o app. Na primeira execução aparece "Vamos proteger seu celular", com 4 passos
   (cada toque leva ao diálogo do Android; ao voltar, o app avança sozinho):
   1. "Usar como tela inicial": abre a tela "App de início padrão" do Android (não há botão "Sempre").
      Marque "App família" como app de início e volte.
   2. "Ativar aviso de golpe": aceite o papel de triagem de chamadas.
   3. "Permitir avisos": aceite notificações (e, no Android 14+, o uso de tela cheia, nas configurações do app).
   4. "Permitir desligar golpista": aceite "Fazer e gerenciar chamadas".
   Esperado: ao concluir os 4, abre a tela inicial com o selo "Protegida" e sem a faixa "Falta ativar a proteção".
2. Abra o painel de demonstração: **segure o relógio por 1 segundo** na tela inicial.
   Confira que as 4 linhas de permissão dizem "sim".
3. No campo "Número de teste", digite o número do celular de teste (com DDD) e toque em "Adicionar".
   Esperado: "Números na base" aumenta em 1; o campo esvazia. O tipo gravado é "falso_banco".
4. Confira que a linha "Regra" mostra "avisar" (se não, toque no botão para trocar).
5. Toque em "Voltar ao início".

## Passos

Em todos, a ligação vem do celular de teste para o aparelho testado.

### (a) Ligar com o app aberto

- Deixe o app na tela inicial e ligue.
- Esperado: o telefone NÃO toca (silenciado) e a tela vermelha "Cuidado! Pode ser golpe" abre direto,
  com o número do celular de teste formatado, o texto do tipo de golpe e os botões "Não atender" e "Atender mesmo assim".
- Se em vez disso aparecer só a notificação no topo ("Cuidado! Pode ser golpe. Não atenda."), toque nela:
  ela deve abrir o mesmo alerta. Anote nas observações qual dos dois aconteceu.

### (b) Ligar com a tela bloqueada

- Bloqueie a tela, espere apagar e ligue.
- Esperado: a tela acende e mostra o alerta "Cuidado! Pode ser golpe" por cima do bloqueio (tela cheia),
  sem tocar. Se só aparecer a notificação "Cuidado! Pode ser golpe. Não atenda.", anote nas observações
  (no Android 14+ depende da permissão de tela cheia).

### (c) Ligar com o app fechado à força

- Em Configurações > Apps > (app) > "Forçar parada" (ou deslize o app fora dos recentes e force a parada). Bloqueie a tela se quiser.
- Ligue.
- Esperado: o Android inicia o serviço sozinho; o alerta aparece como em (a)/(b), sem abrir o app antes.
- Nas marcas Xiaomi/Samsung, se não funcionar, anote. Depois ative "Início automático" / "Sem restrições de bateria"
  para o app e repita; registre se isso resolveu.

### (d) Regra "bloquear"

- No painel de demonstração (segure o relógio 1 s), toque em "Trocar para bloquear". Confira "Regra: bloquear".
- Ligue.
- Esperado: a ligação é recusada sem tocar e sem alerta; no celular de teste, a chamada cai/dá ocupado.
  Em geral não fica registro de chamada perdida no aparelho testado.
- Ao terminar, volte a regra para "avisar".

### (e) Número fora da base toca normal

- Precisa de um terceiro celular, cujo número NÃO esteja na base (e que também não seja contato do aparelho testado).
  Ligue dele.
- Esperado: o telefone toca normalmente e nenhum alerta aparece. Com regra "bloquear" também toca (só números da base são bloqueados).

### (f) "Não atender" e "Atender mesmo assim"

Regra "avisar". Faça duas ligações.

1. Ligue e toque em "Não atender".
   Esperado: a ligação é encerrada (no celular de teste, a chamada cai) e o app volta à tela inicial.
   Sem a permissão "Fazer e gerenciar chamadas", a ligação continua e o app volta à tela inicial.
2. Ligue de novo e toque em "Atender mesmo assim".
   Esperado: o aviso some e a tela de ligação do Android vem para a frente, para atender ali.
   A ligação NÃO é encerrada (continua silenciada pela triagem). Se a tela de ligação não aparecer
   e o app só sair da frente, anote; atender pela notificação de chamada também vale.

### (g) Botão Home e botão voltar ficam na tela inicial

- Na tela inicial do app, aperte o botão Home do Android.
  Esperado: continua na tela do app (é a tela inicial padrão), sem abrir seletor.
- Aperte o botão voltar (ou o gesto de voltar) várias vezes.
  Esperado: nada acontece; o app não fecha nem sai para outra tela.
- Abra um atalho (ex.: Câmera) e volte com o botão voltar: deve retornar à tela inicial do app.
- Toque e segure o relógio (abre o painel de demo) e aperte voltar: deve voltar à tela inicial (o voltar só fica preso na tela inicial).

### (h) Negar notificações: a ligação toca sem silenciar

- Configurações > Apps > (app) > Notificações: desligue. (No Android 14+, também vale desligar o uso de tela cheia.)
  Confirme no painel de demonstração: "Avisos: não".
- Regra "avisar". Ligue do celular de teste.
- Esperado: o telefone TOCA normalmente, sem alerta e sem silenciar (o app não pode avisar, então deixa a ligação passar).
- Ao terminar, religue as notificações.

### Preparação do bloqueio de telas (uma vez, depois da proteção)

1. Ao terminar os 7 passos da proteção, a primeira execução mostra "Prender o celular no app".
   Toque em "Prender o celular": abre a tela de Acessibilidade do Android (no Samsung, com "Aplicativos instalados" destacado).
   Toque em "Aplicativos instalados" > "App família: prender o celular", ligue a chave e volte.
2. No Android 13+, o Android pode não deixar ligar ("configuração restrita"), porque o app foi instalado por APK.
   Nesse caso, ao voltar o app mostra a ajuda e o botão "Abrir informações". Na tela de informações do app,
   toque em ⋮ (três pontinhos) > "Permitir configurações restritas", confirme e repita o passo 1.
3. Confira no painel de demonstração (segurar o relógio 1 s): "Bloqueio: sim".

### (i) Saídas fechadas

Com o bloqueio ligado, a partir da tela inicial:
- Puxe a barra de cima (avisos e configurações rápidas).
  Esperado: ela fecha sozinha logo em seguida, sem aviso.
- Toque no botão de apps recentes (ou o gesto).
  Esperado: volta para a tela inicial, sem aviso.
- Abra o WhatsApp, toque num link de uma conversa.
  Esperado: o navegador aparece por um instante, o celular volta à tela inicial e mostra
  "Essa parte do celular está fechada". O aviso some sozinho em 10 s ou em "Ir para o início".
- Tente chegar às Configurações por qualquer caminho (por exemplo, pelo ícone de engrenagem de algum app).
  Esperado: o mesmo aviso. Insistindo várias vezes seguidas, o aviso não aparece mais de uma vez a cada 10 s.

### (j) Apps liberados abrem

- Com o bloqueio ligado, abra pelos blocos: WhatsApp, Tirar foto, Gravar vídeo e Ver fotos.
  Esperado: cada um abre e continua aberto (o vigia não fecha). O teclado do celular aparece normalmente
  quando se digita no WhatsApp.

### (k) Ligação com o bloqueio ligado

- Ligue do celular de teste para o aparelho, com a tela ligada e depois com a tela bloqueada.
  Esperado: a tela de chamada do fabricante aparece e "Atender" funciona. Nada fecha a chamada.
- Ligue de um número da base de golpes: o alerta "Cuidado!" continua aparecendo como em (a).
- Se houver um celular Xiaomi ou de outra marca, repita: a tela de chamada não pode ser fechada.

### (l) Voltar ao celular normal (código do responsável)

Antes: o idoso já pareado, e o app da família aberto na tela dele, no cartão "Código para destravar o celular".

- Na tela inicial, segure o relógio por 1 s.
  Esperado: abre a tela do código, com 4 caixas. O painel de demonstração não abre.
- Digite 4 números errados e toque em "Liberar o celular".
  Esperado: "Código errado. Tente de novo." e as caixas se limpam. Nada é liberado.
- Erre mais 4 vezes (5 no total).
  Esperado: "Muitas tentativas. Espere 5 minutos e tente de novo." Mesmo o código certo não vale até passar
  5 minutos. Fechar e abrir o app não zera a espera.
- Depois de 5 minutos, digite o código que aparece no app da família.
  Esperado: abre o menu com "Voltar ao celular normal", "Painel de demonstração" e "Cancelar".
- "Cancelar" volta para a tela inicial. Segure o relógio de novo e digite o código para voltar ao menu.
- "Painel de demonstração": o painel não tem mais "Voltar ao celular normal" nem "Digitar o código do responsável".
- No menu, toque em "Voltar ao celular normal".
  Esperado: o serviço sai da lista de Acessibilidade ligada e abre a escolha de tela inicial do Android.
- Escolha a tela inicial do fabricante.
  Esperado: o botão Home leva à tela do fabricante e a barra de cima funciona normalmente.
- Reabra o app sem trocar a tela inicial (outra vez, para testar): aparece "Celular liberado",
  com "Escolher a tela inicial" e "Bloquear de novo".
- Sem internet (Wi-Fi e dados desligados), o código certo também libera: a conferência é no próprio celular.
- Trocar o código: no app da família, toque em "Trocar código" e confirme com "Trocar".
  Esperado: aparece um código novo. Deixe o app do idoso aberto por ~1 min, com internet.
  Depois, o código antigo dá "Código errado. Tente de novo." e só o novo libera.

### (m) Wi-Fi no app

- Na tela inicial, sem internet (desligue o Wi-Fi e os dados), toque em "Sem internet".
  Esperado: abre a tela "Internet", com "Você está sem internet". Toque em "Wi-Fi".
  Esperado: "Escolha a internet" pede a localização (e, no Android 13+, também dispositivos por perto), procura e lista as redes.
- Escolha uma rede com senha, digite a senha certa, toque em "Conectar".
  Na primeira vez aparece "Falta só um toque"; toque em "Entendi". Na janela do Android "Salvar esta rede?", toque em "Salvar".
  Esperado: "Conectando…" e depois "Pronto!". A janela do Android não é fechada pelo vigia.
- Repita com a senha errada. Esperado: "Não deu certo", com "Digitar a senha de novo" e "Escolher outra internet".
- Escolha uma rede aberta (sem cadeado). Esperado: pula a senha.
- Toque em "Cancelar" na janela do Android. Esperado: volta para a tela anterior, sem mensagem de erro.
- Com a localização do celular desligada, abra "Escolha a internet".
  Esperado: lista as redes ou mostra "Peça para alguém da família ligar a localização deste celular" (anote qual).

### (m2) Internet do chip

- Na tela inicial, toque em "Internet" na faixa do topo. Esperado: tela "Internet", com Wi-Fi e "Internet do chip".
  Tocar na bateria da faixa não abre nada.
- Com o bloqueio ligado, toque em "Internet do chip". Esperado: abre a janelinha "Internet" do Android,
  e o vigia não fecha essa janela.
- Ligue ou desligue a chave "Dados móveis" e feche a janelinha. Esperado: a etiqueta muda para "Ligada" ou "Desligada".
- Sem chip no celular. Esperado: "Sem chip no celular", e o cartão não abre nada.

### (n) Alarmes

- Pelo bloco Alarmes, crie um alarme para daqui a 2 minutos ("Mais tarde" / "+ 5 min", depois "Só uma vez", "Salvar alarme").
  Esperado: volta à lista com "Pronto! O alarme das … vai tocar hoje." e o ícone de alarme aparece na barra do Android.
- Espere tocar com o app aberto. Esperado: som de alarme, vibração e a tela "Hora do alarme"; "Desligar" para tudo.
  O alarme "Só uma vez" fica "Desligado" na lista.
- Repita com o app fechado há algumas horas e com a tela desligada. Esperado: a tela acende e mostra "Hora do alarme"
  por cima da tela de bloqueio do Android, sem precisar desbloquear.
- Com o bloqueio de telas ligado e o celular desbloqueado em outra tela do app: a tela "Hora do alarme" abre sozinha.
- Durante o adiamento de 10 minutos, apague o alarme. Esperado: não toca de novo.
- Faça uma ligação de mais de 10 minutos passando pela hora de um alarme. Esperado: toca quando a ligação acaba.
- Crie um alarme, reinicie o celular e espere a hora. Esperado: toca.
- "Tocar de novo em 10 minutos". Esperado: para agora e toca de novo 10 minutos depois.
- Durante uma ligação, deixe chegar a hora de um alarme. Esperado: não toca durante a conversa; toca quando a ligação acaba.
- Sem tocar em nada, deixe o alarme tocando. Esperado: para sozinho depois de 10 minutos.

### (o) Bateria

- Confira a porcentagem da faixa com a do Android; o ícone enche na mesma proporção.
- Com 15% ou menos e sem cabo: a faixa fica escura e diz "Carregar".
- Ligue o cabo: aparece "Carregando", com um raio no ícone, mesmo com a bateria fraca.

### (p) Emergência

- Na tela inicial, toque no botão vermelho "Emergência". Esperado: tela "Emergência" com o contato de ajuda
  (o que a família marcou como "Ajuda" no app dela) e SAMU 192, Bombeiros 193 e Polícia 190.
- Sem contato marcado como "Ajuda" (ou sem parear): "Peça para a família colocar o contato de quem cuida de você."
- Toque em "SAMU". Esperado: "Ligar para o SAMU?" e nada liga ainda. "Não, voltar" volta à lista.
- **Não ligue de verdade para 190, 192 ou 193.** Confira só que "Sim, ligar" abre o discador com o número
  (sem o app ser o Telefone padrão) e cancele antes de chamar.
- Toque no contato de ajuda e em "Sim, ligar". Esperado: liga; no app da família aparece "Pediu ajuda" (até ~1 min depois).
- Com o vigia ligado: o discador abre e não é fechado.
- Com WhatsApp, Facebook e SMS pausados por golpe, o botão "Emergência" continua na tela inicial.

### (q) Tela de bloqueio

Antes: no preparo, depois da assistente, aparecem "Tirar a senha da tela" (escolha **Nenhum** na tela do Android) e
"Avisar das mensagens" (ligue "App família: avisar das mensagens"; no Android 13+ pode pedir "Permitir
configurações restritas"). Depois, "Prender o celular".

- Apague a tela no botão e acenda de novo. Esperado: aparece a nossa tela (relógio, data, faixa, avisos e "Abrir"),
  sem a tela inicial piscar antes e sem a tela da Samsung.
- "Abrir": vai para a tela inicial. O Voltar do Android na tela de bloqueio não faz nada.
- Na tela de bloqueio, puxe a barra de cima. Esperado: ela fecha sozinha.
- Lanterna: acende e apaga pela faixa. Bateria e internet não abrem nada.
- Perca uma ligação de um contato com a tela apagada. Esperado: "Ana ligou" com "Ligar de volta", que abre a
  confirmação; depois de desligar, o celular volta ao início.
- Receba uma mensagem no WhatsApp com a tela apagada. Esperado: "Há mensagens no WhatsApp", sem nome nem texto.
  Tocar abre o WhatsApp; ao voltar, cai no início. Depois de ler a mensagem, o cartão some.
- Com WhatsApp pausado por golpe: o cartão do WhatsApp não aparece.
- Receba uma ligação com a tela apagada. Esperado: a tela de chamada aparece por cima.
- Durante uma ligação, encoste o celular no rosto e afaste. Esperado: a ligação continua na frente, sem a tela de
  bloqueio.
- Deixe um alarme tocar com a tela apagada. Esperado: a tela do alarme aparece, não a de bloqueio.
- Destrave pelo código do responsável, troque a trava do Android para "Deslizar", prenda de novo e apague e acenda
  a tela. Esperado: a tela da Samsung aparece (deslize e cai na nossa); destravando de novo, o passo "Tirar a senha
  da tela" volta a aparecer no preparo.
- Com PIN no Android: a nossa tela não aparece (só a trava do Android).

## Modo responsável (issue #5)

O celular testado fica no modo **idoso**. O lado do **responsável** pode ser outro celular Android
(qualquer um com Android 10+, sem permissões especiais) ou o script `apps/api/scripts/responsavel.ts`,
que faz o papel do responsável pelo terminal. Com o script, basta um celular (mais o celular de teste para ligar).

### Subir a API no computador

```bash
# Postgres. Se a porta 5432 estiver livre: docker compose up -d
# Se não (ex.: PostgreSQL instalado no sistema), um container na 5433:
docker run -d --name sapos-db -p 127.0.0.1:5433:5432 \
  -e POSTGRES_USER=sapos -e POSTGRES_PASSWORD=sapos -e POSTGRES_DB=sapos \
  -v sapos-dados:/var/lib/postgresql/data postgres:17      # depois: docker start sapos-db

cp apps/api/.env.example apps/api/.env   # na 5433, troque a porta em DATABASE_URL
pnpm --filter @sapos/regras build && pnpm --filter @sapos/contratos build
pnpm --filter api exec prisma migrate deploy
pnpm --filter api db:seed
pnpm --filter api start:dev              # API em http://localhost:3000
```

### Ligar o celular à API

O endereço entra no app na hora do build (`EXPO_PUBLIC_API_URL`): trocar o endereço pede reiniciar o Metro
(desenvolvimento) ou gerar o APK de novo (release).

**Opção 1: cabo USB, build de desenvolvimento (recomendada para o primeiro teste).** O build de desenvolvimento aceita `http://`.

```bash
echo 'EXPO_PUBLIC_API_URL=http://localhost:3000' > apps/mobile/.env
adb reverse tcp:3000 tcp:3000            # o "localhost" do celular vira o do computador
adb reverse tcp:8081 tcp:8081
cd apps/mobile && npx expo run:android --device    # depois: npx expo start --dev-client
```

O `adb reverse` some quando o cabo sai: rode de novo ao reconectar.

**Opção 2: sem cabo, build release.** O APK release só fala HTTPS. Exponha a API com um túnel HTTPS temporário
(ex.: `cloudflared tunnel --url http://localhost:3000`, que imprime um endereço `https://….trycloudflare.com`;
só dados sintéticos passam por ele) ou use a API publicada na VPS, se ela já tiver este código.

```bash
EXPO_PUBLIC_API_URL=https://<endereço do túnel> npx expo run:android --variant release --device
```

### O script do responsável

De `apps/api`, com a API no ar (`API_URL` muda o endereço; padrão `http://localhost:3000`):

```bash
pnpm exec tsx scripts/responsavel.ts aceitar <código> Mãe   # pareia com o código que o celular mostra
pnpm exec tsx scripts/responsavel.ts painel                 # o que o painel mostraria
pnpm exec tsx scripts/responsavel.ts detalhe                # estado da proteção e eventos de hoje
pnpm exec tsx scripts/responsavel.ts regra bloquear         # muda a regra à distância
pnpm exec tsx scripts/responsavel.ts barrar +5511900000020  # acrescenta um número extra
pnpm exec tsx scripts/responsavel.ts codigo                 # código para destravar o celular do idoso
pnpm exec tsx scripts/responsavel.ts trocar-codigo          # sorteia um código novo
pnpm exec tsx scripts/responsavel.ts esquecer               # apaga a sessão do script
```

### Passos

Faça a "Preparação" acima antes (inclusive cadastrar o número do celular de teste), mas **antes de parear**:
depois de pareado, a regra só muda pela família.

#### (i) Escolher o modo e parear

- Instalação nova (ou dados do app apagados): ao abrir, aparece "Quem vai usar este celular?".
  Toque em "Este celular é de quem vou proteger".
- Esperado: abre "Mostre este número para quem cuida de você" com 6 números em dois grupos e "Vale por 10 minutos".
- No responsável (celular ou `aceitar <código> Mãe`), digite o código.
- Esperado: em até ~3 s o celular do idoso mostra "Pronto! Sua família já acompanha você." e segue para a
  primeira execução. O apelido ("Mãe") nunca aparece no celular do idoso.
- Abra o app de novo: vai direto para a tela inicial, sem perguntar o modo outra vez.
- A tela do código de pareamento não tem "Fazer isso depois". Sem internet, aparece "Sem internet agora. Ligue a
  internet para continuar." com "Tentar de novo". O celular do idoso não chega à tela inicial sem parear.

#### (ii) Ver a proteção à distância

- Com o app do idoso na frente por ~1 min, olhe o painel (`painel` no script).
- Esperado: "Visto há pouco" / `vistoEm` recente; estado com as 4 permissões iguais às do painel de demonstração.

#### (iii) Barrar à distância

- No responsável, "Ligações suspeitas" > "Barrar sem tocar" > "Mandar para o celular" (ou `regra bloquear`).
- Deixe o app do idoso na frente (ou abra-o): a regra chega em até ~1 min. No painel de demonstração, "Regra: bloquear"
  e "Quem muda é a família".
- Ligue do celular de teste.
- Esperado: a ligação cai sem tocar. No responsável, "O que aconteceu" mostra "Ligação de golpe barrada" (até ~1 min depois).

#### (iv) Aviso e resposta

- Volte a regra para "avisar" pelo responsável (`regra avisar`) e espere chegar.
- Ligue do celular de teste e toque em "Não atender".
- Esperado: no responsável, "Ligação de golpe avisada · Finge ser do banco · não atendeu" e "1 golpe barrado hoje"
  (ou mais) no painel.

#### (v) Proteção desligada

- No idoso, desligue as notificações do app nas configurações do Android e volte ao app.
- Esperado: em até ~1 min o painel mostra "Aviso de golpe desligado", e o detalhe lista
  "Aviso na tela quando o telefone toca" como pendente.

#### (vi) Responsável sem internet

- Só com um segundo celular no modo responsável: abra o painel, desligue o Wi-Fi e os dados dele e espere 30 s.
- Esperado: os cartões continuam na tela e aparece "Sem internet. Mostrando o que veio às HH:MM.".

## Resultados

Uma linha por passo. Preencher "Resultado" com OK / FALHOU / PARCIAL.

| Passo | Descrição | Resultado | Observações |
|---|---|---|---|
| a | Ligar com o app aberto | | |
| b | Ligar com a tela bloqueada | | |
| c | Ligar com o app fechado à força | | |
| d | Regra "bloquear" | | |
| e | Número fora da base toca normal | | |
| f | "Não atender" e "Atender mesmo assim" | | |
| g | Home e voltar ficam na tela inicial | | |
| h | Notificações negadas: toca sem silenciar | | |
| i | Saídas fechadas pelo vigia | | |
| j | Apps liberados abrem | | |
| k | Ligação com o bloqueio ligado | | |
| l | Código do responsável, trava de 5 min, trocar código e voltar ao celular normal | | |
| m | Wi-Fi no app | | |
| n | Alarmes | | |
| o | Bateria | | |
| p | Emergência | | |
| — | Android 10 (Wi-Fi por sugestão) | não testado | Sem aparelho com Android 10 na equipe. A sugestão pede aprovação numa notificação, que o vigia fecha: esperar "Não deu certo" mesmo com a senha certa. |
| i | Escolher o modo e parear | | |
| ii | Ver a proteção à distância | | |
| iii | Barrar à distância | | |
| iv | Aviso e resposta | | |
| v | Proteção desligada | | |
| vi | Responsável sem internet | | |
