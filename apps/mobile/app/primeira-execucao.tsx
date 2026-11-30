import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { confirmarTotp, gerarSegredoTotp } from '../modules/protecao-android';

import { executarPasso, proximaPendente, usePermissoes, type Passo } from '../src/estadoPermissoes';
import { radius, size, space, type } from '../src/theme';
import { useTema } from '../src/useTema';

const PASSOS: Record<Passo, { frase: string; botao: string }> = {
  telaInicial: {
    frase: 'Este app vai ser a tela do seu celular. Toque no botão e escolha "App família".',
    botao: 'Usar como tela inicial',
  },
  triagem: {
    frase: 'Para avisar quando uma ligação for golpe, precisamos da sua permissão.',
    botao: 'Ativar aviso de golpe',
  },
  avisar: {
    frase: 'Para mostrar o aviso na tela quando o telefone tocar, permita os avisos.',
    botao: 'Permitir avisos',
  },
  leitorWhatsapp: {
    frase:
      'Para avisar quando uma mensagem do WhatsApp for golpe, o app precisa ver a tela do WhatsApp. Ele só olha o WhatsApp. As mensagens não saem do celular, a não ser as suspeitas, e mesmo essas vão sem CPF, telefone, cartão ou e-mail. Se aparecer um golpe, o app pausa o WhatsApp, o Facebook e o SMS até o responsável liberar.',
    botao: 'Ativar proteção do WhatsApp',
  },
  responsavel: {
    frase:
      'O responsável precisa ter o Google Authenticator instalado no celular dele. É com esse app que ele libera o WhatsApp, o Facebook e o SMS se aparecer um golpe. Ele é grátis, na Play Store e na App Store.',
    botao: 'Confirmar',
  },
  encerrar: {
    frase: 'Assim você pode desligar o golpista com um toque.',
    botao: 'Permitir desligar golpista',
  },
};

export default function PrimeiraExecucao() {
  const tema = useTema();
  const { estado, reler } = usePermissoes();

  if (!estado) return <View style={[styles.tela, { backgroundColor: tema.surfacePage }]} />;
  const passo = proximaPendente(estado);
  if (!passo) return <Redirect href="/inicio" />;

  const { frase, botao } = PASSOS[passo];
  if (passo === 'responsavel') {
    return <PassoResponsavel frase={frase} aoConcluir={reler} />;
  }
  const avancar = async () => {
    await executarPasso(passo);
    await reler();
  };

  return (
    <View style={[styles.tela, { backgroundColor: tema.surfacePage }]}>
      <View style={styles.texto}>
        <Text style={[type.pAlert, { color: tema.ink }]}>Vamos proteger seu celular</Text>
        <Text style={[type.pBody, { color: tema.ink }]}>{frase}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={avancar}
        style={[styles.botao, { backgroundColor: tema.brand }]}
      >
        <Text style={[type.pAction, { color: tema.onBrand }]}>{botao}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace('/inicio')}
        style={[styles.botao, styles.depois, { backgroundColor: tema.fill }]}
      >
        <Text style={[type.pAction, { color: tema.ink }]}>Fazer isso depois</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, padding: space[5], paddingTop: space[12], paddingBottom: space[8] },
  texto: { gap: space[4], marginBottom: 'auto' },
  depois: { marginTop: space[3] },
  aviso: { padding: space[4], borderRadius: radius.md },
  chave: { fontFamily: 'monospace', padding: space[4], borderRadius: radius.md, textAlign: 'center' },
  campo: { minHeight: size.targetProtected, borderRadius: radius.md, paddingHorizontal: space[4], letterSpacing: 8 },
  botao: {
    minHeight: size.targetProtected,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

const emGrupos = (chave: string) => chave.match(/.{1,4}/g)?.join(' ') ?? chave;

// Cadastro do responsável: a chave é digitada no Google Authenticator dele (sem QR code)
// e o primeiro código confirma. Depois de confirmada, a chave não aparece mais.
function PassoResponsavel({ frase, aoConcluir }: { frase: string; aoConcluir: () => Promise<void> }) {
  const tema = useTema();
  const [chave] = useState(gerarSegredoTotp);
  const [codigo, setCodigo] = useState('');
  const [errou, setErrou] = useState(false);

  const confirmar = async () => {
    if (confirmarTotp(codigo.trim())) {
      await aoConcluir();
      return;
    }
    setErrou(true);
    setCodigo('');
  };

  return (
    <View style={[styles.tela, { backgroundColor: tema.surfacePage }]}>
      <View style={styles.texto}>
        <Text style={[type.pAlert, { color: tema.ink }]}>Quem pode liberar o WhatsApp</Text>
        {/* O aviso vem antes de tudo: sem o Google Authenticator no celular do responsável, ninguém libera. */}
        <Text style={[type.pBody, styles.aviso, { color: tema.cautionInk, backgroundColor: tema.cautionSoft }]}>
          {frase}
        </Text>
        <Text style={[type.pBody, { color: tema.ink }]}>
          1. No celular do responsável, abra o Google Authenticator, toque em + e depois em Inserir chave de
          configuração.
        </Text>
        <Text style={[type.pBody, { color: tema.ink }]}>2. Digite a chave abaixo.</Text>
        <Text selectable style={[type.pAction, styles.chave, { color: tema.ink, backgroundColor: tema.surfaceCard }]}>
          {emGrupos(chave)}
        </Text>
        <Text style={[type.pBody, { color: tema.inkMuted }]}>Conta: App família</Text>
        <Text style={[type.pBody, { color: tema.inkMuted }]}>Tipo: baseada em tempo</Text>
        <Text style={[type.pBody, { color: tema.ink }]}>3. Digite aqui o código de 6 números que aparecer.</Text>
        <TextInput
          accessibilityLabel="Primeiro código de 6 números"
          value={codigo}
          onChangeText={setCodigo}
          keyboardType="number-pad"
          maxLength={6}
          style={[styles.campo, type.pAction, { color: tema.ink, backgroundColor: tema.surfaceCard }]}
        />
        {errou ? (
          <Text style={[type.pBody, { color: tema.dangerInk }]}>
            Esse código não bateu. Confira a chave e digite o código que aparece agora.
          </Text>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Confirmar"
        onPress={confirmar}
        style={[styles.botao, { backgroundColor: tema.brand }]}
      >
        <Text style={[type.pAction, { color: tema.onBrand }]}>Confirmar</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace('/inicio')}
        style={[styles.botao, styles.depois, { backgroundColor: tema.fill }]}
      >
        <Text style={[type.pAction, { color: tema.ink }]}>Fazer isso depois</Text>
      </Pressable>
    </View>
  );
}
