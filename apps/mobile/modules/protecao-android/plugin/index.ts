import { AndroidConfig, type ConfigPlugin, withAndroidManifest } from 'expo/config-plugins';

type Manifesto = AndroidConfig.Manifest.AndroidManifest;
type FiltroIntent = NonNullable<AndroidConfig.Manifest.ManifestActivity['intent-filter']>[number];

const SERVICO_TRIAGEM = 'com.saposidosos.protecao.TriagemService';
const SERVICO_CHAMADAS = 'com.saposidosos.protecao.ServicoChamadas';

const PERMISSOES = [
  'android.permission.USE_FULL_SCREEN_INTENT',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.ANSWER_PHONE_CALLS',
  // Discador padrão: ligar, falar com a API, mexer no áudio e ler o próprio número.
  'android.permission.CALL_PHONE',
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.READ_PHONE_NUMBERS',
];

const nome = (valor: string) => ({ $: { 'android:name': valor } });
const metadado = (valor: string) => ({ $: { 'android:name': valor, 'android:value': 'true' } });

/** Registra os serviços de triagem e de chamadas, as permissões, o discador e a tela inicial. */
export function aplicarManifesto(manifesto: Manifesto): Manifesto {
  AndroidConfig.Permissions.ensurePermissions(manifesto, PERMISSOES);

  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifesto);
  const nossos = [SERVICO_TRIAGEM, SERVICO_CHAMADAS];
  const servicos = (app.service ?? []).filter((s) => !nossos.includes(s.$['android:name']));
  // O app desenha a tela da ligação e toca ele mesmo (IN_CALL_SERVICE_RINGING).
  servicos.push({
    $: {
      'android:name': SERVICO_CHAMADAS,
      'android:permission': 'android.permission.BIND_INCALL_SERVICE',
      'android:exported': 'true',
    },
    'meta-data': [metadado('android.telecom.IN_CALL_SERVICE_UI'), metadado('android.telecom.IN_CALL_SERVICE_RINGING')],
    'intent-filter': [{ action: [nome('android.telecom.InCallService')] }],
  } as unknown as NonNullable<typeof app.service>[number]);
  servicos.push({
    $: {
      'android:name': SERVICO_TRIAGEM,
      'android:permission': 'android.permission.BIND_SCREENING_SERVICE',
      'android:exported': 'true',
    },
    'intent-filter': [{ action: [nome('android.telecom.CallScreeningService')] }],
  });
  app.service = servicos;

  const atividade = AndroidConfig.Manifest.getMainActivityOrThrow(manifesto);
  const ehFiltroHome = (f: FiltroIntent) =>
    (f.category ?? []).some((c) => c.$['android:name'] === 'android.intent.category.HOME');
  const ehFiltroDial = (f: FiltroIntent) =>
    (f.action ?? []).some((a) => a.$['android:name'] === 'android.intent.action.DIAL');
  const filtros = (atividade['intent-filter'] ?? []).filter((f) => !ehFiltroHome(f) && !ehFiltroDial(f));
  filtros.push({
    action: [nome('android.intent.action.MAIN')],
    category: [nome('android.intent.category.HOME'), nome('android.intent.category.DEFAULT')],
  });
  // Exigido para ser o discador padrão: DIAL sem dados e DIAL com tel:.
  filtros.push({
    action: [nome('android.intent.action.DIAL')],
    category: [nome('android.intent.category.DEFAULT')],
  });
  filtros.push({
    action: [nome('android.intent.action.DIAL')],
    category: [nome('android.intent.category.DEFAULT')],
    data: [{ $: { 'android:scheme': 'tel' } }],
  });
  atividade['intent-filter'] = filtros;

  // Android 11+: sem declarar o pacote, getLaunchIntentForPackage('com.whatsapp') devolve null.
  type Consultas = { package?: { $: { 'android:name': string } }[] };
  const raiz = manifesto.manifest as unknown as { queries?: Consultas[] };
  const consultas = raiz.queries ?? [{}];
  const jaTem = consultas.some((q) => (q.package ?? []).some((p) => p.$['android:name'] === 'com.whatsapp'));
  if (!jaTem) {
    consultas[0].package = [...(consultas[0].package ?? []), { $: { 'android:name': 'com.whatsapp' } }];
  }
  raiz.queries = consultas;

  return manifesto;
}

const withProtecaoAndroid: ConfigPlugin = (config) =>
  withAndroidManifest(config, (config) => {
    config.modResults = aplicarManifesto(config.modResults);
    return config;
  });

export default withProtecaoAndroid;
