import { router, useLocalSearchParams } from 'expo-router';
import { Phone, User } from 'lucide-react-native';
import { useContext, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { cancelarAvisoPerdidas, ehTelefonePadrao } from '../modules/protecao-android';
import { acharContato, corDoContato, inicial, useContatos } from '../src/contatos';
import { ligar } from '../src/ligar';
import { senior } from '../src/temaSenior';
import { formatarDigitando } from '../src/textos';

const { cor, texto, espaco, raio, tamanho } = senior;

export default function Ligar() {
  const { numero: parametro } = useLocalSearchParams<{ numero?: string }>();
  const bruto = Array.isArray(parametro) ? (parametro[0] ?? '') : (parametro ?? '');
  const lista = useContatos();
  // Sem provider (testes) não há recuo; no app o expo-router fornece.
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 8;

  const [chamando, setChamando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  // Trava síncrona: dois toques rápidos chegam antes de o estado atualizar.
  const jaToquei = useRef(false);

  const contato = acharContato(lista, bruto);
  // A normalização só serve para achar o contato; 0800/0300 etc. não podem virar "celular".
  const aLigar = contato ? contato.numero : bruto;
  const digitos = aLigar.replace(/[^\d*#+]/g, '');
  const bonito = formatarDigitando(contato ? digitos.replace(/^\+55/, '') : digitos.startsWith('0') ? '' : digitos) || digitos;
  const semNumero = bruto.replace(/[^\d*#+]/g, '') === '';

  // Abrir a confirmação (pelo aviso ou pelo app) tira o aviso de ligação perdida.
  // Falhar aqui nunca pode impedir a tela de abrir.
  useEffect(() => {
    try {
      cancelarAvisoPerdidas();
    } catch {
      // Sem o módulo nativo (ou erro nele): o aviso só fica até a pessoa tocar nele.
    }
  }, []);

  useEffect(() => {
    if (semNumero) router.back();
  }, [semNumero]);

  async function confirmar() {
    if (jaToquei.current) return;
    jaToquei.current = true;
    setFalhou(false);
    // Como Telefone padrão, a tela nativa da chamada assume: não mostra "Chamando…" aqui.
    const nativa = ehTelefonePadrao();
    if (!nativa) setChamando(true);
    try {
      await ligar(aLigar);
      if (nativa) router.dismissTo('/contatos');
    } catch {
      // O discador do sistema falhou: volta à confirmação para tentar de novo,
      // em vez de fingir que está chamando.
      jaToquei.current = false;
      setChamando(false);
      setFalhou(true);
    }
  }

  const nomeOuNumero = contato ? contato.nome : bonito;
  const linha = contato
    ? contato.relacao
      ? `${contato.relacao} · ${bonito}`
      : bonito
    : 'Não está nos seus contatos';

  if (semNumero) return <View style={styles.tela} />;

  return (
    <View style={[styles.tela, { paddingTop: topo }]}>
      <View style={styles.centro}>
        <View style={[styles.avatar, { backgroundColor: contato ? corDoContato(contato.id) : cor.fnCamera }]}>
          {contato ? (
            <Text style={[styles.inicial, { color: cor.inkInverse }]}>{inicial(contato.nome)}</Text>
          ) : (
            <User size={96} color={cor.inkInverse} strokeWidth={2.2} />
          )}
        </View>
        <Text
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          style={[texto.display, styles.centrado, { color: cor.ink }]}
        >
          {chamando ? `Chamando ${contato ? `a ${contato.nome}` : bonito}…` : `Ligar para ${nomeOuNumero}?`}
        </Text>
        {chamando ? null : (
          <Text style={[texto.body, styles.centrado, { color: cor.inkMuted }]}>{linha}</Text>
        )}
        {falhou && !chamando ? (
          <Text style={[texto.body, styles.centrado, { color: cor.ink }]}>Não deu para ligar. Tente de novo.</Text>
        ) : null}
      </View>

      {chamando ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.dismissTo('/contatos')}
          style={[styles.botao, styles.contorno, { height: tamanho.alvoPrincipal }]}
        >
          <Text style={[texto.action, { color: cor.ink }]}>Voltar aos contatos</Text>
        </Pressable>
      ) : (
        <View style={styles.botoes}>
          <Pressable
            accessibilityRole="button"
            onPress={confirmar}
            style={[styles.botao, styles.sim]}
          >
            <Phone size={40} color={cor.inkInverse} strokeWidth={2.4} />
            <Text style={[texto.action, { color: cor.inkInverse }]}>Sim, ligar</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.back()}
            style={[styles.botao, styles.contorno, { height: tamanho.alvoPrincipal }]}
          >
            <Text style={[texto.action, { color: cor.ink }]}>Não, voltar</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: cor.surface,
    paddingHorizontal: espaco[5],
    paddingBottom: espaco[5],
    gap: espaco[3],
  },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: espaco[3] },
  centrado: { textAlign: 'center' },
  avatar: {
    width: 168,
    height: 168,
    borderRadius: raio.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inicial: { fontFamily: texto.display.fontFamily, fontSize: 88, lineHeight: 96 },
  botoes: { gap: espaco[3] },
  botao: {
    borderRadius: raio.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco[3],
  },
  sim: { height: 112, backgroundColor: cor.fnLigar },
  contorno: { borderWidth: 3, borderColor: cor.ink },
});
