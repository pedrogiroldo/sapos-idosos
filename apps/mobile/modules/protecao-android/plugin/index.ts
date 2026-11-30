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

const ATIVIDADE_CHAMADA = 'com.saposidosos.protecao.ChamadaActivity';
const RECEIVER_PERDIDAS = 'com.saposidosos.protecao.PerdidasReceiver';
const RECEIVER_ACOES = 'com.saposidosos.protecao.AcoesLigacaoReceiver';

const PERMISSOES = [
  'android.permission.READ_PHONE_STATE',
  'android.permission.READ_CALL_LOG',
  // Também segura o celular acordado enquanto a análise do WhatsApp (HeadlessJsTaskService) roda.
  'android.permission.WAKE_LOCK',
  'android.permission.USE_FULL_SCREEN_INTENT',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.ANSWER_PHONE_CALLS',
  // Discador padrão: ligar, falar com a API, mexer no áudio e ler o próprio número.
  'android.permission.CALL_PHONE',
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.READ_PHONE_NUMBERS',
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
  type ItemNome = { $: { 'android:name': string } };
  type Consultas = { package?: ItemNome[]; intent?: { action: ItemNome[]; category?: ItemNome[] }[] };
  const raiz = manifesto.manifest as unknown as { queries?: Consultas[] };
  const consultas = raiz.queries ?? [{}];
  const declarados = new Set(consultas.flatMap((q) => (q.package ?? []).map((p) => p.$['android:name'])));
  const faltam = PACOTES_CONSULTADOS.filter((p) => !declarados.has(p));
  consultas[0].package = [...(consultas[0].package ?? []), ...faltam.map((p) => ({ $: { 'android:name': p } }))];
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
      // Com o leitor do WhatsApp também na lista da Acessibilidade, cada um tem o seu nome.
      'android:label': '@string/vigia_nome',
    },
    'intent-filter': [{ action: [nome('android.accessibilityservice.AccessibilityService')] }],
    'meta-data': [{ $: { 'android:name': 'android.accessibilityservice', 'android:resource': '@xml/vigia' } }],
  } as Componente);
  // Só responde se há notificação do WhatsApp, para a tela de bloqueio (não lê título nem texto).
  appComp.service = registrar(appComp.service, {
    $: {
      'android:name': `${PACOTE}OuvinteNotificacoes`,
      'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
      'android:exported': 'true',
      'android:label': '@string/ouvinte_nome',
    },
    'intent-filter': [{ action: [nome('android.service.notification.NotificationListenerService')] }],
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
