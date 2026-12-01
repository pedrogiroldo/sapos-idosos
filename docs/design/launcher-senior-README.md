# Launcher Sênior

Design system de um launcher Android para idosos: uma tela inicial fixa, com poucas funções, que outra pessoa (o cuidador) configura. Tudo aqui parte de um princípio: **quem usa não deve precisar aprender nada.**

## Para quem é

- Pessoas com 65+ anos, muitas com baixa visão, tremor nas mãos ou pouca familiaridade com smartphone.
- O idoso **usa**; o cuidador (filho, filha, cuidador profissional) **configura**: contatos e contatos de emergência. Configuração nunca aparece na interface do idoso.

## Princípios

1. **Menos é a funcionalidade.** No máximo 6 blocos de função na tela inicial, mais o SOS. O que não foi liberado pelo cuidador não existe.
2. **Nada muda de lugar.** A tela inicial tem layout fixo: sem reorganização automática, sem paginação, sem pop-ups no meio. A memória espacial ("o verde de cima é ligar") é como o usuário se orienta.
3. **Só toques simples.** Nada de arrastar, deslizar entre páginas, pinçar ou toque longo, com uma exceção deliberada: o SOS pede para **segurar 3 segundos**, justamente para não disparar por acidente.
4. **Ícone + texto + cor, sempre juntos.** Nenhum desses três sinais aparece sozinho. A cor reforça e o texto confirma.
5. **Uma decisão por tela.** Chamada e SOS ocupam a tela inteira e oferecem no máximo duas ações: a principal (preenchida) e a alternativa (contorno).
6. **A família no circuito.** Um pedido de SOS avisa o cuidador na hora. Dizer isso na tela tranquiliza o idoso.

## Voz e texto

- Português simples, frases curtas, **verbo no imperativo ou no passado**: "Ligar", "Atender", "Recusar", "Cancelar".
- Sem jargão de celular: nada de "notificação", "app", "configurações", "deslize". Diga o que acontece: "Ana recebe um aviso".
- Nomes pelo jeito que o idoso chama a pessoa: "Ana · Filha", "Dra. Helena · Médica".
- Datas e horas por extenso: "Domingo, 29 de novembro" e não "29/11".

## Cor

- Fundo `surface` (off-white quente) e texto `ink`. Texto de apoio em `ink-muted`, nunca menor que 18px.
- **Cada função tem uma cor fixa**, usada no bloco da tela inicial e em toda tela daquela função: `fn-ligar`, `fn-mensagens`, `fn-video`, `fn-fotos`, `fn-camera`. Todas passam 4.5:1 com `ink-inverse` (branco) por cima. Elas também diferem em claridade, então quem tem daltonismo ainda distingue os blocos, e o texto sempre confirma.
- `fn-ligar` (verde) é também a cor de **toda confirmação positiva**, como Atender.
- `sos` (vermelho) é **reservado** para emergência e para Recusar chamada. Não use para erro de formulário nem para alerta comum.
- Telas de contexto ganham fundo tingido, para orientação imediata: `sos-surface` no SOS, `call-surface` (escuro) na chamada.

## Tipografia

- Uma família só: **Atkinson Hyperlegible** (Google Fonts, pesos 400 e 700). Foi criada pelo Braille Institute para baixa visão: formas como I/l/1 e O/0 são bem distintas.
- Escala: `clock` 72 · `display` 44 · `title` 34 · `action` 30 · `label` 26 · `body` 24 · `caption` 18. **Nada abaixo de 18px.**
- Rótulos e títulos em 700; texto corrido em 400. Sem itálico, sem caixa-alta.

```html
<link href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap" rel="stylesheet">
```

## Espaço, forma e alvos de toque

- Margem lateral `space-4` (20px); gaps entre blocos e botões `space-3` (14px).
- Cantos `radius-lg` (22px) em blocos, cartões e botões; `radius-full` em avatares e botões circulares.
- Alvos de toque: mínimo `target-min` (72px); ação principal `target-primary` (96px); blocos da tela inicial com no mínimo `tile-min` (124px) de altura.
- Ação principal: preenchida. Alternativa: fundo transparente com contorno `ink` de 3px. Nunca dois botões preenchidos lado a lado.
- Empilhe as ações na vertical, com a largura toda. Botões lado a lado aumentam o toque errado.

## Iconografia

- Ícones de traço (stroke 2–2.5px, cantos arredondados) em grade de 24, exibidos com 34–48px.
- Sempre com rótulo de texto ao lado ou abaixo. Ícone sozinho só no botão circular de ligar, e com `aria-label`.
- Metáforas literais: telefone, balão, câmera, foto. Nada de abstrato.
- Sem emoji.

## Componentes

| Componente | Uso |
| --- | --- |
| BlocoFuncao | Botão grande da tela inicial: cor da função, ícone e rótulo. |
| Botao | Ação de tela inteira: principal (preenchida), secundária (contorno) e perigo. |
| CartaoContato | Linha de contato com foto ou inicial, nome, parentesco e botão de ligar. |
| BotaoSOS | Faixa fixa na tela inicial e botão circular de "segure 3 s" na tela de SOS. |

## Acessibilidade

- Contraste: texto 4.5:1 no mínimo, conferido em cada par listado nos tokens.
- Sempre `<button>` ou `<a>` reais. Nunca um `div` clicável.
- Respeite o tamanho de fonte do sistema: a escala acima é o mínimo, não o teto.
- Feedback de toque visível (escurecer o botão) e vibração curta nas ações principais.
- Toque de chamada alto e com vibração.

## Tema

O sistema tem **um único tema, o claro**, e não terá modo escuro. É uma decisão de produto: a interface não muda de aparência nunca, nem à noite, para que o usuário sempre reconheça a tela. A única tela escura é a de chamada recebida (`call-surface`), e ela é escura por ser uma tela de contexto, não por ser um tema.

## Fora do escopo (ainda)

- O app do cuidador, que tem outro público e usará tamanhos comuns de interface.
