// O que aconteceu (mockup Atividade.dc.html). Só tipo e hora; nunca o conteúdo.
import type { Evento } from '@sapos/contratos';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { eventos } from '../../../src/familia/api';
import { estilos, FaixaSemInternet, FalhaAoCarregar, Voltar } from '../../../src/familia/componentes';
import { agruparPorDia, descreverEventos, type Tom } from '../../../src/familia/textos';
import { useDados } from '../../../src/familia/usoDados';
import { alvo, cores, texto } from '../../../src/temaFamilia';

const POR_PAGINA = 50;
const COR_TOM: Record<Tom, string> = {
  atencao: cores.atencao,
  protegido: cores.protegido,
  neutro: cores.inkMuted,
  ajuda: cores.fnMensagens,
};

export default function Atividade() {
  const { idosoId } = useLocalSearchParams<{ idosoId: string }>();
  const carregar = useCallback(() => eventos(idosoId), [idosoId]);
  const { dados, semInternetDesde, erro, recarregar } = useDados(carregar);
  const [antigos, setAntigos] = useState<Evento[]>([]);
  const [acabou, setAcabou] = useState(false);

  const todos = [...(dados ?? []), ...antigos];
  const temMais = !acabou && (antigos.length > 0 ? antigos.length % POR_PAGINA === 0 : (dados?.length ?? 0) === POR_PAGINA);

  const verMais = async () => {
    const ultimo = todos.at(-1);
    if (!ultimo) return;
    try {
      const mais = await eventos(idosoId, ultimo.ocorridoEm);
      setAntigos((a) => [...a, ...mais]);
      if (mais.length < POR_PAGINA) setAcabou(true);
    } catch {
      // continua mostrando o que já veio
    }
  };

  const grupos = agruparPorDia(descreverEventos(todos), new Date());

  return (
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo}>
      <Voltar rotulo="Voltar" para={`/familia/${idosoId}`} />
      <Text style={[texto.titulo, estilos.ink]} accessibilityRole="header">
        O que aconteceu
      </Text>
      <Text style={[texto.corpo, estilos.muted]}>
        Você vê o tipo de golpe e a hora. O que foi dito ou escrito fica só com a pessoa.
      </Text>
      <FaixaSemInternet desde={semInternetDesde} semDados={!dados} />
      <FalhaAoCarregar erro={erro} temDados={!!dados} aoTentar={recarregar} />
      {dados && todos.length === 0 ? <Text style={[texto.corpo, estilos.muted]}>Nada aconteceu ainda.</Text> : null}
      {grupos.map((g) => (
        <View key={g.dia} style={{ gap: 10 }}>
          <Text style={[texto.secao, estilos.ink]}>{g.dia}</Text>
          <View style={estilos.cartao}>
            {g.itens.map((item) => (
              <View key={item.id} style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 7, backgroundColor: COR_TOM[item.tom] }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[texto.corpoForte, estilos.ink]}>{item.titulo}</Text>
                  <Text style={[texto.legenda, estilos.muted]}>{item.detalhe}</Text>
                </View>
                <Text style={[texto.legenda, estilos.muted]}>{item.hora}</Text>
              </View>
            ))}
          </View>
        </View>
      ))}
      {temMais ? (
        <Pressable accessibilityRole="button" onPress={verMais} style={[estilos.botaoContorno, { minHeight: alvo.secundario }]}>
          <Text style={[texto.secao, estilos.ink]}>Ver mais antigos</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
