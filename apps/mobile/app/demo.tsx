import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import {
  adicionarNumeroTeste,
  bloquear,
  enfileirarEvento,
  assistenteLigada,
  definirRegra,
  devolverPapelDiscador,
  gravarContatos,
  regra as lerRegra,
  temPapelDiscador,
  totalNumeros,
  versaoBase,
  type Regra,
} from '../modules/protecao-android';
import { analisarMensagens } from '../src/analisarMensagens';
import { useVigia } from '../src/vigia';
import { CONTATOS_DEMO } from '../src/contatos';
import { alternarAssistente } from '../src/assistente';
import { usePermissoes } from '../src/estadoPermissoes';
import { escolherModo, lerPareado } from '../src/modo';
import { useRecomecar } from '../src/recomecar';
import { radius, size, space, type } from '../src/theme';
import { useTema } from '../src/useTema';

const simNao = (v: boolean) => (v ? 'sim' : 'não');

export default function Demo() {
  const tema = useTema();
  const { estado } = usePermissoes();
  const { estado: bloqueio } = useVigia();
  const [regra, setRegra] = useState<Regra>(() => lerRegra());
  const [total, setTotal] = useState(() => totalNumeros());
  const [numero, setNumero] = useState('');
  const [invalido, setInvalido] = useState(false);
  const [totalContatos, setTotalContatos] = useState<number | null>(null);
  const [pareado, setPareado] = useState(false);

  useEffect(() => {
    lerPareado()
      .then(setPareado)
      .catch(() => setPareado(false));
  }, []);

  const recomecar = useRecomecar();
  const [confirmandoTroca, setConfirmandoTroca] = useState(false);
  const usarComoFamilia = async () => {
    setConfirmandoTroca(false);
    await escolherModo('responsavel');
    recomecar('familia');
  };

  const [discador] = useState(() => temPapelDiscador());
  const [assistente, setAssistente] = useState(() => assistenteLigada());

  const mudarAssistente = (ligada: boolean) => {
    alternarAssistente(ligada);
    setAssistente(ligada);
  };

  const outraRegra: Regra = regra === 'avisar' ? 'bloquear' : 'avisar';
  const trocarRegra = () => {
    definirRegra(outraRegra);
    setRegra(outraRegra);
  };
  const adicionar = () => {
    if (!numero.trim()) return;
    adicionarNumeroTeste(numero.trim(), 'falso_banco');
    const novoTotal = totalNumeros();
    // O módulo ignora o que não parece número brasileiro; o total não muda.
    const entrou = novoTotal > total;
    setInvalido(!entrou);
    setTotal(novoTotal);
    if (entrou) setNumero('');
  };

  // Mensagem de golpe sintética pelo caminho real (regras, bloqueio, registro para a família), como
  // se o leitor da tela tivesse lido no WhatsApp. Cada toque é uma mensagem e uma conversa novas.
  const simularGolpe = async () => {
    const texto = 'Oi mãe, mudei de número. Salva esse. Preciso de um Pix de R$ 500 urgente, te devolvo amanhã.';
    const agora = Date.now();
    await analisarMensagens(
      { novas: [texto], contexto: [texto], chaves: [`demo-${agora}|${texto}`], conversa: `demo-${agora}` },
      { bloquear, registrar: enfileirarEvento, agora: Date.now },
    );
    router.replace('/inicio');
  };

  const gravar = (lista: typeof CONTATOS_DEMO) => {
    if (gravarContatos(lista)) setTotalContatos(lista.length);
  };

  const linhas = [
    `Versão da base: ${versaoBase()}`,
    `Números na base: ${total}`,
    ...(totalContatos === null ? [] : [`Contatos: ${totalContatos}`]),
    ...(bloqueio ? [`Bloqueio: ${simNao(bloqueio.ativo && bloqueio.vigiaLigado)}`] : []),
    ...(estado
      ? [
          `Tela inicial: ${simNao(estado.telaInicial)}`,
          `Triagem de chamadas: ${simNao(estado.triagem)}`,
          `Avisos: ${simNao(estado.avisar)}`,
          `Leitura do WhatsApp: ${simNao(estado.leitorWhatsapp)}`,
          `Desligar chamada: ${simNao(estado.encerrar)}`,
        ]
      : []),
  ];

  return (
    <ScrollView
      style={{ backgroundColor: tema.surfacePage }}
      contentContainerStyle={styles.conteudo}
      bounces={false}
      overScrollMode="never"
    >
      <Text style={[type.fTitle, { color: tema.ink }]}>Painel de demonstração</Text>
      {linhas.map((l) => (
        <Text key={l} style={[type.fBody, { color: tema.ink }]}>
          {l}
        </Text>
      ))}

      <Text style={[type.fBody, { color: tema.ink }]}>{`Regra: ${regra}`}</Text>
      {pareado ? (
        // Depois de pareado, a regra vem da família; trocar aqui faria os dois lados divergirem.
        <Text style={[type.fBody, { color: tema.inkMuted }]}>Quem muda é a família</Text>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={trocarRegra}
          style={[styles.botao, { backgroundColor: tema.brandSoft }]}
        >
          <Text style={[type.pAction, { color: tema.brandInk }]}>{`Trocar para ${outraRegra}`}</Text>
        </Pressable>
      )}

      <View style={styles.campo}>
        <TextInput
          value={numero}
          onChangeText={setNumero}
          placeholder="Número de teste"
          placeholderTextColor={tema.inkMuted}
          keyboardType="phone-pad"
          style={[type.fBody, styles.input, { color: tema.ink, backgroundColor: tema.surfaceCard }]}
        />
        <Pressable
          accessibilityRole="button"
          onPress={adicionar}
          style={[styles.botao, { backgroundColor: tema.brand }]}
        >
          <Text style={[type.pAction, { color: tema.onBrand }]}>Adicionar</Text>
        </Pressable>
        {invalido ? (
          <Text style={[type.fBody, { color: tema.dangerInk }]}>Número inválido. Use DDD + número.</Text>
        ) : null}
      </View>

      <View style={styles.linha}>
        <Text style={[type.fBody, styles.rotulo, { color: tema.ink }]}>Assistente atende desconhecidos</Text>
        <Switch
          accessibilityLabel="Assistente atende desconhecidos"
          value={assistente}
          onValueChange={mudarAssistente}
          disabled={!discador}
          trackColor={{ false: tema.fill, true: tema.brand }}
          thumbColor={tema.surfaceCard}
        />
      </View>
      {discador ? null : (
        <Text style={[type.fBody, { color: tema.dangerInk }]}>Falta virar o telefone padrão</Text>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/ligacoes-atendidas')}
        style={[styles.botao, { backgroundColor: tema.brandSoft }]}
      >
        <Text style={[type.pAction, { color: tema.brandInk }]}>Ligações atendidas</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/primeira-execucao?passo=assistente')}
        style={[styles.botao, { backgroundColor: tema.brandSoft }]}
      >
        <Text style={[type.pAction, { color: tema.brandInk }]}>Configurar a assistente</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => devolverPapelDiscador()}
        style={[styles.botao, { backgroundColor: tema.brandSoft }]}
      >
        <Text style={[type.pAction, { color: tema.brandInk }]}>Devolver o telefone ao aparelho</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={simularGolpe}
        style={[styles.botao, { backgroundColor: tema.brandSoft }]}
      >
        <Text style={[type.pAction, { color: tema.brandInk }]}>Simular golpe no WhatsApp</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => gravar(CONTATOS_DEMO)}
        style={[styles.botao, { backgroundColor: tema.brandSoft }]}
      >
        <Text style={[type.pAction, { color: tema.brandInk }]}>Colocar contatos de exemplo</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => gravar([])}
        style={[styles.botao, { backgroundColor: tema.brandSoft }]}
      >
        <Text style={[type.pAction, { color: tema.brandInk }]}>Tirar os contatos</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/parear')}
        style={[styles.botao, { backgroundColor: tema.brandSoft }]}
      >
        <Text style={[type.pAction, { color: tema.brandInk }]}>Mostrar código para a família</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => setConfirmandoTroca(true)}
        style={[styles.botao, { backgroundColor: tema.fill }]}
      >
        <Text style={[type.pAction, { color: tema.ink }]}>Usar como celular da família</Text>
      </Pressable>
      {confirmandoTroca ? (
        // Trocar o modo desfaz os pareamentos na API: só depois de confirmar.
        <View style={{ gap: 8 }}>
          <Text style={[type.fBody, { color: tema.ink }]}>
            Este celular deixa de ser protegido e a família para de acompanhar. Trocar mesmo assim?
          </Text>
          <Pressable accessibilityRole="button" onPress={usarComoFamilia} style={[styles.botao, { backgroundColor: tema.brandSoft }]}>
            <Text style={[type.pAction, { color: tema.brandInk }]}>Trocar</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setConfirmandoTroca(false)}
            style={[styles.botao, { backgroundColor: tema.fill }]}
          >
            <Text style={[type.pAction, { color: tema.ink }]}>Cancelar</Text>
          </Pressable>
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace('/inicio')}
        style={[styles.botao, { backgroundColor: tema.fill }]}
      >
        <Text style={[type.pAction, { color: tema.ink }]}>Voltar ao início</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  conteudo: { padding: space[5], paddingTop: space[12], paddingBottom: space[8], gap: space[3] },
  campo: { gap: space[3] },
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3], minHeight: size.targetProtected },
  rotulo: { flex: 1 },
  input: { minHeight: size.targetMin, borderRadius: radius.md, paddingHorizontal: space[4] },
  botao: {
    minHeight: size.targetProtected,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
