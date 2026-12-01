// Celular da pessoa acompanhada (mockup Idoso.dc.html). Sem bateria, por decisão do time.
import { router, useLocalSearchParams } from 'expo-router';
import { Check, ChevronRight, LayoutGrid, PhoneOff, TriangleAlert, Users } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { SemInternet } from '../../../src/api/cliente';
import { detalhe, trocarCodigoDestravar } from '../../../src/familia/api';
import { estilos, FaixaSemInternet, FalhaAoCarregar, Inicial, Voltar } from '../../../src/familia/componentes';
import { DICA_PENDENCIA, descreverEventos, itensProtecao, tempoDesde } from '../../../src/familia/textos';
import { useDados } from '../../../src/familia/usoDados';
import { alvo, cores, espaco, texto, textoIdoso } from '../../../src/temaFamilia';

// Dígitos separados por espaço: o leitor de tela lê um a um, e a letra grande não embola.
const separar = (codigo: string) => codigo.split('').join(' ');

function CartaoCodigo({ idosoId, codigo }: { idosoId: string; codigo: string }) {
  const [novo, setNovo] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [trocando, setTrocando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const atual = novo ?? codigo;

  const trocar = async () => {
    setTrocando(true);
    setErro(null);
    try {
      const resposta = await trocarCodigoDestravar(idosoId);
      setNovo(resposta.codigoDestravar);
      setConfirmando(false);
    } catch (e) {
      setErro(
        e instanceof SemInternet
          ? 'Sem internet agora. Ligue a internet para continuar.'
          : 'Não deu certo agora. Tente de novo.',
      );
    } finally {
      setTrocando(false);
    }
  };

  return (
    <View style={estilos.cartao}>
      <Text style={[texto.secao, estilos.ink]}>Código para destravar o celular</Text>
      <Text
        accessibilityLabel={`Código ${separar(atual)}`}
        style={[textoIdoso.numero, estilos.ink, { textAlign: 'center' }]}
      >
        {separar(atual)}
      </Text>
      <Text style={[texto.corpo, estilos.muted]}>Digite no celular dela, segurando o relógio por 1 segundo.</Text>
      {novo ? (
        <Text style={[texto.corpoForte, estilos.ink]}>O celular dela passa a usar o código novo quando tiver internet.</Text>
      ) : null}
      {confirmando ? (
        <View style={{ gap: espaco[2] }}>
          <Pressable
            accessibilityRole="button"
            disabled={trocando}
            onPress={trocar}
            style={[estilos.botaoContorno, { backgroundColor: cores.ink }]}
          >
            <Text style={[texto.secao, { color: cores.inkInverse }]}>Trocar</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={trocando}
            onPress={() => {
              setConfirmando(false);
              setErro(null);
            }}
            style={estilos.botaoContorno}
          >
            <Text style={[texto.secao, estilos.ink]}>Cancelar</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setConfirmando(true)} style={estilos.botaoContorno}>
          <Text style={[texto.secao, estilos.ink]}>Trocar código</Text>
        </Pressable>
      )}
      {erro ? <Text style={[texto.corpoForte, { color: cores.atencao }]}>{erro}</Text> : null}
    </View>
  );
}

const RECARREGA_MS = 30_000;

// Em destaque e antes de "Hoje": é o que o familiar mais procura fazer.
const AJUSTES = [
  { rotulo: 'Ligações suspeitas', detalhe: 'Avisar ou barrar ligações de golpe', rota: 'ligacoes', Icone: PhoneOff, cor: cores.fnLigar },
  { rotulo: 'Funções da tela inicial', detalhe: 'Quais botões aparecem para a pessoa', rota: 'funcoes', Icone: LayoutGrid, cor: cores.fnFotos },
  { rotulo: 'Contatos', detalhe: 'Quem aparece para ligar e pedir ajuda', rota: 'contatos', Icone: Users, cor: cores.fnMensagens },
] as const;

