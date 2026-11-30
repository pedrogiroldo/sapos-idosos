# Motor de verificação de golpe + WhatsApp (issue #2) — design

*29/11/2026 · Hack Brasil 2026 · entrega 30/11 às 23:59 · branch `feat/motor-golpe-whatsapp`*

## Intenção

O idoso recebe uma mensagem estranha e quer saber se é golpe antes de agir. Ele cola o texto na tela "Isso é golpe?" do app e recebe, em linguagem simples, um destes três vereditos: "Pare. É golpe.", "Parece seguro" ou "Não deu para ter certeza". Junto vêm os motivos e o que fazer. O mesmo motor responde a quem encaminha a mensagem para um número nosso no WhatsApp.

**Por que agora:** a entrega online fecha em 30/11 às 23:59, e vale o último commit até lá (regulamento 7.1). Depois disso os repositórios ficam congelados até a final (8.4). O júri dá o mesmo peso a quatro critérios: execução técnica (funciona e está completo), implementação técnica (arquitetura, código, escolha e uso das tecnologias), impacto sobre o público da trilha e comunicação (vídeo de até 3 minutos). A trilha é Cibersegurança, que cita "detecção de fraude e de phishing". O júri pode avaliar só pelo código, pela demo e pelo vídeo, sem instalar nada (7.4).

**Sucesso:** no APK instalado num Android:
1. O idoso cola o caso-base do mockup ("Oi mãe, troquei de número…") e vê na hora, sem internet, "Pare. É golpe." com os três motivos do mockup.
2. Uma mensagem sem sinal forte vai para a API, e o veredito da IA volta em poucos segundos.
3. Sem internet, ou com erro, aparece "Não deu para ter certeza" e "Pergunte para a família".

Se der tempo, um quarto ponto: uma mensagem encaminhada no WhatsApp (sandbox da Twilio) recebe resposta com o mesmo veredito.

## Objetivos

- `packages/regras`: máscara LGPD e regras fixas em TypeScript puro, com testes, rodando no app e na API.
- `apps/api` (NestJS + Prisma/Postgres + Mastra): `POST /verificacoes`, `GET /numeros-denunciados` e `POST /whatsapp/webhook`, publicada numa URL HTTPS pública.
- No app: tela "Isso é golpe?" (`/golpe`) e tela de veredito, seguindo `docs/design/telas/IdosoCola.dc.html` e `IdosoVeredito.dc.html`.

## Fora do escopo

- **Better Auth e sessões** (decisão do João). As rotas ficam sem login nesta rodada. O código fica organizado para a autenticação entrar depois, na issue #5, sem refazer as rotas.
- **A página web de demonstração** (decisão do João).
- Imagem ou print (OCR), receber pelo menu Compartilhar do Android, mídia no WhatsApp. Só texto.
- Avisar a família (push, template do WhatsApp). Isso é da issue #5.
- Sincronizar a base de números no app. Isso é da issue #4. Aqui a API só serve a rota.
- Número próprio do WhatsApp aprovado pela Meta. O sandbox da Twilio basta.

## Antiobjetivos (falha mesmo funcionando)

- Dizer "É seguro". O máximo é "Parece seguro". As regras nunca dão veredito positivo, só `golpe` ou `duvida`.
- Um golpe sair como "Parece seguro". Esse é o pior erro, pior que um falso alarme.
- Texto sair do aparelho, ou ser gravado na API, com CPF, telefone, cartão ou e-mail visíveis.
- Chave da Anthropic ou da Twilio no APK ou no git.
- O idoso ver jargão ("phishing", "fraude", "spam") ou culpa.
- A tela prometer algo que não acontece. O mockup mostra "A Juliana recebeu um aviso", mas o aviso à família não existe nesta rodada, então essa linha não aparece.
- A mensagem do golpista conseguir mudar o veredito da IA (injeção de prompt).
- A tela ficar presa esperando a API: há um limite de tempo, e o resultado é "Não deu para ter certeza".

## Restrições

- Prazo: 30/11 às 23:59, com tudo commitado e enviado ao GitHub.
- Edital (6.9): só dados sintéticos. Números, nomes, domínios e mensagens de teste são inventados.
- A demo precisa ficar no ar durante a avaliação (7.3), pelo menos até a final de 12/12. A API publicada tem de aguentar isso.
- Repositório: o `.nvmrc` pede Node 22, a máquina tem Node 26, e o pnpm workspace usa `node-linker=hoisted`.
- O app já usa Expo SDK 58, expo-router, Jest com `jest-expo` e os tokens de `apps/mobile/src/theme.ts`. O modo protegido exige texto ≥17px, frases de 20px e alvos de 64px.

