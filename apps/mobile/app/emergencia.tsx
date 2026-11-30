import type { Contato } from '@sapos/contratos';
import { useFocusEffect } from 'expo-router';
import { Phone } from 'lucide-react-native';
import { useCallback, useContext, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { enfileirarEvento } from '../modules/protecao-android';
import { Botao } from '../src/componentes/Botao';
import { Voltar } from '../src/componentes/Voltar';
import { lerConfigLocal } from '../src/configLocal';
import { corDoContato, inicial } from '../src/contatos';
import { ligar } from '../src/ligar';
import { senior } from '../src/temaSenior';
import { formatarTelefone } from '../src/textos';

const { cor, texto, espaco, raio, tamanho } = senior;

const SERVICOS = [
  { nome: 'SAMU', para: 'Ambulância', numero: '192', pergunta: 'Ligar para o SAMU?' },
  { nome: 'Bombeiros', para: 'Fogo e resgate', numero: '193', pergunta: 'Ligar para os Bombeiros?' },
  { nome: 'Polícia', para: 'Roubo e violência', numero: '190', pergunta: 'Ligar para a Polícia?' },
] as const;

/** Quem a tela vai ligar, depois de a pessoa confirmar. `contatoId` só no contato de ajuda. */
type Alvo = { numero: string; pergunta: string; detalhe: string; marca: string; corMarca: string; contatoId?: string };

// Os contatos que a família marcou como "Ajuda" no app dela, da última configuração recebida.
function useContatosDeAjuda(): Contato[] | null {
  const [lista, setLista] = useState<Contato[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      lerConfigLocal()
        .then((c) => vivo && setLista((c?.contatos ?? []).filter((x) => x.ajuda)))
        .catch(() => vivo && setLista([]));
      return () => {
        vivo = false;
      };
    }, []),
  );
  return lista;
}

