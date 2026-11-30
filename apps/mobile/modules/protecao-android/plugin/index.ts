import { AndroidConfig, type ConfigPlugin, withAndroidManifest } from 'expo/config-plugins';

type Manifesto = AndroidConfig.Manifest.AndroidManifest;
type FiltroIntent = NonNullable<AndroidConfig.Manifest.ManifestActivity['intent-filter']>[number];

const SERVICO_TRIAGEM = 'com.saposidosos.protecao.TriagemService';

const SERVICO_CHAMADA = 'com.saposidosos.protecao.SaposInCallService';
const ATIVIDADE_CHAMADA = 'com.saposidosos.protecao.ChamadaActivity';
const RECEIVER_PERDIDAS = 'com.saposidosos.protecao.PerdidasReceiver';
const RECEIVER_ACOES = 'com.saposidosos.protecao.AcoesLigacaoReceiver';

const PERMISSOES = [
  'android.permission.READ_PHONE_STATE',
  'android.permission.READ_CALL_LOG',
  'android.permission.WAKE_LOCK',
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
  const servicos = (app.service ?? []).filter(
    (s) => s.$['android:name'] !== SERVICO_TRIAGEM && s.$['android:name'] !== SERVICO_CHAMADA,
  );
  servicos.push({
    $: {
      'android:name': SERVICO_TRIAGEM,
      'android:permission': 'android.permission.BIND_SCREENING_SERVICE',
      'android:exported': 'true',
    },
    'intent-filter': [{ action: [nome('android.telecom.CallScreeningService')] }],
  });
  // UI de chamada do telefone padrão. Sem IN_CALL_SERVICE_RINGING: o Android continua tocando o toque.
  servicos.push(
    {
      $: {
        'android:name': SERVICO_CHAMADA,
        'android:permission': 'android.permission.BIND_INCALL_SERVICE',
        'android:exported': 'true',
      },
      'meta-data': [{ $: { 'android:name': 'android.telecom.IN_CALL_SERVICE_UI', 'android:value': 'true' } }],
      'intent-filter': [{ action: [nome('android.telecom.InCallService')] }],
    } as (typeof servicos)[number],
  );
  app.service = servicos;

  app.activity = [
    ...(app.activity ?? []).filter((a) => a.$['android:name'] !== ATIVIDADE_CHAMADA),
    {
      $: {
        'android:name': ATIVIDADE_CHAMADA,
        'android:exported': 'false',
        'android:showWhenLocked': 'true',
        'android:turnScreenOn': 'true',
        'android:launchMode': 'singleInstance',
        'android:excludeFromRecents': 'true',
        'android:taskAffinity': 'com.saposidosos.app.chamada',
        'android:screenOrientation': 'portrait',
      },
    } as NonNullable<typeof app.activity>[number],
  ];

  // Exported porque o Telecom envia; os extras não são confiáveis: PerdidasReceiver confere no CallLog.
  type Receiver = {
    $: Record<string, string>;
    'intent-filter'?: { action: { $: { 'android:name': string } }[] }[];
  };
  const dono = app as unknown as { receiver?: Receiver[] };
  dono.receiver = [
    ...(dono.receiver ?? []).filter(
      (r) => r.$['android:name'] !== RECEIVER_PERDIDAS && r.$['android:name'] !== RECEIVER_ACOES,
    ),
    {
      $: { 'android:name': RECEIVER_PERDIDAS, 'android:exported': 'true' },
      'intent-filter': [{ action: [nome('android.telecom.action.SHOW_MISSED_CALLS_NOTIFICATION')] }],
    },
    // Botões Atender/Recusar da notificação: intent explícito, só o próprio app chama.
    { $: { 'android:name': RECEIVER_ACOES, 'android:exported': 'false' } },
  ];

  const atividade = AndroidConfig.Manifest.getMainActivityOrThrow(manifesto);
  const ehFiltroHome = (f: FiltroIntent) =>
    (f.category ?? []).some((c) => c.$['android:name'] === 'android.intent.category.HOME');
  const ehFiltroDial = (f: FiltroIntent) =>
    (f.action ?? []).some((a) => a.$['android:name'] === 'android.intent.action.DIAL');
  const filtros = (atividade['intent-filter'] ?? []).filter((f) => !ehFiltroHome(f) && !ehFiltroDial(f));
  // Requisito do papel de Telefone: discar com e sem número (tel:).
  filtros.push(
    {
      action: [nome('android.intent.action.DIAL')],
      category: [nome('android.intent.category.DEFAULT')],
    },
    {
      action: [nome('android.intent.action.DIAL')],
      category: [nome('android.intent.category.DEFAULT')],
      data: [{ $: { 'android:scheme': 'tel' } }],
    } as FiltroIntent,
  );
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
