// Celular do idoso: mostra o código para a família digitar (mockup ParearIdoso.dc.html).
import type { PareamentoAtual } from '@sapos/contratos';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import { regra } from '../modules/protecao-android';
import { api, SemInternet } from '../src/api/cliente';
import { marcarPareado } from '../src/modo';
import { guardarDestravar } from '../src/sincronizacao';
import { useRecomecar } from '../src/recomecar';
import { alvo, canto, cores, espaco, textoIdoso } from '../src/temaFamilia';

const CONSULTA_MS = 3_000;
const PRONTO_MS = 3_000;

type Codigo = { codigo: string; expiraEm: string };
// O relógio do celular pode estar errado: a validade conta a partir de quando o código chegou.
type CodigoRecebido = Codigo & { venceEm: number };
const VALIDADE_MS = 10 * 60_000;
// O apelido é do responsável ("Só você vê esse nome"): a API não o manda ao idoso.
type Estado =
  | { tipo: 'carregando' }
  | { tipo: 'codigo'; codigo: CodigoRecebido }
  | { tipo: 'pronto' }
  | { tipo: 'falhou'; semInternet: boolean };

const emGrupos = (codigo: string) => `${codigo.slice(0, 3)} ${codigo.slice(3)}`;

export default function Parear() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' });
  const montado = useRef(true);
  // Na primeira vez (veio da escolha do modo), dá para voltar e escolher de novo. Depois, a tela
  // inicial do idoso não tem saída à vista (segurar o relógio abre a demonstração).
  const recomecar = useRecomecar();
  const primeira = useLocalSearchParams<{ primeira?: string }>().primeira === '1';
  useEffect(() => {
    if (!primeira) return;
    const assinatura = BackHandler.addEventListener('hardwareBackPress', () => {
      recomecar('modo');
      return true;
    });
    return () => assinatura.remove();
  }, [primeira]);

  const pedirCodigo = useCallback(async () => {
    try {
      const codigo = await api<Codigo>('/pareamentos', { metodo: 'POST', corpo: { regra: regra() } });
      if (montado.current) setEstado({ tipo: 'codigo', codigo: { ...codigo, venceEm: Date.now() + VALIDADE_MS } });
    } catch (e) {
      if (montado.current) setEstado({ tipo: 'falhou', semInternet: e instanceof SemInternet });
    }
  }, []);

  const tentarDeNovo = () => {
    setEstado({ tipo: 'carregando' });
    pedirCodigo();
  };

  useEffect(() => {
    montado.current = true;
    pedirCodigo();
    return () => {
      montado.current = false;
    };
  }, [pedirCodigo]);

  const codigo = estado.tipo === 'codigo' ? estado.codigo : null;
  useEffect(() => {
    if (!codigo) return;
    const consulta = setInterval(async () => {
      if (codigo.venceEm <= Date.now()) {
        clearInterval(consulta);
        pedirCodigo();
        return;
      }
      try {
        const atual = await api<PareamentoAtual>('/pareamentos/atual');
        if (!atual.pareado || !montado.current) return;
        clearInterval(consulta);
        guardarDestravar(atual.destravar);
        await marcarPareado();
        setEstado({ tipo: 'pronto' });
      } catch {
        // tenta de novo na próxima consulta
      }
    }, CONSULTA_MS);
    return () => clearInterval(consulta);
  }, [codigo, pedirCodigo]);

  useEffect(() => {
    if (estado.tipo !== 'pronto') return;
    const volta = setTimeout(() => router.replace('/inicio'), PRONTO_MS);
    return () => clearTimeout(volta);
  }, [estado.tipo]);

  if (estado.tipo === 'pronto') {
    return (
      <View style={styles.tela}>
        <Text style={[textoIdoso.titulo, styles.ink]}>Pronto! Sua família já acompanha você.</Text>
      </View>
    );
  }

  return (
    <View style={styles.tela}>
      {primeira ? (
        <Pressable accessibilityRole="button" onPress={() => recomecar('modo')} style={styles.voltar}>
          <ChevronLeft size={28} color={cores.ink} strokeWidth={2.4} />
          <Text style={[textoIdoso.acao, styles.ink]}>Voltar</Text>
        </Pressable>
      ) : null}
      <Text style={[textoIdoso.titulo, styles.ink]}>Mostre este número para quem cuida de você</Text>
      {estado.tipo === 'falhou' ? (
        <>
          <Text style={[textoIdoso.corpo, styles.ink]}>
            {estado.semInternet
              ? 'Sem internet agora. Ligue a internet para continuar.'
              : 'Não deu certo agora. Toque em Tentar de novo.'}
          </Text>
          <Pressable accessibilityRole="button" onPress={tentarDeNovo} style={styles.tentar}>
            <Text style={[textoIdoso.acao, styles.ink]}>Tentar de novo</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={[textoIdoso.corpo, styles.ink]}>Essa pessoa vai digitar o número no celular dela.</Text>
          <View style={styles.cartao}>
            <Text style={[textoIdoso.numero, styles.ink, styles.numero]}>
              {estado.tipo === 'codigo' ? emGrupos(estado.codigo.codigo) : ' '}
            </Text>
            <Text style={[textoIdoso.legenda, styles.muted]}>Vale por 10 minutos</Text>
          </View>
          <Text style={[textoIdoso.corpo, styles.ink]}>
            Depois, ela vai poder ver se o seu celular está protegido e mudar seus contatos por você.
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: cores.surface,
    paddingHorizontal: espaco[4],
    paddingTop: 56,
    paddingBottom: 32,
    gap: espaco[5],
  },
  cartao: {
    backgroundColor: cores.surfaceRaised,
    borderColor: cores.border,
    borderWidth: 2,
    borderRadius: canto.lg,
    paddingVertical: espaco[5],
    alignItems: 'center',
    gap: espaco[2],
  },
  numero: { letterSpacing: 6 },
  voltar: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: alvo.idoso, alignSelf: 'flex-start' },
  tentar: {
    minHeight: alvo.idoso,
    borderWidth: 3,
    borderColor: cores.ink,
    borderRadius: canto.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ink: { color: cores.ink },
  muted: { color: cores.inkMuted },
});
