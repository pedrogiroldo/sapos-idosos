import { router, useLocalSearchParams } from 'expo-router';
import { Eye, EyeOff, Wifi } from 'lucide-react-native';
import { useContext, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { explicouSalvarRede } from '../modules/protecao-android';
import { Botao } from '../src/componentes/Botao';
import { Voltar } from '../src/componentes/Voltar';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;
const MINIMO_WPA = 8;
const DICA = 'A senha costuma estar numa etiqueta no aparelho da internet.';

function jaExplicou(): boolean {
  try {
    return explicouSalvarRede();
  } catch {
    return false;
  }
}

export default function WifiSenha() {
  const { nome = '' } = useLocalSearchParams<{ nome?: string }>();
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 8;
  const [senha, setSenha] = useState('');
  const [mostrar, setMostrar] = useState(false);

  const conectar = () =>
    router.push({
      pathname: jaExplicou() ? '/wifi-resultado' : '/wifi-confirmar',
      params: { nome, senha },
    });

  return (
    <View style={[styles.tela, { paddingTop: topo }]}>
      <Voltar />
      <View>
        <Text style={[texto.title, { color: cor.ink }]}>Senha da internet</Text>
        <Text style={[texto.label, { color: cor.inkMuted }]}>{nome}</Text>
      </View>
      <Text nativeID="dica-senha" style={[texto.caption, { color: cor.inkMuted }]}>
        {DICA}
      </Text>
      <TextInput
        accessibilityLabel={DICA}
        aria-labelledby="dica-senha"
        value={senha}
        onChangeText={setSenha}
        secureTextEntry={!mostrar}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        style={[texto.action, styles.campo]}
      />
      <Botao
        rotulo={mostrar ? 'Esconder a senha' : 'Mostrar a senha'}
        variante="contorno"
        Icone={mostrar ? EyeOff : Eye}
        onPress={() => setMostrar((m) => !m)}
      />
      <Botao rotulo="Conectar" Icone={Wifi} onPress={conectar} desabilitado={senha.length < MINIMO_WPA} />
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: cor.surface,
    paddingHorizontal: espaco[4],
    paddingBottom: espaco[5],
    gap: espaco[3],
  },
  campo: {
    height: 80,
    paddingHorizontal: 18,
    borderWidth: 3,
    borderColor: cor.ink,
    borderRadius: raio.md,
    backgroundColor: cor.surfaceRaised,
    color: cor.ink,
  },
});
