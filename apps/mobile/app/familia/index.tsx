// Painel: quem você acompanha (mockup Painel.dc.html).
import { Redirect, router } from 'expo-router';
import { ChevronRight, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { listarAcompanhados } from '../../src/familia/api';
import { corDaPessoa, estilos, FaixaSemInternet, FalhaAoCarregar, Inicial, Selo } from '../../src/familia/componentes';
import { dataPorExtenso, estadoPainel, golpesHojeTexto, rotuloEstado, tempoDesde } from '../../src/familia/textos';
import { useDados } from '../../src/familia/usoDados';
import { escolherModo } from '../../src/modo';
import { useRecomecar } from '../../src/recomecar';
import { cores, texto } from '../../src/temaFamilia';

const RECARREGA_MS = 30_000;

export default function Painel() {
  const { dados, semInternetDesde, erro, recarregar } = useDados(listarAcompanhados, RECARREGA_MS);
  const [atualizando, setAtualizando] = useState(false);
  const agora = new Date();

  const puxar = async () => {
    setAtualizando(true);
    await recarregar();
    setAtualizando(false);
  };

  const recomecar = useRecomecar();
  const [confirmandoTroca, setConfirmandoTroca] = useState(false);
  // Declarativo: router.replace num efeito pode rodar antes de o roteador estar pronto.
  if (dados && dados.length === 0) return <Redirect href="/familia/parear" />;
  const usarComoProtegido = async () => {
    setConfirmandoTroca(false);
    await escolherModo('idoso');
    recomecar('parear-idoso');
  };

  return (
    <ScrollView
      style={estilos.tela}
      contentContainerStyle={estilos.conteudo}
      refreshControl={<RefreshControl refreshing={atualizando} onRefresh={puxar} />}
    >
      <View style={{ gap: 4 }}>
        <Text style={[texto.legenda, estilos.muted]}>{dataPorExtenso(agora)}</Text>
        <Text style={[texto.titulo, estilos.ink]} accessibilityRole="header">
          Quem você acompanha
        </Text>
      </View>
      <FaixaSemInternet desde={semInternetDesde} semDados={!dados} />
      <FalhaAoCarregar erro={erro} temDados={!!dados} aoTentar={recarregar} />

      {(dados ?? []).map((a, i) => {
        const estado = estadoPainel(a, agora);
        const golpes = golpesHojeTexto(a.golpesHoje);
        return (
          <Pressable
            key={a.idosoId}
            accessibilityRole="button"
            onPress={() => router.push(`/familia/${a.idosoId}`)}
            style={estilos.cartao}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Inicial apelido={a.apelido} cor={corDaPessoa(i)} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[texto.destaque, estilos.ink]}>{a.apelido}</Text>
                <Text style={[texto.legenda, estilos.muted]}>{tempoDesde(a.vistoEm, agora)}</Text>
              </View>
              <ChevronRight size={22} color={cores.inkMuted} strokeWidth={2.4} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Selo tom={estado === 'protegida' ? 'protegido' : estado === 'aviso_desligado' ? 'atencao' : 'neutro'}>
                {rotuloEstado[estado]}
              </Selo>
              {golpes ? <Selo tom="atencao">{golpes}</Selo> : null}
            </View>
          </Pressable>
        );
      })}

      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/familia/parear', params: { outra: '1' } })} style={estilos.botaoContorno}>
        <Plus size={20} color={cores.ink} strokeWidth={2.4} />
        <Text style={[texto.secao, estilos.ink]}>Acompanhar outra pessoa</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => setConfirmandoTroca(true)}
        style={{ minHeight: 48, justifyContent: 'center' }}
      >
        <Text style={[texto.legenda, estilos.muted, { textAlign: 'center', textDecorationLine: 'underline' }]}>
          Usar este celular como o da pessoa protegida
        </Text>
      </Pressable>
      {confirmandoTroca ? (
        // Trocar o modo desfaz os pareamentos na API: só depois de confirmar.
        <View style={[estilos.cartao, { borderColor: cores.atencao }]}>
          <Text style={[texto.corpo, estilos.ink]}>
            Você vai parar de acompanhar todas as pessoas daqui. Para voltar, precisa parear de novo no celular de
            cada uma. Trocar mesmo assim?
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable accessibilityRole="button" onPress={usarComoProtegido} style={[estilos.botaoContorno, { flex: 1 }]}>
              <Text style={[texto.secao, { color: cores.atencao }]}>Trocar</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setConfirmandoTroca(false)}
              style={[estilos.botaoContorno, { flex: 1 }]}
            >
              <Text style={[texto.secao, estilos.ink]}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}
