// Celular do idoso: mostra o código para a família digitar (mockup ParearIdoso.dc.html).
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { regra } from '../modules/protecao-android';
import { api, SemInternet } from '../src/api/cliente';
import { marcarPareado } from '../src/modo';
import { alvo, canto, cores, espaco, textoIdoso } from '../src/temaFamilia';

const CONSULTA_MS = 3_000;
const PRONTO_MS = 3_000;

type Codigo = { codigo: string; expiraEm: string };
type Atual = { pareado: boolean; responsaveis: { apelido: string }[] };
type Estado =
  | { tipo: 'carregando' }
  | { tipo: 'codigo'; codigo: Codigo }
  | { tipo: 'pronto'; apelido: string }
  | { tipo: 'falhou'; semInternet: boolean };

const emGrupos = (codigo: string) => `${codigo.slice(0, 3)} ${codigo.slice(3)}`;

export default function Parear() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' });
  const montado = useRef(true);

  const pedirCodigo = useCallback(async () => {
    try {
      const codigo = await api<Codigo>('/pareamentos', { metodo: 'POST', corpo: { regra: regra() } });
      if (montado.current) setEstado({ tipo: 'codigo', codigo });
    } catch (e) {
      if (montado.current) setEstado({ tipo: 'falhou', semInternet: e instanceof SemInternet });
    }
  }, []);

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
      if (Date.parse(codigo.expiraEm) <= Date.now()) {
        clearInterval(consulta);
        pedirCodigo();
        return;
      }
      try {
        const atual = await api<Atual>('/pareamentos/atual');
        if (!atual.pareado || !montado.current) return;
        clearInterval(consulta);
        await marcarPareado();
        const apelido = atual.responsaveis.at(-1)?.apelido ?? 'Sua família';
        setEstado({ tipo: 'pronto', apelido });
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
        <Text style={[textoIdoso.titulo, styles.ink]}>{`Pronto! ${estado.apelido} acompanha você.`}</Text>
      </View>
    );
  }

  return (
    <View style={styles.tela}>
      <Text style={[textoIdoso.titulo, styles.ink]}>Mostre este número para quem cuida de você</Text>
      {estado.tipo === 'falhou' ? (
        <Text style={[textoIdoso.corpo, styles.ink]}>
          {estado.semInternet
            ? 'Sem internet agora. Dá para fazer isso depois.'
            : 'Não deu certo agora. Dá para fazer isso depois.'}
        </Text>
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
      <Pressable accessibilityRole="button" onPress={() => router.replace('/inicio')} style={styles.depois}>
        <Text style={[textoIdoso.acao, styles.ink]}>Fazer isso depois</Text>
      </Pressable>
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
  depois: {
    marginTop: 'auto',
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