## Abordagens consideradas (quanto da API entra agora)

| | Como | Troca |
|---|---|---|
| A. Tudo do spec | Postgres + Better Auth anônimo + Mastra + limite por sessão | Mais completo e já serve à issue #5. Ligar o Better Auth ao Nest e fazer o app guardar a sessão come boa parte do dia. |
| **B. Tudo menos o Better Auth (escolhida)** | NestJS + Prisma/Postgres + Mastra. Proteção por limite de taxa por IP, assinatura da Twilio no webhook e registro só do texto mascarado | Mantém a arquitetura do spec e o registro das verificações. O login fica para quando a família entrar. |
| C. Mínima | NestJS + Mastra, sem banco | Mais rápida, mas perde o registro e a base servida pela API, e fica mais fraca em arquitetura. |

O João escolheu **B**.

## Desenho

### Ordem de construção (decisão de Claude)

1. `packages/regras`, porque a API e o app dependem dele.
2. Telas do app, só com as regras. Isso já entrega o sucesso 1 e 3.
3. Esqueleto de `apps/api` + `POST /verificacoes` com o agente Mastra, publicada. Entrega o sucesso 2.
4. Webhook do WhatsApp. Pode ser cortado se o tempo acabar, porque não mexe nas peças anteriores.

### `packages/regras` (TypeScript puro, sem Node nem React Native)

- **Tipos:** `TipoGolpe` passa a morar aqui, com os mesmos valores de hoje, e o módulo `protecao-android` reexporta daqui. Também ficam aqui `Veredito = 'golpe' | 'parece_seguro' | 'sem_certeza'`, `Sinal = { id, motivo }` e `ResultadoVerificacao = { veredito, tipo?, frase, motivos[], origem: 'regras' | 'ia' }`, com schemas zod.
- **`mascarar(texto)`** troca CPF, telefone, cartão e e-mail por `***`. O cartão só é mascarado se passar no Luhn.
- **`normalizar(texto)`**, de uso interno: minúsculas, sem acentos, espaços juntos e truques simples desfeitos (`p1x` → `pix`).
- **`extrairSinais(texto)`** roda detectores pequenos, cada um com um `motivo` já escrito na voz do app. As categorias são troca de número, pedido de dinheiro ou Pix, urgência, promessa de devolver, autoridade (banco, INSS, Receita, Correios), código de verificação, ameaça e prêmio. Para links, os detectores olham encurtadores, domínios da lista sintética, domínios parecidos com bancos e órgãos (distância de Levenshtein), punycode e IP no lugar do domínio.
- **`verificarDeterministico(texto)`** devolve `golpe` (com `tipo` e motivos) quando bate uma combinação forte:
  - domínio da lista;
  - encurtador + Pix;
  - código de verificação + pedido de envio;
  - troca de número + pedido de dinheiro;
  - diz ser banco ou INSS + link.

  Qualquer outro caso é `duvida`, levando os sinais fracos que achou. Nunca devolve positivo.
- **A lista sintética de domínios de golpe fica no pacote**, como dado versionado (decisão de Claude). Assim o app decide offline sem precisar da API.
- **Testes com TDD (Jest):**
  - o caso-base do mockup tem de dar `golpe`/`falso_parente` com os três motivos ("Número novo pedindo dinheiro", "Pressa para você não pensar", "Promessa de devolver amanhã");
  - um exemplo por combinação forte;
  - mensagens normais ("Sua consulta está confirmada para quinta", "Bom dia, mãe") têm de dar `duvida`;
  - casos de máscara, incluindo um número que não passa no Luhn e por isso não é mascarado.

- **Números de telefone dentro da mensagem não são comparados com a base de números denunciados** nesta rodada. A máscara roda antes das regras, então eles já chegam como `***`. A base continua servindo à triagem de ligações (decisão de Claude).

### `apps/api` (NestJS + Prisma + Mastra)

- **Quem cria:** o esqueleto de `apps/api`, o `docker-compose.yml` e o schema do Prisma saem desta issue. Em 29/11, o João pediu para começar a API nesta issue.

- **Prisma + Postgres** (Postgres por `docker-compose.yml` na raiz). Modelos:
  - `Verificacao`: texto mascarado, veredito, tipo, origem `regras|ia`, canal `app|whatsapp`, data;
  - `NumeroDenunciado`: E.164, tipo, contagem;
  - `BaseVersao`.

  Seed com a base sintética, os mesmos números de `base-embutida.json` e mais alguns. Se existir, `apps/api/prisma/seed.demo.json`, fora do git, também entra no seed.
