# Internet do chip: design

Data: 30/11/2026. Mockup aprovado no canvas, artboard `5a · Internet: Wi-Fi e internet do chip`.

## Por quê

O idoso precisa ligar ou desligar os dados móveis sem sair das telas do app. Com o vigia ligado,
ele não chega às Configurações do Android.

## O que é

- Tocar em **Internet** na faixa do início (com ou sem internet) abre a tela nova **Internet**.
- A tela "Meu celular" deixa de existir (pedido da Ingridy). Na faixa, a bateria só mostra e não
  abre nada, e a lanterna continua acendendo no toque. O cartão de sinal some junto.
- A tela tem, de cima para baixo:
  - Voltar;
  - o título;
  - uma frase de resumo: "pelo Wi-Fi", "pelo chip" ou "sem internet";
  - o botão **Wi-Fi**: mostra a rede ligada e abre "Escolha a internet";
  - o botão **Internet do chip**: mostra a etiqueta Ligada ou Desligada e, no toque, abre a
    janelinha "Internet" do Android (`Settings.Panel.ACTION_INTERNET_CONNECTIVITY`), com a chave
    Dados móveis. Ao voltar, a tela lê o estado de novo.
- Fica fora: o aviso de pacote de dados no pé da tela, que a Ingridy tirou do mockup.

## Restrições

- **O app não liga nem desliga os dados sozinho.** Só os apps do sistema podem fazer isso
  (`MODIFY_PHONE_STATE`).
- **Leitura do estado:** pelo `TelephonyManager.isDataEnabled`, com `READ_PHONE_STATE`, que o app
  já pede. Sem chip pronto, o cartão mostra "Sem chip no celular" e não abre nada.
- **Vigia:** a janelinha é do pacote de Configurações. O vigia a libera pela mesma janela de 2
  minutos usada em "Salvar esta rede?" (`janelaWifiLiberada`). A janela se fecha quando o app recebe
  o resultado.

## Abordagens consideradas

1. **Tela nossa com Wi-Fi e chip, abrindo a janelinha do Android (escolhida).** A pessoa decide no
   visual do launcher e só vê a tela do Android no último passo.
2. **Abrir a janelinha do Android direto ao tocar em Internet.** É mais simples, mas o idoso cai
   numa tela do Android, com letra pequena e várias opções.

## Decisões do Claude

- **Se a janelinha não abrir:** a tela "Não deu para abrir" aparece com "a internet do chip".
- **Código do pedido:** 7304.
- **`janelaWifiLiberada`:** mantém o nome e ganha um comentário dizendo que vale para as duas
  janelas.
