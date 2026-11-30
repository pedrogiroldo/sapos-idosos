// Funções da tela inicial, ajustadas à distância (mockup AjusteTelaInicial.dc.html).
import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { detalhe } from '../../../src/familia/api';
import { BotaoMandar, estilos, FaixaSemInternet, FalhaAoCarregar, Voltar } from '../../../src/familia/componentes';
import { useEdicaoConfig } from '../../../src/familia/edicao';
import { alternarFuncao, FUNCAO, ORDEM_FUNCOES } from '../../../src/familia/funcoes';
import { useDados } from '../../../src/familia/usoDados';
import { alvo, canto, cores, espaco, texto } from '../../../src/temaFamilia';

export default function Funcoes() {
  const { idosoId } = useLocalSearchParams<{ idosoId: string }>();
  const carregarDetalhe = useCallback(() => detalhe(idosoId), [idosoId]);
  const { dados: pessoa } = useDados(carregarDetalhe);
  const { rascunho, mudar, mandar, erro, podeMandar, semInternetDesde, erroCarga, recarregar } = useEdicaoConfig(idosoId);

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
      <FaixaSemInternet desde={semInternetDesde} semDados={!rascunho} />
      <FalhaAoCarregar erro={erroCarga} temDados={!!rascunho} aoTentar={recarregar} />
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
          </View>

          <BotaoMandar pode={podeMandar} aoTocar={mandar} erro={erro} />
        </>
      ) : null}
    </ScrollView>
  );
}
