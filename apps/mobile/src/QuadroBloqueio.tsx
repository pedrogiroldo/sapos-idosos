import { Lock, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { liberar, type EstadoBloqueio } from '../modules/protecao-android';
import { CONTATO_AJUDA } from './contatoAjuda';
import { radius, size, space, type } from './theme';
import { useTema } from './useTema';

// A ligação comum nunca é bloqueada: estes números ficam sempre à mão.
const EMERGENCIA = [
  { rotulo: 'Polícia · 190', tel: '190' },
  { rotulo: 'SAMU · 192', tel: '192' },
  { rotulo: 'Bombeiros · 193', tel: '193' },
];

const AVISOS = {
  codigo_errado: 'Código errado. Peça um código novo ao responsável.',
  travado: 'Muitas tentativas. Espere 5 minutos e tente de novo.',
} as const;

const ligar = (tel: string) => Linking.openURL(`tel:${tel}`).catch(() => undefined);

// Quadro da tela inicial enquanto WhatsApp, Facebook e SMS estão pausados depois de um golpe.
// O resto do celular continua funcionando.
export function QuadroBloqueio({ estado }: { estado: EstadoBloqueio }) {
  const tema = useTema();
  return (
    <View style={[styles.quadro, { backgroundColor: tema.dangerSoft }]}>
      <View style={styles.titulo}>
        <Lock size={28} color={tema.danger} strokeWidth={2.2} />
        <Text style={[type.pAction, styles.flex, { color: tema.dangerInk }]}>
          WhatsApp, Facebook e SMS estão pausados.
        </Text>
      </View>
      {estado.motivo ? <Text style={[type.pBody, { color: tema.dangerInk }]}>{estado.motivo}</Text> : null}
      {estado.frase ? <Text style={[type.pBody, { color: tema.ink }]}>{estado.frase}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ligar para o ${CONTATO_AJUDA.nome}`}
        onPress={() => ligar(CONTATO_AJUDA.telefone)}
        style={[styles.botao, { backgroundColor: tema.safe }]}
      >
        <Phone size={24} color={tema.onSafe} strokeWidth={2.2} />
        <Text style={[type.pAction, { color: tema.onSafe }]}>{`Ligar para o ${CONTATO_AJUDA.nome}`}</Text>
      </Pressable>
      <View style={styles.linha}>
        {EMERGENCIA.map((c) => (
          <Pressable
            key={c.tel}
            accessibilityRole="button"
            accessibilityLabel={c.rotulo}
            onPress={() => ligar(c.tel)}
            style={[styles.botao, styles.flex, { backgroundColor: tema.surfaceCard }]}
          >
            <Text style={[type.pAction, { color: tema.ink }]}>{c.tel}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// Pé da tela inicial: só o responsável libera, com o código de destravar de 4 dígitos que ele vê no app dele.
export function AreaLiberar({ aoLiberar }: { aoLiberar: () => void }) {
  const tema = useTema();
  const [pedindoCodigo, setPedindoCodigo] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);

  const tentarLiberar = () => {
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
        style={[styles.botao, { backgroundColor: tema.fill }]}
      >
        <Text style={[type.pAction, { color: tema.ink }]}>Responsável: liberar</Text>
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
        style={[styles.campo, type.pAction, { color: tema.ink, backgroundColor: tema.surfaceCard }]}
      />
      {aviso ? <Text style={[type.pBody, { color: tema.dangerInk }]}>{aviso}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Liberar"
        onPress={tentarLiberar}
        style={[styles.botao, { backgroundColor: tema.brand }]}
      >
        <Text style={[type.pAction, { color: tema.onBrand }]}>Liberar</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  quadro: { borderRadius: radius.lg, padding: space[4], gap: space[3] },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  flex: { flex: 1 },
  linha: { flexDirection: 'row', gap: space[2] },
  codigo: { gap: space[3] },
  campo: { minHeight: size.targetProtected, borderRadius: radius.md, paddingHorizontal: space[4], letterSpacing: 8 },
  botao: {
    minHeight: size.targetProtected,
    borderRadius: radius.full,
    flexDirection: 'row',
    gap: space[2],
    alignItems: 'center',
    justifyContent: 'center',
  },
});
