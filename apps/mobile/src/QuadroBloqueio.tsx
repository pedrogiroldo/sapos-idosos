import { Lock, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { liberar, type EstadoBloqueio } from '../modules/protecao-android';
import { CONTATO_AJUDA } from './contatoAjuda';
import { senior } from './temaSenior';

// Paleta do Launcher Sênior, como os outros cartões da tela inicial (CartaoPerdida, FaixaCelular).
const { cor, texto, espaco, raio, tamanho } = senior;

// A ligação comum nunca é bloqueada: estes números ficam sempre à mão.
const EMERGENCIA = [
  { rotulo: 'Polícia · 190', tel: '190' },
  { rotulo: 'SAMU · 192', tel: '192' },
  { rotulo: 'Bombeiros · 193', tel: '193' },
];

const AVISOS = {
  codigo_errado: 'Código errado. Peça o código ao responsável.',
  travado: 'Muitas tentativas. Espere 5 minutos e tente de novo.',
} as const;

const ligar = (tel: string) => Linking.openURL(`tel:${tel}`).catch(() => undefined);

// Quadro da tela inicial enquanto WhatsApp, Facebook e SMS estão pausados depois de um golpe.
// O resto do celular continua funcionando.
export function QuadroBloqueio({ estado }: { estado: EstadoBloqueio }) {
  return (
    <View testID="quadro-bloqueio" style={styles.quadro}>
      <View style={styles.titulo}>
        <Lock size={32} color={cor.sos} strokeWidth={2.4} />
        <Text style={[texto.label, styles.flex, { color: cor.ink }]}>WhatsApp, Facebook e SMS estão pausados.</Text>
      </View>
      {estado.motivo ? <Text style={[texto.label, styles.motivo]}>{estado.motivo}</Text> : null}
      {estado.frase ? <Text style={[texto.body, { color: cor.ink }]}>{estado.frase}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ligar para o ${CONTATO_AJUDA.nome}`}
        onPress={() => ligar(CONTATO_AJUDA.telefone)}
        style={[styles.botao, styles.ligar]}
      >
        <Phone size={28} color={cor.inkInverse} strokeWidth={2.4} />
        <Text style={[texto.label, { color: cor.inkInverse }]}>{`Ligar para o ${CONTATO_AJUDA.nome}`}</Text>
      </Pressable>
      <View style={styles.linha}>
        {EMERGENCIA.map((c) => (
          <Pressable
            key={c.tel}
            accessibilityRole="button"
            accessibilityLabel={c.rotulo}
            onPress={() => ligar(c.tel)}
            style={[styles.botao, styles.contorno, styles.flex]}
          >
            <Text style={[texto.label, { color: cor.ink }]}>{c.tel}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// Pé da tela inicial: só o responsável libera, com o código de destravar de 4 dígitos que ele vê no app dele.
export function AreaLiberar({ aoLiberar }: { aoLiberar: () => void }) {
  const [pedindoCodigo, setPedindoCodigo] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);

  // Só confere com os 4 dígitos: cada conferência conta tentativa, e 5 erros travam por 5 min
  // (o mesmo contador do destravar do launcher).
  const completo = /^\d{4}$/.test(codigo.trim());

  const tentarLiberar = () => {
    if (!completo) return;
    const resultado = liberar(codigo.trim());
    if (resultado === 'liberado') {
      aoLiberar();
      return;
    }
    setCodigo('');
    setAviso(AVISOS[resultado]);
  };

  if (!pedindoCodigo) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Responsável: liberar"
        onPress={() => setPedindoCodigo(true)}
        style={[styles.botao, styles.contorno]}
      >
        <Text style={[texto.label, { color: cor.ink }]}>Responsável: liberar</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.codigo}>
      <TextInput
        accessibilityLabel="Código de 4 números"
        value={codigo}
        onChangeText={setCodigo}
        keyboardType="number-pad"
        maxLength={4}
        style={[texto.action, styles.campo]}
      />
      {aviso ? <Text style={[texto.body, { color: cor.sos }]}>{aviso}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Liberar"
        accessibilityState={{ disabled: !completo }}
        disabled={!completo}
        onPress={tentarLiberar}
        style={[styles.botao, completo ? styles.ligar : styles.desabilitado]}
      >
        <Text style={[texto.label, { color: cor.inkInverse }]}>Liberar</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  quadro: {
    gap: espaco[3],
    padding: espaco[4],
    backgroundColor: cor.surfaceRaised,
    borderWidth: 3,
    borderColor: cor.sos,
    borderRadius: raio.lg,
  },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espaco[3] },
  motivo: { color: cor.sos },
  flex: { flex: 1 },
  linha: { flexDirection: 'row', gap: espaco[2] },
  codigo: { gap: espaco[3] },
  botao: {
    minHeight: tamanho.alvoMin,
    borderRadius: raio.md,
    flexDirection: 'row',
    gap: espaco[2],
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: espaco[3],
  },
  ligar: { backgroundColor: cor.fnLigar },
  desabilitado: { backgroundColor: cor.desabilitado },
  contorno: { backgroundColor: cor.surfaceRaised, borderWidth: 3, borderColor: cor.ink },
  campo: {
    minHeight: tamanho.alvoMin,
    color: cor.ink,
    backgroundColor: cor.surfaceRaised,
    borderWidth: 3,
    borderColor: cor.ink,
    borderRadius: raio.md,
    paddingHorizontal: espaco[4],
    letterSpacing: 12,
    textAlign: 'center',
  },
});