export default function Detalhe() {
  const { idosoId } = useLocalSearchParams<{ idosoId: string }>();
  const carregar = useCallback(() => detalhe(idosoId), [idosoId]);
  const { dados, semInternetDesde, erro, recarregar } = useDados(carregar, RECARREGA_MS);
  const [atualizando, setAtualizando] = useState(false);

  const puxar = async () => {
    setAtualizando(true);
    await recarregar();
    setAtualizando(false);
  };

  return (
    <ScrollView
      style={estilos.tela}
      contentContainerStyle={estilos.conteudo}
      refreshControl={<RefreshControl refreshing={atualizando} onRefresh={puxar} />}
    >
      <Voltar rotulo="Quem você acompanha" para="/familia" />
      <FaixaSemInternet desde={semInternetDesde} semDados={!dados} />
      <FalhaAoCarregar erro={erro} temDados={!!dados} aoTentar={recarregar} />
      {dados ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Inicial apelido={dados.apelido} cor={cores.fnMensagens} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[texto.titulo, estilos.ink]} accessibilityRole="header">
                {dados.apelido}
              </Text>
              <Text style={[texto.legenda, estilos.muted]}>{tempoDesde(dados.vistoEm, new Date())}</Text>
            </View>
          </View>

          <View style={estilos.cartao}>
            <Text style={[texto.secao, estilos.ink]}>Proteção</Text>
            {dados.estado ? (
              itensProtecao(dados.estado).map((item) => (
                <View key={item.chave} style={{ gap: espaco[1] }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {item.ligado ? (
                      <Check size={20} color={cores.protegido} strokeWidth={2.6} />
                    ) : (
                      <TriangleAlert size={20} color={cores.atencao} strokeWidth={2.6} />
                    )}
                    <Text style={[texto.corpo, { color: item.ligado ? cores.ink : cores.atencao, flex: 1 }]}>
                      {item.texto}
                    </Text>
                  </View>
                  {item.ligado ? null : (
                    <Text style={[texto.legenda, estilos.muted, { marginLeft: 30 }]}>{DICA_PENDENCIA}</Text>
                  )}
                </View>
              ))
            ) : (
              <Text style={[texto.corpo, estilos.muted]}>O celular da pessoa ainda não mandou notícias.</Text>
            )}
          </View>

          {dados.codigoDestravar ? (
            // A chave troca o cartão quando o código muda no servidor (outra pessoa trocou).
            <CartaoCodigo key={dados.codigoDestravar} idosoId={idosoId} codigo={dados.codigoDestravar} />
          ) : null}

          <View style={{ gap: espaco[2] }}>
            <Text style={[texto.secao, estilos.ink]}>Ajustar o celular</Text>
            {AJUSTES.map(({ rotulo, detalhe: frase, rota, Icone, cor }) => (
              <Pressable
                key={rota}
                accessibilityRole="button"
                onPress={() => router.push(`/familia/${idosoId}/${rota}`)}
                style={[estilos.cartao, { flexDirection: 'row', alignItems: 'center', minHeight: alvo.principal + 16 }]}
              >
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    backgroundColor: cor,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icone size={26} color={cores.inkInverse} strokeWidth={2.2} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[texto.destaque, estilos.ink]}>{rotulo}</Text>
                  <Text style={[texto.legenda, estilos.muted]}>{frase}</Text>
                </View>
                <ChevronRight size={24} color={cores.ink} strokeWidth={2.4} />
              </Pressable>
            ))}
          </View>

          <View style={estilos.cartao}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[texto.secao, estilos.ink]}>Hoje</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(`/familia/${idosoId}/atividade`)}
                style={{ minHeight: alvo.minimo, justifyContent: 'center' }}
              >
                <Text style={[texto.corpoForte, { color: cores.fnMensagens }]}>Ver tudo</Text>
              </Pressable>
            </View>
            {descreverEventos(dados.eventosHoje)
              .slice(0, 3)
              .map((item) => (
                <View key={item.id} style={{ gap: 2 }}>
                  <Text style={[texto.corpoForte, estilos.ink]}>{item.titulo}</Text>
                  <Text style={[texto.legenda, estilos.muted]}>{`${item.detalhe} · ${item.hora}`}</Text>
                </View>
              ))}
            {dados.eventosHoje.length === 0 ? (
              <Text style={[texto.corpo, estilos.muted]}>Nada aconteceu hoje.</Text>
            ) : null}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}
