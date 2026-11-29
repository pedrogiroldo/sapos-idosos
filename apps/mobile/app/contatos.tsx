import { router } from 'expo-router';
import { Phone } from 'lucide-react-native';
import { useContext } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { Voltar } from '../src/componentes/Voltar';
import { corDoContato, inicial, useContatos } from '../src/contatos';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio, tamanho } = senior;

export default function Contatos() {
  const lista = useContatos();
  // Sem provider (testes) não há recuo; no app o expo-router fornece.
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 8;

  return (
    <View style={[styles.tela, { paddingTop: topo }]}>
      <View style={styles.cabecalho}>
        <Voltar />
        <Text style={[texto.title, { color: cor.ink }]}>Ligar para</Text>
      </View>

      <View style={styles.lista}>
        {lista.length === 0 ? (
          <View style={styles.vazio}>
            <Text style={[texto.title, { color: cor.ink }]}>Ainda não tem ninguém aqui</Text>
            <Text style={[texto.body, { color: cor.inkMuted }]}>
              Peça para alguém da família colocar os contatos.
            </Text>
          </View>
        ) : (
          lista.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={`Ligar para ${c.nome}`}
              onPress={() => router.push({ pathname: '/ligar', params: { numero: c.numero } })}
              style={styles.cartao}
            >
              <View style={[styles.avatar, { backgroundColor: corDoContato(c.id) }]}>
                <Text style={[texto.title, { color: cor.inkInverse }]}>{inicial(c.nome)}</Text>
              </View>
              <View style={styles.cartaoTexto}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                  style={[texto.label, { color: cor.ink }]}
                >
                  {c.nome}
                </Text>
                {c.relacao ? (
                  <Text numberOfLines={1} style={[texto.caption, styles.relacao, { color: cor.inkMuted }]}>
                    {c.relacao}
                  </Text>
                ) : null}
              </View>
              <View style={styles.telefone}>
                <Phone size={36} color={cor.inkInverse} strokeWidth={2.4} />
              </View>
            </Pressable>
          ))
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/discar')}
        style={styles.discar}
      >
        <Text style={[texto.action, { color: cor.ink }]}>Discar um número</Text>
      </Pressable>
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
  cabecalho: { gap: espaco[3] },
  lista: { flex: 1, gap: espaco[2] },
  vazio: { flex: 1, justifyContent: 'center', gap: espaco[3] },
  cartao: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco[3],
    backgroundColor: cor.surfaceRaised,
    borderWidth: 2,
    borderColor: cor.border,
    borderRadius: raio.lg,
    paddingHorizontal: espaco[3],
    paddingVertical: 4,
  },
  avatar: {
    width: tamanho.avatar,
    height: tamanho.avatar,
    borderRadius: raio.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartaoTexto: { flex: 1 },
  relacao: { fontSize: 20 },
  telefone: {
    width: 72,
    height: 72,
    borderRadius: raio.full,
    backgroundColor: cor.fnLigar,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discar: {
    height: tamanho.alvoMin,
    borderRadius: raio.full,
    borderWidth: 3,
    borderColor: cor.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