- **`VerificacaoService`** é o único caminho, usado pelas duas entradas. Ele:
  1. mascara de novo;
  2. roda `verificarDeterministico`;
  3. se der `golpe`, responde sem chamar a IA;
  4. se der `duvida`, chama o agente;
  5. grava a `Verificacao`;
  6. devolve um `ResultadoVerificacao`.
- **Agente Mastra `verificador`:**
  - provedor Anthropic, modelo `claude-haiku-5-5`, chave em variável de ambiente;
  - prompt em português na voz do design system: frases curtas, "você", sem jargão, nunca "é seguro";
  - recebe a mensagem entre delimitadores, tratada só como dado, e os sinais fracos como pistas;
  - saída estruturada validada pelo schema zod de `packages/regras`.

  Duas regras de segurança depois da resposta:
  - se o modelo disser `parece_seguro` e as regras tiverem achado algum sinal, o veredito vira `sem_certeza`;
  - se a resposta falhar na validação ou passar do limite de tempo, o veredito é `sem_certeza`.
- **Rotas:**
  - `POST /verificacoes` `{ texto }` → `ResultadoVerificacao`, com limite de taxa por IP;
  - `GET /numeros-denunciados?desde=<versao>` → `{ versao, numeros[] }`. A resposta sempre traz a lista inteira, e o app substitui a base de uma vez. `versao` é um inteiro que sobe a cada mudança. Se `desde` for igual à versão atual, `numeros` vem vazio e nada muda. Nesta rodada não há remoção de números (decisão de Claude: o app ainda não grava a base vinda da API, e o formato fica simples para a issue #4);
  - `POST /whatsapp/webhook`: valida `X-Twilio-Signature`, responde `200` na hora e depois manda o veredito com `client.messages.create`. Não usa TwiML, porque a Twilio desiste do webhook em cerca de 15 segundos e a IA pode demorar. O `From` é gravado só como hash.
- **Resposta no WhatsApp:** texto curto na mesma voz do app, com o veredito, até três motivos e o que fazer.
- **Mensagens que não são para verificar** ("oi", "join …", texto muito curto) recebem uma resposta fixa explicando como usar ("Encaminhe aqui a mensagem que você achou estranha") e não chamam a IA (decisão de Claude).
- **O WhatsApp aparece no vídeo.** O README da entrega traz os passos do sandbox (`join <código>`) para quem quiser testar. Não é exigido que o júri use ao vivo (decisão de Claude).

### `apps/mobile`

- **`/golpe`** (substitui a provisória): título "Isso é golpe?", a frase do mockup, um campo grande para colar ("Mensagem") e o botão "Ver se é golpe". O botão "Mandar uma foto da tela" do mockup não entra nesta rodada.
- **Fluxo:**
  1. `mascarar`;
  2. `verificarDeterministico`;
  3. se der `golpe`, vai direto ao veredito;
  4. se der `duvida`, `POST /verificacoes`, com indicação de que está olhando e com limite de tempo;
  5. sem internet, erro ou fim do limite → `sem_certeza`.
- **`/veredito`:** título conforme o veredito ("Pare. É golpe.", "Parece seguro", "Não deu para ter certeza"), os motivos em lista, a frase do que fazer e o botão de ligar para um contato de ajuda. O contato é fixo e sintético, num arquivo do app. "Já fiz o Pix" leva a uma frase de orientação: ligar para o banco e para a família. A linha "A Juliana recebeu um aviso" não aparece.
- **Endereço da API:** variável `EXPO_PUBLIC_API_URL` no build.
- **Testes:** testes de tela no estilo dos que já existem em `apps/mobile/__tests__/`, com a API simulada (golpe na hora, dúvida → IA, erro → sem certeza).

## Deixado para quem constrói

- Versões exatas das bibliotecas (NestJS, Prisma, Mastra, SDK da Twilio). Consulte a documentação atual.
- Como o Metro e o Jest do app enxergam `packages/regras` no workspace.
- Os detalhes da publicação. O que já está decidido: a API e o Postgres rodam numa **VPS de um integrante do time**, via `docker compose`, atrás de um domínio com HTTPS (proxy reverso + Let's Encrypt), no ar até 12/12. O HTTPS é obrigatório porque o webhook da Twilio exige e porque o Android bloqueia HTTP comum por padrão. As chaves (Anthropic, Twilio) ficam no `.env` da VPS. O APK final só é gerado depois que a URL existir.
- As expressões exatas dos detectores, as listas (encurtadores, marcas) e o texto do prompt, desde que respeitem os antiobjetivos e os testes acima.
- Valor do limite de taxa e do tempo máximo de espera no app e na API.