export default function Emergencia() {
  const ajuda = useContatosDeAjuda();
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [falhou, setFalhou] = useState(false);
  const ligando = useRef(false);
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + espaco[5];

  const escolher = (a: Alvo) => {
    setFalhou(false);
    setAlvo(a);
  };

  async function confirmar() {
    if (!alvo || ligando.current) return;
    ligando.current = true;
    setFalhou(false);
    try {
      await ligar(alvo.numero);
      if (alvo.contatoId) avisarFamilia(alvo.contatoId);
    } catch {
      setFalhou(true);
    } finally {
      ligando.current = false;
    }
  }

  if (alvo) {
    return (
      <View testID="tela-emergencia" style={[styles.tela, { paddingTop: topo }]}>
        <View style={styles.confirmacao}>
          <View style={[styles.marcaGrande, { backgroundColor: alvo.corMarca }]} accessibilityElementsHidden>
            <Text style={styles.marcaGrandeTexto}>{alvo.marca}</Text>
          </View>
          <Text style={[texto.display, styles.centro, { color: cor.ink }]}>{alvo.pergunta}</Text>
          <Text style={[texto.body, styles.centro, { color: cor.inkMuted }]}>{alvo.detalhe}</Text>
          {falhou ? (
            <Text style={[texto.label, styles.centro, { color: cor.sos }]}>Não deu para ligar. Tente de novo.</Text>
          ) : null}
        </View>
        <View style={styles.botoes}>
          <Botao variante="principal" altura={112} Icone={Phone} rotulo="Sim, ligar" onPress={confirmar} />
          <Botao variante="contorno" altura={96} rotulo="Não, voltar" onPress={() => setAlvo(null)} />
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      testID="tela-emergencia"
      style={styles.rolagem}
      contentContainerStyle={[styles.tela, styles.lista, { paddingTop: topo }]}
    >
      <Voltar />
      <Text style={[texto.title, styles.titulo]}>Emergência</Text>

      {ajuda === null ? null : ajuda.length === 0 ? (
        <View style={styles.semAjuda}>
          <Text style={[texto.body, { color: cor.ink, fontSize: 22 }]}>
            Peça para a família colocar o contato de quem cuida de você.
          </Text>
        </View>
      ) : (
        ajuda.map((c) => {
          const corMarca = corDoContato(c.id);
          const parentesco = c.parentesco ? `${c.parentesco} · ` : '';
          return (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={`${c.nome}, ${parentesco}cuida de você`}
              onPress={() =>
                escolher({
                  numero: c.telefone,
                  pergunta: `Ligar para ${c.nome}?`,
                  detalhe: `${parentesco}${formatarTelefone(c.telefone)}`,
                  marca: inicial(c.nome),
                  corMarca,
                  contatoId: c.id,
                })
              }
              style={styles.responsavel}
            >
              <View style={[styles.marca, { backgroundColor: corMarca }]}>
                <Text style={[texto.title, { color: cor.inkInverse }]}>{inicial(c.nome)}</Text>
              </View>
              <View style={styles.responsavelTextos}>
                <Text numberOfLines={1} style={[texto.action, { color: cor.ink }]}>
                  {c.nome}
                </Text>
                <Text style={[texto.caption, { color: cor.inkMuted, fontSize: 20 }]}>{`${parentesco}cuida de você`}</Text>
              </View>
              <View style={styles.telefone}>
                <Phone size={30} color={cor.inkInverse} strokeWidth={2.4} />
              </View>
            </Pressable>
          );
        })
      )}

      <Text style={[texto.label, styles.secao]}>Números de emergência</Text>
      {SERVICOS.map((s) => (
        <Pressable
          key={s.numero}
          accessibilityRole="button"
          accessibilityLabel={`${s.nome}, ${s.para}, ${s.numero}`}
          onPress={() =>
            escolher({
              numero: s.numero,
              pergunta: s.pergunta,
              detalhe: `${s.para} · ${s.numero}`,
              marca: s.numero,
              corMarca: cor.sos,
            })
          }
          style={styles.servico}
        >
          <View style={styles.servicoTextos}>
            <Text style={[texto.action, { color: cor.inkInverse }]}>{s.nome}</Text>
            <Text style={[texto.caption, { color: cor.inkInverse, fontSize: 20 }]}>{s.para}</Text>
          </View>
          <Text style={styles.servicoNumero}>{s.numero}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

// O pedido de ajuda vai para a família na próxima sincronização. Falhar aqui não muda a ligação.
function avisarFamilia(contatoId: string) {
  const agora = Date.now();
  try {
    enfileirarEvento({
      id: `ajuda-${agora.toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      tipo: 'pedido_ajuda',
      ocorridoEm: new Date(agora).toISOString(),
      dados: { contatoId },
    });
  } catch {
    // Sem o módulo nativo: a ligação já foi feita.
  }
}

const styles = StyleSheet.create({
  rolagem: { flex: 1, backgroundColor: cor.surface },
  tela: {
    flexGrow: 1,
    backgroundColor: cor.surface,
    paddingHorizontal: espaco[5],
    paddingBottom: espaco[5],
    gap: espaco[3],
  },
  lista: { gap: espaco[3] },
  titulo: { color: cor.sos, fontSize: 40, lineHeight: 44 },
  responsavel: {
    minHeight: 112,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco[3],
    backgroundColor: cor.surfaceRaised,
    borderWidth: 3,
    borderColor: cor.ink,
    borderRadius: raio.lg,
    paddingVertical: espaco[3],
    paddingHorizontal: 16,
  },
  marca: { width: 68, height: 68, borderRadius: raio.full, alignItems: 'center', justifyContent: 'center' },
  responsavelTextos: { flex: 1, minWidth: 0, gap: 2 },
  telefone: {
    width: 60,
    height: 60,
    borderRadius: raio.full,
    backgroundColor: cor.fnLigar,
    alignItems: 'center',
    justifyContent: 'center',
  },
  semAjuda: {
    minHeight: 112,
    justifyContent: 'center',
    backgroundColor: cor.surfaceRaised,
    borderWidth: 2,
    borderColor: cor.border,
    borderRadius: raio.lg,
    paddingVertical: espaco[3],
    paddingHorizontal: 18,
  },
  secao: { color: cor.ink, fontSize: 22, marginTop: 4 },
  servico: {
    minHeight: 104,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: cor.sos,
    borderRadius: raio.lg,
    paddingVertical: 12,
    paddingHorizontal: 18,
  },
  servicoTextos: { flex: 1 },
  servicoNumero: { fontFamily: texto.title.fontFamily, fontSize: 36, color: cor.inkInverse },
  confirmacao: { flex: 1, alignItems: 'center', gap: espaco[3], paddingTop: 32 },
  marcaGrande: { width: 168, height: 168, borderRadius: raio.full, alignItems: 'center', justifyContent: 'center' },
  marcaGrandeTexto: { fontFamily: texto.title.fontFamily, fontSize: 64, color: cor.inkInverse },
  centro: { textAlign: 'center' },
  botoes: { gap: espaco[3], minHeight: tamanho.alvoMin },
});
