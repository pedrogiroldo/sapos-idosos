// Ligações suspeitas, ajustadas à distância (mockup AjusteLigacoes.dc.html).
import type { Regra } from '@sapos/contratos';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { detalhe } from '../../../src/familia/api';
import { estilos, FaixaSemInternet, Voltar } from '../../../src/familia/componentes';
import { normalizarNumero, useEdicaoConfig } from '../../../src/familia/edicao';
import { useDados } from '../../../src/familia/usoDados';
import { alvo, canto, cores, espaco, texto } from '../../../src/temaFamilia';
import { formatarTelefone } from '../../../src/textos';

const OPCOES: { id: Regra; titulo: string; detalhe: string }[] = [
  {
    id: 'avisar',
    titulo: 'Avisar na tela',
    detalhe: 'Aparece “Cuidado! Pode ser golpe” quando o telefone toca. A pessoa ainda pode atender.',
  },
  { id: 'bloquear', titulo: 'Barrar sem tocar', detalhe: 'A ligação cai sozinha. A pessoa nem fica sabendo; você vê aqui.' },
];
const MAX_EXTRAS = 50;

export default function Ligacoes() {
  const { idosoId } = useLocalSearchParams<{ idosoId: string }>();
  const carregarDetalhe = useCallback(() => detalhe(idosoId), [idosoId]);
  const { dados: pessoa } = useDados(carregarDetalhe);
  const { salva, rascunho, mudar, mandar, erro, podeMandar, semInternetDesde } = useEdicaoConfig(idosoId);
  const [numero, setNumero] = useState('');
  const [invalido, setInvalido] = useState(false);

  const naoChegou = !!pessoa?.regraAtual && !!salva && pessoa.regraAtual !== salva.regraLigacoes;

  const barrar = () => {
    if (!rascunho) return;
    const e164 = normalizarNumero(numero);
    if (!e164 || rascunho.numerosExtras.length >= MAX_EXTRAS) {
      setInvalido(!e164);
      return;
    }
    setInvalido(false);
    setNumero('');
    if (!rascunho.numerosExtras.includes(e164)) mudar({ numerosExtras: [...rascunho.numerosExtras, e164] });
  };

  return (
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled">
      <Voltar rotulo={pessoa?.apelido ?? 'Voltar'} para={`/familia/${idosoId}`} />
      <Text style={[texto.titulo, estilos.ink]} accessibilityRole="header">
        Ligações suspeitas
      </Text>
      <FaixaSemInternet desde={semInternetDesde} />
      {rascunho ? (
        <>
          <View style={{ gap: espaco[2] }}>
            <Text style={[texto.secao, estilos.ink]}>Quando um número de golpe ligar</Text>
            {OPCOES.map((o) => {
              const escolhida = rascunho.regraLigacoes === o.id;
              return (
                <Pressable
                  key={o.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: escolhida }}
                  onPress={() => mudar({ regraLigacoes: o.id })}
                  style={[estilos.cartao, { borderColor: escolhida ? cores.fnLigar : cores.border, gap: 4 }]}
                >
                  <Text style={[texto.destaque, estilos.ink]}>{o.titulo}</Text>
                  <Text style={[texto.legenda, estilos.muted]}>{o.detalhe}</Text>
                </Pressable>
              );
            })}
            {naoChegou ? (
              <Text style={[texto.corpoForte, { color: cores.atencao }]}>Ainda não chegou ao celular.</Text>
            ) : null}
          </View>

          <View style={{ gap: espaco[2] }}>
            <Text style={[texto.secao, estilos.ink]}>Outros números para barrar</Text>
            <Text style={[texto.legenda, estilos.muted]}>Somam à lista de golpistas que já vem no app.</Text>
            {rascunho.numerosExtras.map((n) => (
              <View key={n} style={[estilos.cartao, { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }]}>
                <Text style={[texto.corpoForte, estilos.ink, { flex: 1 }]}>{formatarTelefone(n)}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Tirar ${formatarTelefone(n)}`}
                  onPress={() => mudar({ numerosExtras: rascunho.numerosExtras.filter((x) => x !== n) })}
                  style={{ minHeight: alvo.minimo, minWidth: alvo.minimo, justifyContent: 'center', alignItems: 'center' }}
                >
                  <Text style={[texto.corpoForte, { color: cores.fnMensagens }]}>Tirar</Text>
                </Pressable>
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: espaco[2] }}>
              <TextInput
                accessibilityLabel="Número para barrar"
                placeholder="DDD + número"
                value={numero}
                onChangeText={(t) => {
                  setNumero(t);
                  setInvalido(false);
                }}
                keyboardType="phone-pad"
                style={[
                  texto.corpo,
                  {
                    flex: 1,
                    minHeight: alvo.secundario,
                    backgroundColor: cores.surfaceRaised,
                    borderColor: invalido ? cores.atencao : cores.border,
                    borderWidth: 2,
                    borderRadius: canto.md,
                    paddingHorizontal: espaco[3],
                    color: cores.ink,
                  },
                ]}
              />
              <Pressable
                accessibilityRole="button"
                onPress={barrar}
                style={[estilos.botaoContorno, { paddingHorizontal: espaco[4] }]}
              >
                <Text style={[texto.secao, estilos.ink]}>Barrar</Text>
              </Pressable>
            </View>
            {invalido ? (
              <Text style={[texto.corpoForte, { color: cores.atencao }]}>Número inválido. Use DDD + número.</Text>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !podeMandar }}
            disabled={!podeMandar}
            onPress={mandar}
            style={{
              minHeight: alvo.principal,
              borderRadius: canto.lg,
              backgroundColor: podeMandar ? cores.fnLigar : cores.surfaceMuted,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={[texto.secao, { color: podeMandar ? cores.inkInverse : cores.inkMuted }]}>
              Mandar para o celular
            </Text>
          </Pressable>
          {erro ? <Text style={[texto.corpoForte, { color: cores.atencao }]}>{erro}</Text> : null}
          <Text style={[texto.legenda, estilos.muted]}>Muda na próxima vez que o celular estiver na internet.</Text>
        </>
      ) : null}
    </ScrollView>
  );
}
