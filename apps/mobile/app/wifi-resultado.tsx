import { addEventListener as ouvirRede } from '@react-native-community/netinfo';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, House, Lock, Wifi } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { redeAtual, salvarRede } from '../modules/protecao-android';
import { Botao } from '../src/componentes/Botao';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;
const ESPERA_MS = 20_000;

type Estado = 'conectando' | 'pronto' | 'erro';

/**
 * O Wi-Fi acabou de ligar depois de salvar. Sem localização (ou só com "dispositivos por perto") o
 * Android esconde o nome da rede: aí aceita. Só recusa quando o nome vem e é de outra rede.
 */
function estaNela(nome: string): boolean {
  try {
    const atual = redeAtual();
    return atual === null || atual === nome;
  } catch {
    return true;
  }
}

export default function WifiResultado() {
  const { nome = '', senha = '' } = useLocalSearchParams<{ nome?: string; senha?: string }>();
  const [estado, setEstado] = useState<Estado>('conectando');
  const comecou = useRef(false);

  useEffect(() => {
    if (comecou.current) return;
    comecou.current = true;
    let ativo = true;
    let tirarRede: (() => void) | undefined;
    let tempo: ReturnType<typeof setTimeout> | undefined;
    const terminar = (e: Estado) => {
      if (!ativo) return;
      ativo = false;
      tirarRede?.();
      if (tempo) clearTimeout(tempo);
      setEstado(e);
    };

    salvarRede(nome, senha === '' ? null : senha)
      .then((r) => {
        if (!ativo) return;
        if (r === 'cancelada') {
          ativo = false;
          router.back();
          return;
        }
        if (r === 'falhou') return terminar('erro');
        // Rede salva: só diz "Pronto" quando o celular está de fato no Wi-Fi dessa rede.
        tempo = setTimeout(() => terminar('erro'), ESPERA_MS);
        tirarRede = ouvirRede((rede) => {
          if (rede.isConnected && rede.type === 'wifi' && estaNela(nome)) terminar('pronto');
        });
      })
      .catch(() => terminar('erro'));

    return () => {
      ativo = false;
      tirarRede?.();
      if (tempo) clearTimeout(tempo);
    };
  }, [nome, senha]);

  const icone =
    estado === 'pronto' ? (
      <View style={[styles.circulo, { backgroundColor: cor.fnLigar }]}>
        <Check size={80} color={cor.inkInverse} strokeWidth={2.6} />
      </View>
    ) : (
      <View style={styles.circulo}>
        {estado === 'erro' ? (
          <Lock size={76} color={cor.ink} strokeWidth={2.2} />
        ) : (
          <Wifi size={76} color={cor.ink} strokeWidth={2.2} />
        )}
      </View>
    );

  return (
    <View style={styles.tela}>
      <View style={styles.centro}>
        {icone}
        <Text style={[texto.display, styles.texto, { color: cor.ink }]}>
          {estado === 'pronto' ? 'Pronto!' : estado === 'erro' ? 'Não deu certo' : 'Conectando…'}
        </Text>
        <Text style={[texto.body, styles.texto, { color: cor.inkMuted }]}>
          {estado === 'pronto'
            ? `O celular está na internet ${nome}. Da próxima vez ele entra sozinho.`
            : estado === 'erro'
              ? 'A senha pode estar errada. Confira letra por letra, inclusive as maiúsculas.'
              : `Entrando na internet ${nome}. Espere um pouco.`}
        </Text>
      </View>
      {estado === 'pronto' ? (
        <Botao rotulo="Voltar para o início" Icone={House} onPress={() => router.replace('/inicio')} />
      ) : null}
      {estado === 'erro' ? (
        <>
          <Botao
            rotulo="Digitar a senha de novo"
            onPress={() => router.replace({ pathname: '/wifi-senha', params: { nome } })}
          />
          <Botao
            rotulo="Escolher outra internet"
            variante="contorno"
            Icone={ArrowLeft}
            onPress={() => router.dismissTo('/wifi')}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.surface, padding: espaco[4], paddingTop: 48, gap: espaco[3] },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: espaco[5] },
  circulo: {
    width: 148,
    height: 148,
    borderRadius: raio.full,
    backgroundColor: cor.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texto: { textAlign: 'center' },
});
