import { AndroidConfig, type ConfigPlugin, withAndroidManifest } from 'expo/config-plugins';

type Manifesto = AndroidConfig.Manifest.AndroidManifest;
type FiltroIntent = NonNullable<AndroidConfig.Manifest.ManifestActivity['intent-filter']>[number];

const SERVICO_TRIAGEM = 'com.saposidosos.protecao.TriagemService';

const PERMISSOES = [
  'android.permission.USE_FULL_SCREEN_INTENT',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.ANSWER_PHONE_CALLS',
  'android.permission.CALL_PHONE',
  // Alarmes próprios.
  'android.permission.USE_EXACT_ALARM',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  // Wi-Fi no app.
  'android.permission.ACCESS_WIFI_STATE',
  'android.permission.CHANGE_WIFI_STATE',
  'android.permission.ACCESS_FINE_LOCATION',
];

const PACOTE = 'com.saposidosos.protecao.';

type Componente = {
  $: Record<string, string>;
  'intent-filter'?: FiltroIntent[];
  'meta-data'?: { $: Record<string, string> }[];
};

/** Troca (ou acrescenta) o componente com o mesmo android:name, para o plugin poder rodar duas vezes. */
function registrar(lista: Componente[] | undefined, componente: Componente): Componente[] {
  const nome = componente.$['android:name'];
  return [...(lista ?? []).filter((c) => c.$['android:name'] !== nome), componente];
}

const nome = (valor: string) => ({ $: { 'android:name': valor } });

/** Registra o serviço de triagem, as permissões e a opção de ser a tela inicial. */
export function aplicarManifesto(manifesto: Manifesto): Manifesto {
  AndroidConfig.Permissions.ensurePermissions(manifesto, PERMISSOES);

  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifesto);
  const servicos = (app.service ?? []).filter((s) => s.$['android:name'] !== SERVICO_TRIAGEM);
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
  const filtros = (atividade['intent-filter'] ?? []).filter((f) => !ehFiltroHome(f));
  filtros.push({
    action: [nome('android.intent.action.MAIN')],
    category: [nome('android.intent.category.HOME'), nome('android.intent.category.DEFAULT')],
  });
  atividade['intent-filter'] = filtros;

  // Android 11+: sem declarar o pacote, getLaunchIntentForPackage('com.whatsapp') devolve null.
  type ItemNome = { $: { 'android:name': string } };
  type Consultas = { package?: ItemNome[]; intent?: { action: ItemNome[]; category?: ItemNome[] }[] };
  const raiz = manifesto.manifest as unknown as { queries?: Consultas[] };
  const consultas = raiz.queries ?? [{}];
  const jaTem = consultas.some((q) => (q.package ?? []).some((p) => p.$['android:name'] === 'com.whatsapp'));
  if (!jaTem) {
    consultas[0].package = [...(consultas[0].package ?? []), { $: { 'android:name': 'com.whatsapp' } }];
  }
  // Android 11+: o app (câmera de vídeo) e o vigia (câmera, galeria, telas iniciais, configurações)
  // só enxergam quem responde a estes intents se eles estiverem declarados aqui.
  const CONSULTAS: { acao: string; categoria?: string }[] = [
    { acao: 'android.media.action.VIDEO_CAPTURE' },
    { acao: 'android.media.action.STILL_IMAGE_CAMERA' },
    { acao: 'android.settings.SETTINGS' },
    { acao: 'android.telecom.InCallService' },
    { acao: 'android.intent.action.MAIN', categoria: 'android.intent.category.APP_GALLERY' },
    { acao: 'android.intent.action.MAIN', categoria: 'android.intent.category.HOME' },
  ];
  for (const { acao, categoria } of CONSULTAS) {
    const igual = (i: { action: ItemNome[]; category?: ItemNome[] }) =>
      (i.action ?? []).some((a) => a.$['android:name'] === acao) &&
      (categoria
        ? (i.category ?? []).some((c) => c.$['android:name'] === categoria)
        : (i.category ?? []).length === 0);
    if (consultas.some((q) => (q.intent ?? []).some(igual))) continue;
    const item = categoria ? { action: [nome(acao)], category: [nome(categoria)] } : { action: [nome(acao)] };
    consultas[0].intent = [...(consultas[0].intent ?? []), item];
  }
  raiz.queries = consultas;

  // Até o Android 12 o alarme exato pede SCHEDULE_EXACT_ALARM; do 13 em diante vale USE_EXACT_ALARM.
  const permissoes = (manifesto.manifest['uses-permission'] ?? []).filter(
    (p) => p.$['android:name'] !== 'android.permission.SCHEDULE_EXACT_ALARM',
  );
  permissoes.push({
    $: { 'android:name': 'android.permission.SCHEDULE_EXACT_ALARM', 'android:maxSdkVersion': '32' },
  } as (typeof permissoes)[number]);
  // Android 13+: lista as redes sem usar a localização.
  const semPerto = permissoes.filter((p) => p.$['android:name'] !== 'android.permission.NEARBY_WIFI_DEVICES');
  semPerto.push({
    $: { 'android:name': 'android.permission.NEARBY_WIFI_DEVICES', 'android:usesPermissionFlags': 'neverForLocation' },
  } as (typeof permissoes)[number]);
  manifesto.manifest['uses-permission'] = semPerto;

  const appComp = app as unknown as { receiver?: Componente[]; service?: Componente[] };
  appComp.receiver = registrar(appComp.receiver, {
    $: { 'android:name': `${PACOTE}AlarmeReceiver`, 'android:exported': 'false' },
  });
  appComp.receiver = registrar(appComp.receiver, {
    $: { 'android:name': `${PACOTE}ReagendarReceiver`, 'android:exported': 'true' },
    'intent-filter': [
      {
        action: [
          nome('android.intent.action.BOOT_COMPLETED'),
          nome('android.intent.action.TIME_SET'),
          nome('android.intent.action.TIMEZONE_CHANGED'),
        ],
      },
    ],
  });
  appComp.service = registrar(appComp.service, {
    $: {
      'android:name': `${PACOTE}VigiaService`,
      'android:permission': 'android.permission.BIND_ACCESSIBILITY_SERVICE',
      'android:exported': 'true',
    },
    'intent-filter': [{ action: [nome('android.accessibilityservice.AccessibilityService')] }],
    'meta-data': [{ $: { 'android:name': 'android.accessibilityservice', 'android:resource': '@xml/vigia' } }],
  } as Componente);
  appComp.service = registrar(appComp.service, {
    $: {
      'android:name': `${PACOTE}AlarmeSomService`,
      'android:exported': 'false',
      'android:foregroundServiceType': 'mediaPlayback',
    },
  });

  return manifesto;
}

const withProtecaoAndroid: ConfigPlugin = (config) =>
  withAndroidManifest(config, (config) => {
    config.modResults = aplicarManifesto(config.modResults);
    return config;
  });

export default withProtecaoAndroid;
