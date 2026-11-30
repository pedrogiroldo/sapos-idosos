import { router } from 'expo-router';
import { Lock, RefreshCw, Wifi as IconeWifi, WifiHigh, WifiLow, WifiOff } from 'lucide-react-native';
import { useCallback, useContext, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { procurarRedes, type RedeWifi } from '../modules/protecao-android';
import { Botao } from '../src/componentes/Botao';
import { Voltar } from '../src/componentes/Voltar';
import { pedirPermissaoWifi } from '../src/permissaoWifi';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;

type Estado = 'procurando' | 'lista' | 'nenhuma' | 'semPermissao';

const FORCA = { 1: 'Sinal fraco', 2: 'Sinal médio', 3: 'Sinal forte' } as const;
const ICONE = { 1: WifiLow, 2: WifiHigh, 3: IconeWifi } as const;

const detalhe = (r: RedeWifi) =>
  `${FORCA[r.nivel]} · ${r.atual ? 'Ligado nesta' : r.comSenha ? 'Com senha' : 'Sem senha'}`;

export default function Wifi() {
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 8;
  const [estado, setEstado] = useState<Estado>('procurando');
  const [redes, setRedes] = useState<RedeWifi[]>([]);

  const procurar = useCallback(async () => {
    setEstado('procurando');
    if (!(await pedirPermissaoWifi())) return setEstado('semPermissao');
    try {
      const achadas = await procurarRedes();
      // A atual sempre primeiro, depois do sinal mais forte para o mais fraco.
      const ordem = [...achadas].sort((a, b) => Number(b.atual) - Number(a.atual) || b.nivel - a.nivel);
      setRedes(ordem);
      setEstado(ordem.length ? 'lista' : 'nenhuma');
    } catch {
      setEstado('semPermissao');
    }
  }, []);

  useEffect(() => {
    procurar();
  }, [procurar]);

  const escolher = (r: RedeWifi) =>
    r.comSenha
      ? router.push({ pathname: '/wifi-senha', params: { nome: r.nome } })
      : router.push({ pathname: '/wifi-confirmar', params: { nome: r.nome, senha: '' } });

  return (
    <View style={[styles.tela, { paddingTop: topo }]}>
      <Voltar />
      <View>
        <Text style={[texto.title, { color: cor.ink }]}>Escolha a internet</Text>
        <Text style={[texto.caption, { color: cor.inkMuted }]}>Toque no nome da internet da sua casa.</Text>
      </View>

      {estado === 'lista' ? (
        <View style={styles.lista}>
          {redes.map((r) => {
            const Sinal = ICONE[r.nivel];
            return (
              <Pressable
                key={r.nome}
                accessibilityRole="button"
                accessibilityLabel={`${r.nome}, ${detalhe(r)}`}
                onPress={() => escolher(r)}
                style={styles.rede}
              >
                <Sinal size={48} color={cor.ink} strokeWidth={2.4} />
                <View style={styles.flex}>
                  <Text testID="nome-rede" numberOfLines={1} style={[texto.label, { color: cor.ink }]}>
                    {r.nome}
                  </Text>
                  <Text style={[texto.caption, { color: cor.inkMuted }]}>{detalhe(r)}</Text>
                </View>
                {r.comSenha ? <Lock size={30} color={cor.inkMuted} strokeWidth={2.4} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={styles.aviso}>
          {estado === 'procurando' ? (
            <>
              <IconeWifi size={96} color={cor.ink} strokeWidth={2} />
              <Text style={[texto.action, styles.centro, { color: cor.ink }]}>Procurando internet por perto…</Text>
              <Text style={[texto.body, styles.centro, { color: cor.inkMuted }]}>Isso leva alguns segundos.</Text>
            </>
          ) : (
            <>
              <WifiOff size={96} color={cor.ink} strokeWidth={2} />
              <Text style={[texto.action, styles.centro, { color: cor.ink }]}>
                {estado === 'nenhuma'
                  ? 'Não achamos nenhuma internet'
                  : 'Peça para alguém da família ligar a localização deste celular'}
              </Text>
              {estado === 'nenhuma' ? (
                <Text style={[texto.body, styles.centro, { color: cor.inkMuted }]}>
                  Chegue mais perto do aparelho da internet e procure de novo.
                </Text>
              ) : null}
            </>
          )}
        </View>
      )}

      <View style={styles.flex} />
      {estado === 'procurando' ? null : (
        <Botao rotulo="Procurar de novo" variante="contorno" Icone={RefreshCw} onPress={procurar} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: cor.surface,
    paddingHorizontal: espaco[4],
    paddingBottom: espaco[5],
    gap: espaco[3],
  },
  flex: { flex: 1 },
  lista: { gap: espaco[3] },
  rede: {
    minHeight: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco[3],
    padding: espaco[3],
    borderRadius: raio.lg,
    borderWidth: 2,
    borderColor: cor.border,
    backgroundColor: cor.surfaceRaised,
  },
  aviso: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: espaco[4] },
  centro: { textAlign: 'center' },
});
