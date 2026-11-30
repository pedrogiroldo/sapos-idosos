// Contatos da tela inicial, ajustados à distância (mockup AjusteContatos.dc.html).
import type { Contato, Funcao } from '@sapos/contratos';
import { useLocalSearchParams } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { detalhe } from '../../../src/familia/api';
import { BotaoMandar, estilos, FaixaSemInternet, FalhaAoCarregar, Voltar } from '../../../src/familia/componentes';
import { normalizarNumero, useEdicaoConfig } from '../../../src/familia/edicao';
import { FUNCAO, ORDEM_FUNCOES } from '../../../src/familia/funcoes';
import { useDados } from '../../../src/familia/usoDados';
import { alvo, canto, cores, espaco, texto } from '../../../src/temaFamilia';
import { formatarTelefone } from '../../../src/textos';

const MAX_CONTATOS = 5;
const VAZIO = { nome: '', parentesco: '', telefone: '', cor: 'mensagens' as Funcao };

const rotulo = [texto.corpoForte, { color: cores.ink, marginTop: espaco[1] }];

const campo = (invalido: boolean) => [
  texto.corpo,
  {
    minHeight: alvo.secundario,
    backgroundColor: cores.surfaceRaised,
    borderColor: invalido ? cores.atencao : cores.border,
    borderWidth: 2,
    borderRadius: canto.md,
    paddingHorizontal: espaco[3],
    color: cores.ink,
  },
];

