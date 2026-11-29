# Modo responsável: pareamento, painel, acompanhamento e ajustes à distância — design

*29/11/2026 · Hack Brasil 2026 · issue #5 · entrega final 30/11*

## Intenção

O filho, a filha ou o neto instala o app no celular do idoso e também no próprio celular. No celular do familiar, o app abre no **modo responsável**: ele liga os dois celulares, vê se a proteção do idoso está funcionando, vê o que aconteceu (ligações de golpe avisadas ou barradas) e ajusta o celular do idoso à distância, sem pegar o aparelho na mão.

**Por quê:** a proteção do idoso depende de permissões que podem ser desligadas sem ninguém perceber, e o idoso não vai saber dizer se algo parou. O familiar precisa ver isso sem ligar perguntando. E quem cuida quer mudar contatos e regras sem visitar a pessoa.

**Sucesso na demo (critério de pronto da issue #5):**
1. Parear um responsável com um idoso de ponta a ponta, em dois celulares.
2. Mudar a regra das ligações (avisar → barrar) no celular do responsável e ver o celular do idoso aplicar.
3. Ver no painel uma ligação de golpe avisada de verdade, vinda do celular do idoso.
4. Testes nas rotas da API.

## Contexto

- Spec anterior (modo protegido, Plano 1, já na `main`): `docs/superpowers/specs/2026-11-19-prototipo-modo-protegido-design.md`.
- Design system do launcher: **Launcher Sênior**, https://claude.ai/artifact/UndYzeqE7uz4hrPeXTWemS. Cópia no repositório: `docs/design/launcher-senior-README.md` e `docs/design/launcher-senior-tokens.json`. Ele cobre só o lado do idoso e deixa o app do cuidador "com tamanhos comuns de interface".
- Mockups do modo responsável (9 telas): https://claude.ai/artifact/4a9bfHUhSazgpU7sqMkHTv. Cópia no repositório: `docs/design/familia/*.dc.html`. Eles são a referência visual desta rodada.
- Outras issues que tocam esta: #2 (motor de verificação, também precisa da API), #3 (launcher do idoso, define a tela inicial e lê a configuração), #4 (base de números sincronizada pela API).

## Decisões do Luiz

- O modo responsável é **um modo do mesmo app**, não um app separado.
- O modo responsável **segue o tema do idoso** (Launcher Sênior: só tema claro, Atkinson Hyperlegible, cores de função), com a **escala reduzida** dos mockups.
- **SOS fica para depois.**
- A **tela inicial do idoso ainda vai ser definida** com o time (#3): esta spec não decide como ela usa a configuração.
- **Sincronização pela abordagem A** (o idoso busca a cada poucos minutos), com push (B) como próximo passo.
- O familiar **não vê a bateria** do idoso.
- O familiar vê só o **apelido** que ele mesmo deu ("Mãe"). O servidor não guarda o nome do idoso. (Os mockups mostram "Maria": nas telas de verdade, fica só o apelido.)
- **Ordem de construção e de corte** aprovada (ver "Ordem e cortes").
- Fluxo Superpowers (`AGENTS.md`).

## Objetivos

- Criar `apps/api` (NestJS + Prisma + Postgres + Better Auth), com as rotas de pareamento, sincronização, acompanhamento e configuração.
- Criar `packages/contratos`: tipos e schemas zod da configuração, dos eventos e da sincronização, usados pelo app e pela API.
- No app: escolha do modo na primeira execução, pareamento dos dois lados, as telas do responsável dos mockups, a sincronização do idoso e a fila de eventos de ligação no Kotlin.
- O celular do idoso aplica de verdade a **regra das ligações** e os **números extras para barrar**; guarda o resto da configuração (funções, contatos, ajuda) para a #3 usar.

## Fora do escopo (não-objetivos)

- **Push** (Firebase/FCM): nem para aplicar a configuração na hora, nem para avisar o familiar. O campo `tokenPush` e os ganchos ficam prontos (ver "Preparado para o push").
- **Sincronização com o app em segundo plano** (WorkManager, `expo-background-task`). Nesta rodada, o idoso só sincroniza com o app vivo; com a tela apagada por horas, o "visto há" envelhece. Aceito para a demo.
- **SOS.**
- **A tela inicial do idoso usar funções, contatos e ajuda** vindos da configuração: é da #3.
- Os eventos **"mensagem conferida"** (#2) e **"pedido de ajuda"** (#3): o formato fica reservado no contrato; quem gera são essas issues.
- Login com e-mail, senha ou recuperação de conta do responsável. Se ele reinstalar o app, pareia de novo.
- Foto de contato: só inicial e cor.
- Desfazer pareamento pela interface (a rota existe; a tela não).
- iPhone. Bateria, localização ou qualquer dado de uso do idoso.

## Antiobjetivos (falha mesmo funcionando)

- O familiar ver o **conteúdo** de uma mensagem, o que foi dito numa ligação, a lista de contatos do aparelho ou o número de quem ligou. Ele vê o **tipo** de golpe e a **hora**. ("O familiar vê o risco, não a vida.")
- Qualquer tela de configuração aparecer no **modo do idoso**.
- A **triagem de ligações** passar a depender da rede ou do JavaScript.
- O celular do idoso ficar com tela vazia, travado ou sem proteção **sem internet** ou com a API fora do ar: ele segue com a última configuração recebida.
- Chave, segredo ou URL de banco dentro do APK ou do git.
- Número ou nome real versionado (edital REG 6.9). A demo usa números de teste digitados em tempo de execução.

## Restrições

- Prazo: demo em 30/11.
- Android 10+ (API 29); build de desenvolvimento ou release, nunca Expo Go.
- `onScreenCall()` continua só com dados locais, sem rede nem JS.
- Time conhece TypeScript; Kotlin mínimo.
- A API da demo roda na máquina de alguém do time, alcançada pela rede local ou por túnel.

## Abordagens consideradas

A API em NestJS + Prisma + Better Auth já estava decidida pelo Pedro na spec anterior e é a mesma da #2 e da #4. A escolha aqui foi **como os dois celulares trocam informação**.

| | Como | Troca |
|---|---|---|
| **A. O idoso busca (escolhida)** | Uma chamada `POST /sincronizar` do celular do idoso manda estado e eventos e recebe a configuração. Ao abrir, ao voltar para a frente e a cada 60 s com o app na frente. O responsável atualiza ao abrir a tela, ao puxar para baixo e a cada 30 s na tela do idoso. | Simples e cabe no prazo. Uma mudança leva até ~1 min para chegar (mais se o celular estiver parado). |
| B. Push (Firebase) | Igual à A, mais um "cutucão" do servidor quando algo muda, e notificação de golpe para o familiar. | Instantâneo e necessário para o SOS. Exige projeto Firebase, `google-services.json`, config nativa e tokens: arriscado para amanhã. |
| C. Conexão aberta (WebSocket) | Os dois celulares ficam conectados ao servidor. | O Android derruba a conexão em segundo plano; precisaria da A como reserva. Mais trabalho, sem ganho na demo. |

O Luiz escolheu **A**, sabendo que acrescentar a B depois não reescreve nada: o push só passa a chamar a mesma sincronização.

## Desenho

### Estrutura

```
apps/
  mobile/                      (já existe) ganha o modo responsável e a sincronização
  api/                         NOVO: NestJS + Prisma + Better Auth
packages/
  contratos/                   NOVO: tipos e schemas zod compartilhados (app e API)
docker-compose.yml             NOVO: Postgres para a API
```

`packages/regras` (máscara e regras de golpe) é da #2 e não entra aqui. *(Decisão de Claude: separar `contratos` de `regras` evita que as duas issues mexam no mesmo pacote ao mesmo tempo.)*

### Contas e sessões

- Cada celular cria uma **sessão anônima** do Better Auth (plugin `anonymous`) no primeiro uso e guarda o token no `expo-secure-store`. O app manda o token como `Authorization: Bearer` (plugin `bearer` do Better Auth). Todas as rotas abaixo, menos as do próprio Better Auth, exigem sessão.
- Cada sessão tem um **`Dispositivo`** com `papel`: `idoso` ou `responsavel`, criado na escolha do modo (`POST /dispositivos { papel }`). *(Decisão de Claude: o responsável também é anônimo nesta rodada; login de verdade fica para depois.)*

### Modelo de dados (Prisma)

Além das tabelas do Better Auth:

- **`Dispositivo`**: `id`, `usuarioId` (Better Auth, único), `papel`, `estado` (JSON: `{ telaInicial, triagem, avisar, encerrar }`), `regraAtual` (`avisar`|`bloquear`, a regra que o celular informa estar valendo), `versaoBase` (int), `vistoEm` (data da última sincronização), `tokenPush` (texto, sempre vazio nesta rodada), `criadoEm`.
- **`Pareamento`**: `codigo` (6 dígitos), `idosoId`, `expiraEm` (10 min), `usadoEm`. Só um código ativo por idoso: pedir outro invalida o anterior.
- **`Acompanhamento`**: `responsavelId`, `idosoId`, `apelido` (como o responsável chama a pessoa, ex. "Mãe"), `criadoEm`. Único por par. Um idoso pode ter vários responsáveis; um responsável, vários idosos.
- **`Configuracao`**: `idosoId` (único), `versao` (int, começa em 1), `dados` (JSON validado por `ConfigIdoso`), `atualizadoEm`, `atualizadoPor` (responsável).
- **`Evento`**: `id` (UUID gerado **no celular**, chave primária), `idosoId`, `tipo`, `dados` (JSON), `ocorridoEm`, `recebidoEm`.

### Contrato (`packages/contratos`)

```ts
type EstadoProtecao = { telaInicial: boolean; triagem: boolean; avisar: boolean; encerrar: boolean };

type ConfigIdoso = {
  versao: number;
  regraLigacoes: 'avisar' | 'bloquear';
  numerosExtras: string[];                       // E.164; somam à base de golpistas
  funcoes: ('ligar' | 'mensagens' | 'video' | 'fotos' | 'camera')[];  // lista fechada, até 6
  contatos: { id: string; nome: string; parentesco: string; telefone: string;
              cor: 'ligar' | 'mensagens' | 'video' | 'fotos' | 'camera'; ajuda: boolean }[];  // até 5
};

type Evento =
  | { id: string; tipo: 'ligacao_avisada';   ocorridoEm: string; dados: { tipoGolpe: TipoGolpe } }
  | { id: string; tipo: 'ligacao_bloqueada'; ocorridoEm: string; dados: { tipoGolpe: TipoGolpe } }
  | { id: string; tipo: 'alerta_respondido'; ocorridoEm: string; dados: { eventoId: string; resposta: 'nao_atender' | 'atender' } }
  | { id: string; tipo: 'mensagem_conferida'; ocorridoEm: string; dados: { veredito: Veredito; tipoGolpe?: TipoGolpe } }  // reservado (#2)
  | { id: string; tipo: 'pedido_ajuda';      ocorridoEm: string; dados: { contatoId: string } };                       // reservado (#3)
```

`TipoGolpe` usa as 7 strings que já existem no módulo Kotlin. Nenhum evento leva número de telefone, texto de mensagem ou nome de contato do aparelho.

**Configuração padrão** de um idoso recém-pareado: `regraLigacoes` = a regra enviada em `POST /pareamentos`, `numerosExtras` vazio, `funcoes` = `['ligar','mensagens','fotos','camera']`, `contatos` vazio. *(Decisão de Claude; a #3 pode mudar o padrão.)*

O formato de `funcoes` e `contatos` é uma **proposta a combinar com a Ingridy (#3)**. Se mudar, muda só aqui e na tela de ajuste.

### Rotas da API

**Do celular do idoso**
- `POST /pareamentos` `{ regra }` → `{ codigo, expiraEm }`. Novo código, invalida o anterior. `regra` é a regra que o celular tem agora; a configuração versão 1 nasce com ela.
- `GET /pareamentos/atual` → `{ pareado: boolean, responsaveis: { apelido }[] }`. A tela do código consulta a cada 3 s para saber quando o familiar digitou.
- `POST /sincronizar` `{ estado, regraAtual, versaoBase, versaoConfig, eventos: Evento[] }` → `{ eventosRecebidos: string[], config: ConfigIdoso | null }`. Atualiza `estado`, `regraAtual`, `versaoBase` e `vistoEm`; grava os eventos ignorando ids repetidos; devolve a configuração só se `versao` > `versaoConfig`.

**Do celular do responsável**
- `POST /pareamentos/:codigo/aceitar` `{ apelido }` → `{ idosoId }`. Erros com texto simples: código errado, vencido ou já usado.
- `GET /acompanhados` → `[{ idosoId, apelido, vistoEm, estado, golpesHoje }]` (Painel).
- `GET /acompanhados/:idosoId` → o item acima + `versaoBase` + os eventos de hoje (Celular da Maria).
- `GET /acompanhados/:idosoId/eventos?antes=<data>&limite=50` → eventos, mais novos primeiro (O que aconteceu).
- `GET /acompanhados/:idosoId/config` → `ConfigIdoso`.
- `PUT /acompanhados/:idosoId/config` `ConfigIdoso` sem `versao` → grava com `versao + 1`.
- `DELETE /acompanhados/:idosoId` → desfaz o acompanhamento (sem tela nesta rodada).

Toda rota `/acompanhados/:idosoId…` confere que existe `Acompanhamento` entre o responsável da sessão e esse idoso; senão, 404.

### Preparado para o push

- `Dispositivo.tokenPush` existe e fica vazio.
- A API tem um único ponto chamado depois de gravar uma configuração (`aoMudarConfig(idosoId)`) e depois de receber eventos (`aoReceberEventos(idosoId, eventos)`). Nesta rodada não fazem nada. Na B, enviam o push.
- No app do idoso, toda sincronização passa por uma única função `sincronizar()`; o push vai só chamá-la.

### App: escolha do modo

- Nova tela `/modo` (mockup `Main.dc.html`), mostrada quando o modo ainda não foi escolhido. O modo fica guardado no aparelho e decide para onde `/` redireciona: `idoso` → fluxo atual (`/inicio`, primeira execução, alerta); `responsavel` → `/familia`.
- No modo responsável, a primeira execução do idoso (tela inicial, triagem, avisos, desligar) **não aparece**, e "voltar" funciona normalmente.
- O filtro `HOME` continua no manifesto: no celular do responsável o app só aparece como opção de tela inicial, e ninguém escolhe.
- Trocar de modo depois: só pelo painel de demo (toque longo no relógio, modo idoso) e por uma opção discreta no painel do responsável. *(Decisão de Claude.)*

### App: lado do idoso

- **Parear** (decisão de Claude, seguindo o texto do mockup do responsável): ao escolher "Este celular é de quem vou proteger" em `/modo`, abre `/parear` (mockup `ParearIdoso.dc.html`, escala completa do Launcher Sênior), com um botão secundário "Fazer isso depois"; em seguida vem a primeira execução atual (permissões). Sem internet, a tela diz "Sem internet agora. Dá para fazer isso depois." e deixa seguir. O painel de demo ganha "Mostrar código para a família", que abre a mesma tela para parear depois ou de novo. A tela pede o código, mostra os 6 números, consulta `GET /pareamentos/atual` e, quando o familiar digita, mostra "Pronto! {apelido} acompanha você" e volta ao início.
- **Sincronizar** (`src/sincronizacao.ts`): `sincronizar()` lê o estado (`estadoPermissoes()` que já existe), a versão da base, a versão da configuração guardada e os eventos pendentes; chama `POST /sincronizar`; confirma os eventos recebidos; aplica a configuração nova. Roda ao abrir, ao voltar para a frente (`AppState`) e a cada 60 s com o app na frente; só depois de pareado. Erro de rede: tenta na próxima vez, sem mostrar nada ao idoso.
- **Regra controlada pela família** (decisão de Claude): depois de pareado, o painel de demo não troca mais a regra; mostra "Quem muda é a família". Assim a regra do aparelho e a do servidor não divergem. O celular manda `regraAtual` em toda sincronização, e a tela do responsável mostra essa regra (a que está valendo de fato) e, se diferente da gravada, "Ainda não chegou ao celular dela".
- **Aplicar a configuração**: `definirRegra(regraLigacoes)`; `gravarExtras(numerosExtras)` (nova, abaixo); o JSON inteiro fica guardado no aparelho com a versão, para a #3 ler.
- **Alerta respondido**: o deep link do alerta ganha `&evento=<id>`. Ao tocar "Não atender" ou "Atender mesmo assim", a tela do alerta enfileira `alerta_respondido`. Assim o familiar vê "ela não atendeu".

### Módulo Kotlin (`protecao-android`)

- **Fila de eventos**: `TriagemService`, ao decidir `Avisar` ou `Bloquear`, acrescenta um evento (`id` UUID, `tipo`, `tipoGolpe`, `ocorridoEm`) a uma lista JSON em SharedPreferences (arquivo próprio, gravação com `commit()`), com no máximo 200 itens (descarta os mais antigos). Falha ao gravar o evento nunca muda a resposta da ligação. O id do evento `Avisar` vai no deep link do alerta.
- **Novas funções para o JS**: `eventosPendentes(): Evento[]`, `confirmarEventos(ids: string[])`, `gravarExtras(numeros: string[])`, `enfileirarEvento(evento)` (usado pela tela do alerta).
- **Números extras** ficam numa chave própria de `BaseLocal` (`extras`), separada de `numeros` (que a #4 vai usar para a base baixada) e de `teste`. `numeros()` passa a ser embutida ∪ numeros ∪ extras ∪ teste. Os extras entram com tipo `outro`.
- Testes JVM: fila (acrescenta, limita a 200, confirma, JSON inválido vira lista vazia) e extras (união, normalização, substituição).

### App: lado do responsável

Rotas e telas, seguindo os mockups em `docs/design/familia/`:

| Rota | Mockup |
|---|---|
| `/familia/parear` | `ParearResponsavel.dc.html` |
| `/familia` | `Painel.dc.html` |
| `/familia/[idosoId]` | `Idoso.dc.html` |
| `/familia/[idosoId]/atividade` | `Atividade.dc.html` |
| `/familia/[idosoId]/funcoes` | `AjusteTelaInicial.dc.html` |
| `/familia/[idosoId]/contatos` | `AjusteContatos.dc.html` |
| `/familia/[idosoId]/ligacoes` | `AjusteLigacoes.dc.html` |

- `/familia` sem nenhum acompanhado leva direto a `/familia/parear`.
- **Estados no painel** (decisão de Claude):
  - "Protegida" quando `triagem` e `avisar` estão ligados e o celular foi visto há menos de 2 h.
  - "Aviso de golpe desligado" quando `triagem` ou `avisar` está desligado.
  - "Celular sem sinal há {tempo}" quando foi visto há mais de 2 h (o estado pode estar velho).
  - Item pendente no detalhe para cada permissão desligada, com uma frase de como resolver no celular dela.
- "Visto há" = `vistoEm`, por extenso ("há 5 min", "há 2 dias").
- O item "Lista de golpistas atualizada hoje" do mockup **fica fora** até a #4 existir: hoje não há data da base para mostrar. *(Decisão de Claude.)*
- O nome mostrado é sempre o `apelido`. Onde o mockup diz "Celular da Maria", fica o apelido.
- Tela de ajuste: edita uma cópia local e só grava ao tocar "Mandar para o celular dela" (`PUT …/config`). Texto abaixo: "Muda na próxima vez que o celular dela estiver na internet".
- Sem internet no responsável: mostra o último dado carregado com "Sem internet. Mostrando o que veio às {hora}." e não deixa gravar ajustes.

### Tema do modo responsável

- Novo arquivo `apps/mobile/src/temaSenior.ts` com os tokens do Launcher Sênior (`docs/design/launcher-senior-tokens.json`) e a **escala do responsável**: texto 15/17/18/20/28 px, alvos de 48 px (mínimo), 52 px (secundário) e 56 px (principal), cantos 16 e 22 px.
- **Duas cores a mais** (ainda não estão no design system; levar à Ingridy): atenção `#8A5A00` sobre `#FDF0D5` (golpe e pendências; o vermelho `sos` fica reservado) e protegido `#17603A` sobre `#E3F1E8`. Ambas passam 4.5:1.
- Fonte Atkinson Hyperlegible carregada pelo app (pesos 400 e 700). Só tema claro.
- As telas do **idoso** continuam no tema atual (`src/theme.ts`) até a #3 migrar. A nova tela `/parear` do idoso já usa `temaSenior.ts` na escala completa.

### Como o app acha a API

`EXPO_PUBLIC_API_URL` no build. Na demo: IP da máquina na rede local ou túnel. `apps/api/.env` (fora do git) guarda `DATABASE_URL` e `BETTER_AUTH_SECRET`; o repositório traz `apps/api/.env.example`.

## Ordem e cortes

Ordem de construção (aprovada pelo Luiz). Os passos 1 a 4 fecham o critério de pronto; se o prazo apertar, corta-se de baixo para cima.

1. `apps/api` (NestJS + Prisma + Better Auth + docker-compose), `packages/contratos`, pareamento e sincronização, com testes das rotas.
2. Fila de eventos no Kotlin, números extras, `alerta_respondido` e `sincronizar()` no idoso.
3. Telas do responsável: escolha do modo, parear, painel, detalhe e "O que aconteceu".
4. Ajuste da regra das ligações e dos números extras.
5. Tema Sênior com a fonte Atkinson (`temaSenior.ts`). Se cair, as telas novas usam o tema atual.
6. Ajustes de funções e contatos (só ficam guardados para a #3). Primeiro a cair.

## Coordenação com o time

- **Esqueleto de `apps/api`**: a #2 e a #4 também precisam dele. Esta spec o cria (NestJS + Prisma + Better Auth + docker-compose). Combinar com o João e o Pedro para que eles acrescentem módulos em vez de criar outro.
- **Formato de `funcoes` e `contatos`**: proposta desta spec; combinar com a Ingridy (#3).
- **Chaves de `BaseLocal`**: `numeros` fica para a base baixada da #4; os extras da #5 usam `extras`. Avisar o Pedro.
- **Duas cores novas** no Launcher Sênior: levar à Ingridy.

## Deixado para quem constrói

- Versões das bibliotecas (consultar a documentação atual: NestJS, Prisma, Better Auth, plugin Expo do Better Auth, expo-secure-store, fonte Atkinson no Expo).
- Como montar o Better Auth no Nest (adaptador da comunidade ou handler manual).
- Onde guardar no aparelho o modo e a configuração recebida (AsyncStorage, SecureStore ou SharedPreferences pelo módulo), desde que sobreviva a reiniciar o app.
- Como gerar o código de 6 dígitos sem colisão entre códigos ativos.
- Estrutura interna dos módulos Nest e das pastas do app.
- Testes: TDD nas rotas da API (contra um Postgres de teste) e nos schemas de `contratos`; testes de tela no app como nas telas atuais; JVM no Kotlin; roteiro manual em dois celulares para o critério de pronto, acrescentado a `docs/roteiro-teste-aparelho.md`.
