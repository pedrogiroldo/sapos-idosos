// Funções da tela inicial, ajustadas à distância (mockup AjusteTelaInicial.dc.html).
import { useLocalSearchParams } from 'expo-router';
import { ShieldCheck } from 'lucide-react-native';
import { useCallback } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { detalhe } from '../../../src/familia/api';
import { BotaoMandar, estilos, FaixaSemInternet, Voltar } from '../../../src/familia/componentes';
import { useEdicaoConfig } from '../../../src/familia/edicao';
import { alternarFuncao, FUNCAO, ORDEM_FUNCOES } from '../../../src/familia/funcoes';
import { useDados } from '../../../src/familia/usoDados';
import { alvo, canto, cores, espaco, texto } from '../../../src/temaFamilia';

export default function Funcoes() {
  const { idosoId } = useLocalSearchParams<{ idosoId: string }>();
  const carregarDetalhe = useCallback(() => detalhe(idosoId), [idosoId]);
  const { dados: pessoa } = useDados(carregarDetalhe);
  const { rascunho, mudar, mandar, erro, podeMandar, semInternetDesde } = useEdicaoConfig(idosoId);
  const ligadas = rascunho ? ORDEM_FUNCOES.filter((f) => rascunho.funcoes.includes(f)) : [];

  return (
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo}>
      <Voltar rotulo={pessoa?.apelido ?? 'Voltar'} para={`/familia/${idosoId}`} />
      <View style={{ gap: espaco[1] }}>
        <Text style={[texto.titulo, estilos.ink]} accessibilityRole="header">
          Funções da tela inicial
        </Text>
        <Text style={[texto.legenda, estilos.muted]}>
          O que ficar desligado some do celular da pessoa. A ordem nunca muda sozinha.
        </Text>
      </View>
      <FaixaSemInternet desde={semInternetDesde} />
      {rascunho ? (
        <>
          <View style={{ gap: espaco[2] }}>
            {ORDEM_FUNCOES.map((f) => {
              const ligada = rascunho.funcoes.includes(f);
              return (
                <Pressable
                  key={f}
                  accessibilityRole="switch"
                  accessibilityLabel={FUNCAO[f].rotulo}
                  accessibilityState={{ checked: ligada }}
                  onPress={() => mudar({ funcoes: alternarFuncao(rascunho.funcoes, f) })}
                  style={[
                    estilos.cartao,
                    { minHeight: alvo.secundario, flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
                  ]}
                >
                  <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: FUNCAO[f].cor }} />
                  <Text style={[texto.corpoForte, estilos.ink, { flex: 1 }]}>{FUNCAO[f].rotulo}</Text>
                  <View
                    style={{
                      width: 52,
                      height: 32,
                      borderRadius: canto.total,
                      padding: 3,
                      backgroundColor: ligada ? cores.fnLigar : cores.inkMuted,
                      alignItems: ligada ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <View style={{ width: 26, height: 26, borderRadius: canto.total, backgroundColor: cores.surfaceRaised }} />
                  </View>
                </Pressable>
              );
            })}
            <View
              style={[
                estilos.cartao,
                {
                  minHeight: alvo.secundario,
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: 8,
                  borderStyle: 'dashed',
                },
              ]}
            >
              <ShieldCheck size={22} color={cores.fnLigar} strokeWidth={2.4} />
              <Text style={[texto.corpoForte, estilos.ink]}>“Isso é golpe?” fica sempre</Text>
            </View>
          </View>

          <View style={{ gap: espaco[1] }}>
            <Text style={[texto.legenda, estilos.muted, { fontWeight: '700' }]}>Como vai ficar no celular</Text>
            {/* Duas colunas; com número ímpar, a última ocupa a linha toda (como no mockup). */}
            <View
              style={{
                backgroundColor: cores.surfaceMuted,
                borderRadius: canto.md,
                padding: 10,
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                rowGap: 6,
              }}
            >
              {ligadas.map((f, i) => (
                <View
                  key={f}
                  testID={`previa-${f}`}
                  style={{
                    width: ligadas.length % 2 === 1 && i === ligadas.length - 1 ? '100%' : '48.8%',
                    height: 34,
                    borderRadius: 8,
                    backgroundColor: FUNCAO[f].cor,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: cores.inkInverse, fontSize: 13, fontWeight: '700' }}>{FUNCAO[f].rotulo}</Text>
                </View>
              ))}
            </View>
          </View>

          <BotaoMandar pode={podeMandar} aoTocar={mandar} erro={erro} />
        </>
      ) : null}
    </ScrollView>
  );
}
