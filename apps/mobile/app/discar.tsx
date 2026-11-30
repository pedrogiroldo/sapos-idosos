import { router, useLocalSearchParams } from 'expo-router';
import { Delete, Phone } from 'lucide-react-native';
import { useContext, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { Voltar } from '../src/componentes/Voltar';
import { acharContato, useContatos } from '../src/contatos';
import { formatarDigitando, podeLigar } from '../src/textos';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;

const MAX = 15;
const TECLA = 72;
const BOLD = texto.title.fontFamily;

const LINHAS: { t: string; letras?: string }[][] = [
  [{ t: '1' }, { t: '2', letras: 'ABC' }, { t: '3', letras: 'DEF' }],
  [{ t: '4', letras: 'GHI' }, { t: '5', letras: 'JKL' }, { t: '6', letras: 'MNO' }],
  [{ t: '7', letras: 'PQRS' }, { t: '8', letras: 'TUV' }, { t: '9', letras: 'WXYZ' }],
  [{ t: '*' }, { t: '0' }, { t: '#' }],
];

export default function Discar() {
  const lista = useContatos();
  // Vindo de DIAL com tel:, o número chega pela rota e entra como já digitado.
  const { numero: inicial } = useLocalSearchParams<{ numero?: string }>();
  const [digitos, setDigitos] = useState<string>(() => {
    const bruto = Array.isArray(inicial) ? (inicial[0] ?? '') : (inicial ?? '');
    return bruto.replace(/[^\d*#+]/g, '').slice(0, MAX);
  });
  // Sem provider (testes) não há recuo; no app o expo-router fornece.
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 8;

  const vazio = digitos.length === 0;
  const pode = podeLigar(digitos);
  const contato = vazio ? undefined : acharContato(lista, digitos);

  const tocar = (t: string) => setDigitos((d) => (d.length >= MAX ? d : d + t));
  const apagar = () => setDigitos((d) => d.slice(0, -1));

  return (
    <View style={[styles.tela, { paddingTop: topo }]}>
      <Voltar />
      <View testID="discar-conteudo" style={styles.conteudo}>

        <View style={styles.linhaNumero}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={[
              styles.numero,
              vazio ? { fontSize: 26, color: cor.inkMuted } : { fontSize: 30, color: cor.ink },
            ]}
          >
            {vazio ? 'Digite o número' : formatarDigitando(digitos)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Apagar"
            accessibilityState={{ disabled: vazio }}
            disabled={vazio}
            onPress={apagar}
            style={[styles.apagar, { borderColor: vazio ? cor.desabilitado : cor.ink }]}
          >
            <Delete size={28} color={vazio ? cor.desabilitado : cor.ink} strokeWidth={2.4} />
            <Text
              style={[texto.caption, styles.apagarTexto, { color: vazio ? cor.desabilitado : cor.ink }]}
            >
              Apagar
            </Text>
          </Pressable>
        </View>

        <Text numberOfLines={1} style={[styles.contato, { color: cor.fnLigar }]}>
          {contato ? `É a ${contato.nome}` : ' '}
        </Text>

        <View style={styles.grade}>
          {LINHAS.map((linha, i) => (
            <View key={i} style={styles.linha}>
              {linha.map(({ t, letras }) => (
                <Pressable
                  key={t}
                  accessibilityRole="button"
                  accessibilityLabel={t}
                  onPress={() => tocar(t)}
                  style={styles.tecla}
                >
                  <Text style={styles.digito}>{t}</Text>
                  {letras ? <Text style={styles.letras}>{letras}</Text> : null}
                </Pressable>
              ))}
            </View>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ligar"
          accessibilityState={{ disabled: !pode }}
          disabled={!pode}
          onPress={() => router.push({ pathname: '/ligar', params: { numero: digitos } })}
          style={styles.ligar}
        >
          <View style={[styles.ligarCirculo, { backgroundColor: pode ? cor.fnLigar : cor.border }]}>
            <Phone size={40} color={pode ? cor.inkInverse : cor.desabilitado} strokeWidth={2.4} />
          </View>
          <Text style={[styles.ligarTexto, { color: pode ? cor.ink : cor.desabilitado }]}>Ligar</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: cor.surface,
    paddingHorizontal: espaco[5],
    paddingBottom: 16,
    gap: 6,
  },
  // Número, teclado e Ligar no meio da altura abaixo do Voltar (antes ficavam colados em cima).
  conteudo: { flex: 1, justifyContent: 'center', gap: 6 },
  linhaNumero: { flexDirection: 'row', alignItems: 'center', gap: espaco[3] },
  numero: { flex: 1, textAlign: 'center', fontFamily: BOLD },
  apagar: {
    width: 76,
    height: 76,
    borderRadius: raio.lg,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  apagarTexto: { fontFamily: BOLD },
  contato: { fontFamily: BOLD, fontSize: 22, lineHeight: 26, textAlign: 'center' },
  grade: { alignItems: 'center', gap: espaco[2] },
  linha: { flexDirection: 'row', gap: 24 },
  tecla: {
    width: TECLA,
    height: TECLA,
    borderRadius: raio.full,
    backgroundColor: cor.surfaceRaised,
    borderWidth: 2,
    borderColor: cor.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digito: { fontFamily: BOLD, fontSize: 38, lineHeight: 40, color: cor.ink },
  letras: { fontFamily: texto.caption.fontFamily, fontSize: 18, lineHeight: 18, color: cor.inkMuted },
  ligar: { alignItems: 'center', gap: 2 },
  ligarCirculo: {
    width: 80,
    height: 80,
    borderRadius: raio.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ligarTexto: { fontFamily: BOLD, fontSize: 18, lineHeight: 22 },
});