export default function Contatos() {
  const { idosoId } = useLocalSearchParams<{ idosoId: string }>();
  const carregarDetalhe = useCallback(() => detalhe(idosoId), [idosoId]);
  const { dados: pessoa } = useDados(carregarDetalhe);
  const { rascunho, mudar, mandar, erro, podeMandar, semInternetDesde, erroCarga, recarregar } = useEdicaoConfig(idosoId);
  const [novo, setNovo] = useState<typeof VAZIO | null>(null);
  const [aviso, setAviso] = useState<'nome' | 'telefone' | null>(null);

  const contatos = rascunho?.contatos ?? [];
  const trocar = (lista: Contato[]) => mudar({ contatos: lista });

  const salvar = () => {
    if (!novo) return;
    const nome = novo.nome.trim();
    const telefone = normalizarNumero(novo.telefone);
    if (!nome) return setAviso('nome');
    if (!telefone) return setAviso('telefone');
    setAviso(null);
    setNovo(null);
    const id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    trocar([...contatos, { id, nome, parentesco: novo.parentesco.trim(), telefone, cor: novo.cor, ajuda: false }]);
  };

  return (
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled">
      <Voltar rotulo={pessoa?.apelido ?? 'Voltar'} para={`/familia/${idosoId}`} />
      <View style={{ gap: espaco[1] }}>
        <Text style={[texto.titulo, estilos.ink]} accessibilityRole="header">
          Contatos
        </Text>
        <Text style={[texto.legenda, estilos.muted]}>
          Aparecem na tela inicial da pessoa, até 5. Quem tem “Ajuda” recebe o pedido de ajuda.
        </Text>
      </View>
      <FaixaSemInternet desde={semInternetDesde} semDados={!rascunho} />
      <FalhaAoCarregar erro={erroCarga} temDados={!!rascunho} aoTentar={recarregar} />
      {rascunho ? (
        <>
          <Text style={[texto.legenda, estilos.muted, { fontWeight: '700' }]}>
            {contatos.length} de {MAX_CONTATOS}
          </Text>
          <View style={{ gap: espaco[2] }}>
            {contatos.map((c) => (
              <View key={c.id} style={[estilos.cartao, { flexDirection: 'row', alignItems: 'center', padding: 12 }]}>
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: canto.total,
                    backgroundColor: FUNCAO[c.cor].cor,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={[texto.destaque, { color: cores.inkInverse }]}>{c.nome.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[texto.corpoForte, estilos.ink]}>{c.nome}</Text>
                  <Text style={[texto.legenda, estilos.muted]}>
                    {[c.parentesco, formatarTelefone(c.telefone)].filter(Boolean).join(' · ')}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Tirar ${c.nome}`}
                    onPress={() => trocar(contatos.filter((x) => x.id !== c.id))}
                    style={{ minHeight: alvo.minimo, justifyContent: 'center', alignSelf: 'flex-start' }}
                  >
                    <Text style={[texto.legenda, { color: cores.fnMensagens, fontWeight: '700' }]}>Tirar</Text>
                  </Pressable>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Recebe pedido de ajuda: ${c.nome}`}
                  accessibilityState={{ selected: c.ajuda }}
                  onPress={() => trocar(contatos.map((x) => (x.id === c.id ? { ...x, ajuda: !x.ajuda } : x)))}
                  style={{
                    minHeight: alvo.minimo,
                    minWidth: 76,
                    borderRadius: canto.total,
                    paddingHorizontal: 12,
                    borderWidth: 2,
                    borderColor: c.ajuda ? cores.fnMensagens : cores.ink,
                    backgroundColor: c.ajuda ? cores.fnMensagens : cores.surfaceRaised,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={[texto.legenda, { fontWeight: '700', color: c.ajuda ? cores.inkInverse : cores.ink }]}>
                    Ajuda
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>

          {novo ? (
            <View style={[estilos.cartao, { gap: espaco[2] }]}>
              <Text style={[texto.secao, estilos.ink]}>Novo contato</Text>
              <Text style={rotulo}>Nome</Text>
              <TextInput
                accessibilityLabel="Nome"
                placeholder="Ex.: Ana"
                placeholderTextColor={cores.inkMuted}
                maxLength={30}
                value={novo.nome}
                onChangeText={(nome) => setNovo({ ...novo, nome })}
                style={campo(aviso === 'nome')}
              />
              {aviso === 'nome' ? (
                <Text style={[texto.corpoForte, { color: cores.atencao }]}>Escreva o nome.</Text>
              ) : null}
              <Text style={rotulo}>Parentesco (opcional)</Text>
              <TextInput
                accessibilityLabel="Parentesco"
                placeholder="Ex.: Filha, Neto, Médica"
                placeholderTextColor={cores.inkMuted}
                maxLength={20}
                value={novo.parentesco}
                onChangeText={(parentesco) => setNovo({ ...novo, parentesco })}
                style={campo(false)}
              />
              <Text style={rotulo}>Telefone com DDD</Text>
              <TextInput
                accessibilityLabel="Telefone"
                placeholder="Ex.: 11 90000-0000"
                placeholderTextColor={cores.inkMuted}
                keyboardType="phone-pad"
                value={novo.telefone}
                onChangeText={(telefone) => setNovo({ ...novo, telefone })}
                style={campo(aviso === 'telefone')}
              />
              {aviso === 'telefone' ? (
                <Text style={[texto.corpoForte, { color: cores.atencao }]}>Telefone inválido. Use DDD + número.</Text>
              ) : null}
              <Text style={rotulo}>Cor do botão na tela da pessoa</Text>
              <View style={{ flexDirection: 'row', gap: espaco[2] }}>
                {ORDEM_FUNCOES.map((f) => (
                  <Pressable
                    key={f}
                    accessibilityRole="radio"
                    accessibilityLabel={`Cor ${FUNCAO[f].nomeCor}`}
                    accessibilityState={{ checked: novo.cor === f }}
                    onPress={() => setNovo({ ...novo, cor: f })}
                    style={{
                      width: alvo.minimo,
                      height: alvo.minimo,
                      borderRadius: canto.total,
                      backgroundColor: FUNCAO[f].cor,
                      borderWidth: 4,
                      borderColor: novo.cor === f ? cores.ink : 'transparent',
                    }}
                  />
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: espaco[2] }}>
                <Pressable accessibilityRole="button" onPress={salvar} style={[estilos.botaoContorno, { flex: 1 }]}>
                  <Text style={[texto.secao, estilos.ink]}>Salvar contato</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setNovo(null);
                    setAviso(null);
                  }}
                  style={[estilos.botaoContorno, { flex: 1, borderColor: cores.border }]}
                >
                  <Text style={[texto.secao, estilos.muted]}>Cancelar</Text>
                </Pressable>
              </View>
            </View>
          ) : contatos.length < MAX_CONTATOS ? (
            <Pressable accessibilityRole="button" onPress={() => setNovo(VAZIO)} style={estilos.botaoContorno}>
              <Plus size={20} color={cores.ink} strokeWidth={2.4} />
              <Text style={[texto.secao, estilos.ink]}>Adicionar contato</Text>
            </Pressable>
          ) : null}

          <BotaoMandar pode={podeMandar && !novo} aoTocar={mandar} erro={erro} />
        </>
      ) : null}
    </ScrollView>
  );
}
