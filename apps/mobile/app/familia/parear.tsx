// Responsável digita o código do celular da pessoa (mockup ParearResponsavel.dc.html).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { ErroApi, SemInternet } from '../../src/api/cliente';
import { aceitarPareamento } from '../../src/familia/api';
import { useRecomecar } from '../../src/recomecar';
import { estilos, Voltar } from '../../src/familia/componentes';
import { alvo, canto, cores, espaco, texto } from '../../src/temaFamilia';

export default function ParearResponsavel() {
  const [codigo, setCodigo] = useState('');
  const [apelido, setApelido] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const pronto = codigo.length === 6 && apelido.trim().length > 0 && !enviando;

  // Só "Acompanhar outra pessoa" (painel com alguém) volta ao painel. Na primeira vez, voltar
  // leva à escolha do modo: o painel vazio mandaria de volta para cá e a pessoa ficaria presa.
  const recomecar = useRecomecar();
  const { outra } = useLocalSearchParams<{ outra?: string }>();
  const deOutra = outra === '1';
  const voltar = () => (deOutra && router.canGoBack() ? router.back() : recomecar('modo'));
  useEffect(() => {
    const assinatura = BackHandler.addEventListener('hardwareBackPress', () => {
      voltar();
      return true;
    });
    return () => assinatura.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deOutra]);

  const ligar = async () => {
    if (!pronto) return;
    setEnviando(true);
    setErro(null);
    try {
      const { idosoId } = await aceitarPareamento(codigo, apelido.trim());
      router.replace(`/familia/${idosoId}`);
    } catch (e) {
      setErro(
        e instanceof ErroApi
          ? e.message
          : e instanceof SemInternet
            ? 'Sem internet agora. Tente de novo quando conectar.'
            : 'Não deu certo agora. Tente de novo.',
      );
      setEnviando(false);
    }
  };

  const campo = {
    minHeight: alvo.principal,
    backgroundColor: cores.surfaceRaised,
    borderColor: cores.border,
    borderWidth: 2,
    borderRadius: canto.md,
    paddingHorizontal: espaco[3],
    color: cores.ink,
  } as const;

  return (
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled">
      <Voltar rotulo="Voltar" para="/modo" aoTocar={voltar} />
      <Text style={[texto.titulo, estilos.ink]} accessibilityRole="header">
        Ligar ao celular de quem você vai acompanhar
      </Text>
      <Text style={[texto.corpo, estilos.muted]}>
        No celular da pessoa, abra o app e escolha “Este celular é de quem vou proteger”. Um código de 6 números vai
        aparecer lá.
      </Text>

      <View style={{ gap: espaco[2] }}>
        <Text style={[texto.corpoForte, estilos.ink]}>Código que aparece no celular da pessoa</Text>
        <TextInput
          accessibilityLabel="Código que aparece no celular da pessoa"
          value={codigo}
          onChangeText={(t) => setCodigo(t.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          maxLength={6}
          style={[campo, { fontSize: 28, fontWeight: '700', letterSpacing: 6 }]}
        />
        {erro ? <Text style={[texto.corpoForte, { color: cores.atencao }]}>{erro}</Text> : null}
      </View>

      <View style={{ gap: espaco[2] }}>
        <Text style={[texto.corpoForte, estilos.ink]}>Como você chama essa pessoa?</Text>
        <TextInput
          accessibilityLabel="Como você chama essa pessoa?"
          value={apelido}
          onChangeText={setApelido}
          maxLength={30}
          placeholder="Mãe, Vô Zé…"
          style={[campo, texto.destaque]}
        />
        <Text style={[texto.legenda, estilos.muted]}>Só você vê esse nome.</Text>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !pronto }}
        disabled={!pronto}
        onPress={ligar}
        style={{
          minHeight: alvo.principal,
          borderRadius: canto.lg,
          backgroundColor: pronto ? cores.fnLigar : cores.surfaceMuted,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={[texto.secao, { color: pronto ? cores.inkInverse : cores.inkMuted }]}>Ligar os celulares</Text>
      </Pressable>
      <Text style={[texto.legenda, estilos.muted]}>O código vale por 10 minutos e só funciona uma vez.</Text>
    </ScrollView>
  );
}
