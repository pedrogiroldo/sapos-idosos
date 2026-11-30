import { AndroidConfig, type ConfigPlugin, withAndroidManifest } from 'expo/config-plugins';

type Manifesto = AndroidConfig.Manifest.AndroidManifest;
type FiltroIntent = NonNullable<AndroidConfig.Manifest.ManifestActivity['intent-filter']>[number];

const SERVICO_TRIAGEM = 'com.saposidosos.protecao.TriagemService';
const SERVICO_LEITOR = 'com.saposidosos.protecao.LeitorWhatsappService';
const SERVICO_ANALISE = 'com.saposidosos.protecao.AnaliseTaskService';
const SERVICO_CHAMADAS = 'com.saposidosos.protecao.ServicoChamadas';

// Apps que o app abre ou que o bloqueio pausa: sem declarar, o Android 11+ esconde o pacote.
const PACOTES_CONSULTADOS = [
  'com.whatsapp',
  'com.facebook.katana',
  'com.facebook.orca',
  'com.google.android.apps.messaging',
  'com.samsung.android.messaging',
];

const PERMISSOES = [
  'android.permission.USE_FULL_SCREEN_INTENT',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.ANSWER_PHONE_CALLS',
  // O HeadlessJsTaskService segura o celular acordado enquanto a análise roda.
  'android.permission.WAKE_LOCK',
  // Discador padrão: ligar, falar com a API, mexer no áudio e ler o próprio número.
  'android.permission.CALL_PHONE',
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.READ_PHONE_NUMBERS',
];

const nome = (valor: string) => ({ $: { 'android:name': valor } });
const metadado = (valor: string) => ({ $: { 'android:name': valor, 'android:value': 'true' } });

/** Registra os serviços (triagem, leitor do WhatsApp, análise, chamadas), as permissões, o discador e a tela inicial. */
export function aplicarManifesto(manifesto: Manifesto): Manifesto {
  AndroidConfig.Permissions.ensurePermissions(manifesto, PERMISSOES);

  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifesto);
  const nossos = [SERVICO_TRIAGEM, SERVICO_LEITOR, SERVICO_ANALISE, SERVICO_CHAMADAS];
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
  // Lê só o WhatsApp aberto (configuração em res/xml/leitor_whatsapp.xml do módulo).
  servicos.push({
    $: {
      'android:name': SERVICO_LEITOR,
      'android:permission': 'android.permission.BIND_ACCESSIBILITY_SERVICE',
      'android:exported': 'false',
      'android:label': '@string/leitor_whatsapp_nome',
    },
    'intent-filter': [{ action: [nome('android.accessibilityservice.AccessibilityService')] }],
    'meta-data': [{ $: { 'android:name': 'android.accessibilityservice', 'android:resource': '@xml/leitor_whatsapp' } }],
  } as (typeof servicos)[number]);
  // Tarefa em segundo plano do React Native que analisa as mensagens lidas.
  servicos.push({ $: { 'android:name': SERVICO_ANALISE, 'android:exported': 'false' } });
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

  // Android 11+: sem declarar o pacote, getLaunchIntentForPackage devolve null.
  type Consultas = { package?: { $: { 'android:name': string } }[] };
  const raiz = manifesto.manifest as unknown as { queries?: Consultas[] };
  const consultas = raiz.queries ?? [{}];
  const declarados = new Set(consultas.flatMap((q) => (q.package ?? []).map((p) => p.$['android:name'])));
  const faltam = PACOTES_CONSULTADOS.filter((p) => !declarados.has(p));
  consultas[0].package = [...(consultas[0].package ?? []), ...faltam.map((p) => ({ $: { 'android:name': p } }))];
  raiz.queries = consultas;

  return manifesto;
}

const withProtecaoAndroid: ConfigPlugin = (config) =>
  withAndroidManifest(config, (config) => {
    config.modResults = aplicarManifesto(config.modResults);
    return config;
  });

export default withProtecaoAndroid;
