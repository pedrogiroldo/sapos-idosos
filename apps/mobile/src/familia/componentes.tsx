// Peças visuais compartilhadas pelas telas do modo responsável.
import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import { ErroApi } from '../api/cliente';

import { alvo, canto, cores, espaco, texto } from '../temaFamilia';
import { hora } from './textos';

/** `semDados`: nada chegou ainda, então não há "o que veio" para mostrar. */
export function FaixaSemInternet({ desde, semDados = false }: { desde: Date | null; semDados?: boolean }) {
  if (!desde) return null;
  return (
    <View style={estilos.faixa}>
      <Text style={[texto.legenda, { color: cores.ink }]}>
        {semDados ? 'Sem internet. Tentando de novo.' : `Sem internet. Mostrando o que veio às ${hora(desde.toISOString())}.`}
      </Text>
    </View>
  );
}

/** A API respondeu 404: esta conta não acompanha mais a pessoa (ela trocou de modo ou pareou de novo). */
export const pessoaSumiu = (erro: unknown) => erro instanceof ErroApi && erro.status === 404;

/**
 * Falha ao carregar. Sem dados, ocupa o lugar da tela em branco com "Tentar de novo". Se a pessoa
 * deixou de ser acompanhada, tentar de novo nunca daria certo: avisa e leva ao painel, mesmo com dados antigos na tela.
 */
export function FalhaAoCarregar({ erro, temDados, aoTentar }: { erro: unknown; temDados: boolean; aoTentar: () => void }) {
  if (!erro) return null;
  const sumiu = pessoaSumiu(erro);
  if (temDados && !sumiu) return null;
  return (
    <View style={[estilos.faixa, { gap: espaco[2] }]}>
      <Text style={[texto.corpoForte, { color: cores.ink }]}>
        {sumiu ? 'Você não acompanha mais essa pessoa.' : 'Não deu para carregar agora.'}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={sumiu ? () => router.replace('/familia') : aoTentar}
        style={estilos.botaoContorno}
      >
        <Text style={[texto.secao, { color: cores.ink }]}>{sumiu ? 'Ver quem você acompanha' : 'Tentar de novo'}</Text>
      </Pressable>
    </View>
  );
}

export function Voltar({ rotulo, para, aoTocar }: { rotulo: string; para: string; aoTocar?: () => void }) {
  const voltar = aoTocar ?? (() => (router.canGoBack() ? router.back() : router.replace(para as never)));
  // O voltar do Android faz o mesmo. Sem isso, a tela aberta logo depois de parear (sozinha na pilha)
  // fechava o app. Quem passa `aoTocar` cuida do voltar do Android por conta própria.
  useEffect(() => {
    if (aoTocar) return;
    const assinatura = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) return false;
      router.replace(para as never);
      return true;
    });
    return () => assinatura.remove();
  }, [aoTocar, para]);
  return (
    <Pressable accessibilityRole="button" onPress={voltar} style={estilos.voltar}>
      <ChevronLeft size={22} color={cores.ink} strokeWidth={2.4} />
      <Text style={[texto.corpoForte, { color: cores.ink }]}>{rotulo}</Text>
    </Pressable>
  );
}

export function Selo({ tom, children }: { tom: 'protegido' | 'atencao' | 'neutro'; children: ReactNode }) {
  const [fundo, tinta] =
    tom === 'protegido'
      ? [cores.protegidoFundo, cores.protegido]
      : tom === 'atencao'
        ? [cores.atencaoFundo, cores.atencao]
        : [cores.surfaceMuted, cores.ink];
  return (
    <View style={[estilos.selo, { backgroundColor: fundo }]}>
      <Text style={[texto.legenda, { color: tinta, fontWeight: '700' }]}>{children}</Text>
    </View>
  );
}

export function Inicial({ apelido, cor }: { apelido: string; cor: string }) {
  return (
    <View style={[estilos.inicial, { backgroundColor: cor }]}>
      <Text style={[texto.destaque, { color: cores.inkInverse, fontSize: 24 }]}>
        {apelido.trim().charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

const CORES_PESSOA = [cores.fnMensagens, cores.fnVideo, cores.fnFotos, cores.fnLigar];
/** Botão principal dos ajustes, com o erro e o aviso de quando muda. */
export function BotaoMandar({ pode, aoTocar, erro }: { pode: boolean; aoTocar: () => void; erro: string | null }) {
  return (
    <View style={{ gap: espaco[2] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !pode }}
        disabled={!pode}
        onPress={aoTocar}
        style={{
          minHeight: alvo.principal,
          borderRadius: canto.lg,
          backgroundColor: pode ? cores.fnLigar : cores.surfaceMuted,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={[texto.secao, { color: pode ? cores.inkInverse : cores.inkMuted }]}>Mandar para o celular</Text>
      </Pressable>
      {erro ? <Text style={[texto.corpoForte, { color: cores.atencao }]}>{erro}</Text> : null}
      <Text style={[texto.legenda, estilos.muted, { textAlign: 'center' }]}>
        Muda na próxima vez que o celular estiver na internet.
      </Text>
    </View>
  );
}

export const corDaPessoa = (i: number) => CORES_PESSOA[i % CORES_PESSOA.length];

export const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.surface },
  conteudo: { paddingHorizontal: espaco[4], paddingTop: 40, paddingBottom: 32, gap: espaco[4] },
  cartao: {
    backgroundColor: cores.surfaceRaised,
    borderColor: cores.border,
    borderWidth: 2,
    borderRadius: canto.lg,
    padding: 16,
    gap: 12,
  },
  faixa: { backgroundColor: cores.atencaoFundo, borderRadius: canto.md, padding: espaco[3] },
  voltar: { minHeight: alvo.minimo, flexDirection: 'row', alignItems: 'center', gap: espaco[1], alignSelf: 'flex-start' },
  selo: { borderRadius: canto.total, paddingVertical: 6, paddingHorizontal: 12 },
  inicial: { width: 56, height: 56, borderRadius: canto.total, alignItems: 'center', justifyContent: 'center' },
  botaoContorno: {
    minHeight: alvo.secundario,
    borderWidth: 2,
    borderColor: cores.ink,
    borderRadius: canto.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: espaco[2],
  },
  ink: { color: cores.ink },
  muted: { color: cores.inkMuted },
});
