import type { AndroidConfig } from 'expo/config-plugins';

import { aplicarManifesto } from '..';

type Manifesto = AndroidConfig.Manifest.AndroidManifest;

function manifestoMinimo(): Manifesto {
  return {
    manifest: {
      $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
      'uses-permission': [{ $: { 'android:name': 'android.permission.INTERNET' } }],
      application: [
        {
          $: { 'android:name': '.MainApplication' },
          activity: [
            {
              $: { 'android:name': '.MainActivity' },
              'intent-filter': [
                {
                  action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
                  category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
                },
              ],
            },
          ],
        },
      ],
    },
  } as Manifesto;
}

const nomes = (itens?: { $: { 'android:name': string } }[]) =>
  (itens ?? []).map((item) => item.$['android:name']);

describe('plugin protecao-android', () => {
  it('registra o TriagemService com a permissão de triagem e o intent-filter', () => {
    const app = aplicarManifesto(manifestoMinimo()).manifest.application![0];
    const servicos = (app.service ?? []).filter(
      (s) => s.$['android:name'] === 'com.saposidosos.protecao.TriagemService',
    );
    expect(servicos).toHaveLength(1);
    const [servico] = servicos;
    expect(servico.$['android:permission']).toBe('android.permission.BIND_SCREENING_SERVICE');
    expect(servico.$['android:exported']).toBe('true');
    const acoes = (servico['intent-filter'] ?? []).flatMap((f) => nomes(f.action));
    expect(acoes).toContain('android.telecom.CallScreeningService');
  });

  it('pede as permissões de alerta e de encerrar chamada, sem perder as existentes', () => {
    const permissoes = nomes(aplicarManifesto(manifestoMinimo()).manifest['uses-permission']);
    expect(permissoes).toEqual(
      expect.arrayContaining([
        'android.permission.INTERNET',
        'android.permission.USE_FULL_SCREEN_INTENT',
        'android.permission.POST_NOTIFICATIONS',
        'android.permission.ANSWER_PHONE_CALLS',
        'android.permission.CALL_PHONE',
        'android.permission.READ_PHONE_STATE',
        'android.permission.READ_CALL_LOG',
      ]),
    );
  });

  it('deixa a MainActivity ser escolhida como tela inicial', () => {
    const atividade = aplicarManifesto(manifestoMinimo()).manifest.application![0].activity![0];
    const filtroHome = (atividade['intent-filter'] ?? []).find((f) =>
      nomes(f.category).includes('android.intent.category.HOME'),
    );
    expect(filtroHome).toBeDefined();
    expect(nomes(filtroHome!.action)).toContain('android.intent.action.MAIN');
    expect(nomes(filtroHome!.category)).toContain('android.intent.category.DEFAULT');
  });

  it('mantém o intent-filter MAIN + LAUNCHER da MainActivity', () => {
    const atividade = aplicarManifesto(manifestoMinimo()).manifest.application![0].activity![0];
    const filtroLauncher = (atividade['intent-filter'] ?? []).find((f) =>
      nomes(f.category).includes('android.intent.category.LAUNCHER'),
    );
    expect(filtroLauncher).toBeDefined();
    expect(nomes(filtroLauncher!.action)).toContain('android.intent.action.MAIN');
  });

  it('registra o ServicoChamadas como InCallService com interface e toque próprios', () => {
    const app = aplicarManifesto(manifestoMinimo()).manifest.application![0];
    const servicos = (app.service ?? []).filter(
      (s) => s.$['android:name'] === 'com.saposidosos.protecao.ServicoChamadas',
    );
    expect(servicos).toHaveLength(1);
    const [servico] = servicos as unknown as {
      $: Record<string, string>;
      'meta-data'?: { $: Record<string, string> }[];
      'intent-filter'?: { action?: { $: { 'android:name': string } }[] }[];
    }[];
    expect(servico.$['android:permission']).toBe('android.permission.BIND_INCALL_SERVICE');
    expect(servico.$['android:exported']).toBe('true');
    const metadados = Object.fromEntries(
      (servico['meta-data'] ?? []).map((m) => [m.$['android:name'], m.$['android:value']]),
    );
    expect(metadados).toEqual({
      'android.telecom.IN_CALL_SERVICE_UI': 'true',
      'android.telecom.IN_CALL_SERVICE_RINGING': 'true',
    });
    const acoes = (servico['intent-filter'] ?? []).flatMap((f) => nomes(f.action));
    expect(acoes).toContain('android.telecom.InCallService');
  });

  it('deixa a MainActivity atender DIAL, com e sem tel:', () => {
    const atividade = aplicarManifesto(manifestoMinimo()).manifest.application![0].activity![0];
    const filtrosDial = (atividade['intent-filter'] ?? []).filter((f) =>
      nomes(f.action).includes('android.intent.action.DIAL'),
    );
    expect(filtrosDial).toHaveLength(2);
    for (const filtro of filtrosDial) {
      expect(nomes(filtro.category)).toContain('android.intent.category.DEFAULT');
    }
    const esquemas = filtrosDial.map((f) =>
      (f.data ?? []).map((d) => (d.$ as Record<string, string>)['android:scheme']),
    );
    expect(esquemas).toEqual(expect.arrayContaining([[], ['tel']]));
  });

  it('pede as permissões do discador', () => {
    const permissoes = nomes(aplicarManifesto(manifestoMinimo()).manifest['uses-permission']);
    expect(permissoes).toEqual(
      expect.arrayContaining([
        'android.permission.CALL_PHONE',
        'android.permission.INTERNET',
        'android.permission.ACCESS_NETWORK_STATE',
        'android.permission.MODIFY_AUDIO_SETTINGS',
        'android.permission.READ_PHONE_NUMBERS',
      ]),
    );
  });

  it('não duplica nada quando aplicado duas vezes', () => {
    const manifesto = aplicarManifesto(aplicarManifesto(manifestoMinimo()));
    const app = manifesto.manifest.application![0];
    expect(
      (app.service ?? []).filter((s) => s.$['android:name'] === 'com.saposidosos.protecao.TriagemService'),
    ).toHaveLength(1);
    const permissoes = nomes(manifesto.manifest['uses-permission']);
    expect(new Set(permissoes).size).toBe(permissoes.length);
    const filtros = app.activity![0]['intent-filter'] ?? [];
    const filtrosHome = filtros.filter((f) => nomes(f.category).includes('android.intent.category.HOME'));
    expect(filtrosHome).toHaveLength(1);
    const filtrosDial = filtros.filter((f) => nomes(f.action).includes('android.intent.action.DIAL'));
    expect(filtrosDial).toHaveLength(2);
  });

  it('declara o pacote do WhatsApp em queries, uma só vez', () => {
    const uma = aplicarManifesto(manifestoMinimo());
    const duas = aplicarManifesto(uma);
    const queries = (duas.manifest as unknown as { queries: unknown[] }).queries;
    const pacotes = JSON.stringify(queries).match(/"android:name":"com\.whatsapp"/g);
    expect(pacotes).toHaveLength(1);
  });

  it('registra o leitor do WhatsApp como serviço de acessibilidade, sem exportar', () => {
    const app = aplicarManifesto(manifestoMinimo()).manifest.application![0];
    const leitor = (app.service ?? []).find(
      (s) => s.$['android:name'] === 'com.saposidosos.protecao.LeitorWhatsappService',
    );
    expect(leitor).toBeDefined();
    expect(leitor!.$['android:permission']).toBe('android.permission.BIND_ACCESSIBILITY_SERVICE');
    expect(leitor!.$['android:exported']).toBe('false');
    const acoes = (leitor!['intent-filter'] ?? []).flatMap((f) => nomes(f.action));
    expect(acoes).toContain('android.accessibilityservice.AccessibilityService');
    const meta = (leitor as unknown as { 'meta-data': { $: Record<string, string> }[] })['meta-data'];
    expect(meta).toEqual([
      { $: { 'android:name': 'android.accessibilityservice', 'android:resource': '@xml/leitor_whatsapp' } },
    ]);
  });

  it('pede WAKE_LOCK: sem ela a análise em segundo plano derruba o app', () => {
    const permissoes = nomes(aplicarManifesto(manifestoMinimo()).manifest['uses-permission']);
    expect(permissoes).toContain('android.permission.WAKE_LOCK');
  });

  it('registra o serviço da análise em segundo plano', () => {
    const app = aplicarManifesto(manifestoMinimo()).manifest.application![0];
    expect(nomes(app.service)).toContain('com.saposidosos.protecao.AnaliseTaskService');
  });

  it('declara em queries os apps que o bloqueio pausa', () => {
    const queries = JSON.stringify((aplicarManifesto(manifestoMinimo()).manifest as unknown as { queries: unknown[] }).queries);
    for (const pacote of [
      'com.whatsapp',
      'com.facebook.katana',
      'com.facebook.orca',
      'com.google.android.apps.messaging',
      'com.samsung.android.messaging',
    ]) {
      expect(queries).toContain(`"android:name":"${pacote}"`);
    }
  });

  it('declara em queries a câmera de vídeo, mantendo o WhatsApp, sem o relógio', () => {
    const uma = aplicarManifesto(manifestoMinimo());
    const duas = aplicarManifesto(uma);
    const texto = JSON.stringify((duas.manifest as unknown as { queries: unknown[] }).queries);
    expect(texto.match(/"android:name":"android\.media\.action\.VIDEO_CAPTURE"/g)).toHaveLength(1);
    expect(texto).not.toContain('VIDEO_CAMERA');
    expect(texto).not.toContain('SHOW_ALARMS');
    expect(texto).toContain('com.whatsapp');
  });

  describe('alarmes', () => {
    const R = 'com.saposidosos.protecao.';
    it('registra alarmes no manifesto', () => {
      const m = aplicarManifesto(manifestoMinimo()).manifest;
      const permissoes = m['uses-permission'] ?? [];
      expect(nomes(permissoes)).toEqual(
        expect.arrayContaining([
          'android.permission.USE_EXACT_ALARM',
          'android.permission.SCHEDULE_EXACT_ALARM',
          'android.permission.RECEIVE_BOOT_COMPLETED',
          'android.permission.FOREGROUND_SERVICE',
          'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
        ]),
      );
      const agendar = permissoes.find((p) => p.$['android:name'] === 'android.permission.SCHEDULE_EXACT_ALARM')!;
      expect((agendar.$ as Record<string, string>)['android:maxSdkVersion']).toBe('32');

      const app = m.application![0];
      const receptores = app.receiver ?? [];
      const disparo = receptores.find((r) => r.$['android:name'] === `${R}AlarmeReceiver`)!;
      expect(disparo.$['android:exported']).toBe('false');
      const reagendar = receptores.find((r) => r.$['android:name'] === `${R}ReagendarReceiver`)!;
      expect(reagendar.$['android:exported']).toBe('true');
      expect((reagendar['intent-filter'] ?? []).flatMap((f) => nomes(f.action))).toEqual(
        expect.arrayContaining([
          'android.intent.action.BOOT_COMPLETED',
          'android.intent.action.TIME_SET',
          'android.intent.action.TIMEZONE_CHANGED',
        ]),
      );
      const som = (app.service ?? []).find((s) => s.$['android:name'] === `${R}AlarmeSomService`)!;
      expect((som.$ as Record<string, string>)['android:foregroundServiceType']).toBe('mediaPlayback');
    });

    it('não duplica ao aplicar duas vezes', () => {
      const m = aplicarManifesto(aplicarManifesto(manifestoMinimo())).manifest;
      const app = m.application![0];
      const contar = (lista: { $: { 'android:name': string } }[] | undefined, nome: string) =>
        (lista ?? []).filter((i) => i.$['android:name'] === nome).length;
      expect(contar(app.receiver, `${R}AlarmeReceiver`)).toBe(1);
      expect(contar(app.receiver, `${R}ReagendarReceiver`)).toBe(1);
      expect(contar(app.service, `${R}AlarmeSomService`)).toBe(1);
      expect(contar(m['uses-permission'], 'android.permission.USE_EXACT_ALARM')).toBe(1);
      expect(contar(m['uses-permission'], 'android.permission.SCHEDULE_EXACT_ALARM')).toBe(1);
    });
  });

  it('permissões de Wi-Fi', () => {
    const permissoes = aplicarManifesto(manifestoMinimo()).manifest['uses-permission'] ?? [];
    expect(nomes(permissoes)).toEqual(
      expect.arrayContaining([
        'android.permission.ACCESS_WIFI_STATE',
        'android.permission.CHANGE_WIFI_STATE',
        'android.permission.ACCESS_FINE_LOCATION',
        'android.permission.NEARBY_WIFI_DEVICES',
      ]),
    );
    const perto = permissoes.find((p) => p.$['android:name'] === 'android.permission.NEARBY_WIFI_DEVICES')!;
    expect((perto.$ as Record<string, string>)['android:usesPermissionFlags']).toBe('neverForLocation');
    const duas = aplicarManifesto(aplicarManifesto(manifestoMinimo())).manifest['uses-permission'] ?? [];
    expect(nomes(duas).filter((n) => n === 'android.permission.NEARBY_WIFI_DEVICES')).toHaveLength(1);
  });

  describe('vigia', () => {
    const VIGIA = 'com.saposidosos.protecao.VigiaService';
    it('registra o vigia', () => {
      const app = aplicarManifesto(manifestoMinimo()).manifest.application![0];
      const vigia = (app.service ?? []).find((s) => s.$['android:name'] === VIGIA)! as unknown as {
        $: Record<string, string>;
        'intent-filter': { action: { $: { 'android:name': string } }[] }[];
        'meta-data': { $: Record<string, string> }[];
      };
      expect(vigia.$['android:permission']).toBe('android.permission.BIND_ACCESSIBILITY_SERVICE');
      expect(vigia.$['android:exported']).toBe('true');
      expect(vigia['intent-filter'].flatMap((f) => nomes(f.action))).toContain(
        'android.accessibilityservice.AccessibilityService',
      );
      expect(vigia['meta-data'][0].$).toEqual({
        'android:name': 'android.accessibilityservice',
        'android:resource': '@xml/vigia',
      });
    });

    it('registra o ouvinte de notificações', () => {
      const app = aplicarManifesto(manifestoMinimo()).manifest.application![0];
      const ouvinte = (app.service ?? []).find(
        (s) => s.$['android:name'] === 'com.saposidosos.protecao.OuvinteNotificacoes',
      )! as unknown as {
        $: Record<string, string>;
        'intent-filter': { action: { $: { 'android:name': string } }[] }[];
      };
      expect(ouvinte.$['android:permission']).toBe('android.permission.BIND_NOTIFICATION_LISTENER_SERVICE');
      expect(ouvinte.$['android:exported']).toBe('true');
      expect(ouvinte.$['android:label']).toBe('@string/ouvinte_nome');
      expect(ouvinte['intent-filter'].flatMap((f) => nomes(f.action))).toContain(
        'android.service.notification.NotificationListenerService',
      );
    });

    it('consultas do vigia', () => {
      const texto = JSON.stringify((aplicarManifesto(manifestoMinimo()).manifest as unknown as { queries: unknown[] }).queries);
      for (const nome of [
        'android.media.action.STILL_IMAGE_CAMERA',
        'android.settings.SETTINGS',
        'android.intent.category.APP_GALLERY',
        'android.intent.category.HOME',
        'android.telecom.InCallService',
      ]) {
        expect(texto).toContain(nome);
      }
    });

    it('não duplica', () => {
      const m = aplicarManifesto(aplicarManifesto(manifestoMinimo())).manifest;
      expect((m.application![0].service ?? []).filter((s) => s.$['android:name'] === VIGIA)).toHaveLength(1);
      const texto = JSON.stringify((m as unknown as { queries: unknown[] }).queries);
      expect(texto.match(/STILL_IMAGE_CAMERA/g)).toHaveLength(1);
      expect(texto.match(/category\.HOME/g)).toHaveLength(1);
    });
  });

  describe('app como telefone padrão', () => {
    const app = () => aplicarManifesto(manifestoMinimo()).manifest.application![0];

    it('registra o ServicoChamadas (discador do Pedro) como UI de chamada, tocando ele mesmo', () => {
      const servicos = (app().service ?? []).filter(
        (s) => s.$['android:name'] === 'com.saposidosos.protecao.ServicoChamadas',
      );
      expect(servicos).toHaveLength(1);
      const [servico] = servicos;
      expect(servico.$['android:permission']).toBe('android.permission.BIND_INCALL_SERVICE');
      expect(servico.$['android:exported']).toBe('true');
      expect((servico['intent-filter'] ?? []).flatMap((f) => nomes(f.action))).toContain(
        'android.telecom.InCallService',
      );
      const meta = ((servico as Record<string, unknown>)['meta-data'] ?? []) as { $: Record<string, string> }[];
      expect(meta.find((m) => m.$['android:name'] === 'android.telecom.IN_CALL_SERVICE_UI')?.$['android:value']).toBe('true');
      // A Campainha do ServicoChamadas toca: a assistente precisa calar o toque de quem ela atende.
      expect(meta.find((m) => m.$['android:name'] === 'android.telecom.IN_CALL_SERVICE_RINGING')?.$['android:value']).toBe('true');
      expect(JSON.stringify(aplicarManifesto(manifestoMinimo()))).not.toContain('SaposInCallService');
    });

    it('registra a ChamadaActivity sobre a tela de bloqueio, fora dos recentes', () => {
      const ativ = (app().activity ?? []).filter(
        (a) => a.$['android:name'] === 'com.saposidosos.protecao.ChamadaActivity',
      );
      expect(ativ).toHaveLength(1);
      expect(ativ[0].$).toMatchObject({
        'android:exported': 'false',
        'android:showWhenLocked': 'true',
        'android:turnScreenOn': 'true',
        'android:launchMode': 'singleInstance',
        'android:excludeFromRecents': 'true',
        'android:taskAffinity': 'com.saposidosos.app.chamada',
        'android:screenOrientation': 'portrait',
      });
    });

    it('registra o PerdidasReceiver para o aviso de perdidas', () => {
      const rec = ((app() as { receiver?: any[] }).receiver ?? []).filter(
        (r) => r.$['android:name'] === 'com.saposidosos.protecao.PerdidasReceiver',
      );
      expect(rec).toHaveLength(1);
      expect(rec[0].$['android:exported']).toBe('true');
      expect(rec[0]['intent-filter'].flatMap((f: any) => nomes(f.action))).toContain(
        'android.telecom.action.SHOW_MISSED_CALLS_NOTIFICATION',
      );
    });

    it('registra o AcoesLigacaoReceiver sem exportar, para os botões da notificação', () => {
      const rec = ((app() as { receiver?: any[] }).receiver ?? []).filter(
        (r) => r.$['android:name'] === 'com.saposidosos.protecao.AcoesLigacaoReceiver',
      );
      expect(rec).toHaveLength(1);
      expect(rec[0].$['android:exported']).toBe('false');
      expect(rec[0]['intent-filter']).toBeUndefined();
    });

    it('põe os filtros DIAL na MainActivity e pede WAKE_LOCK', () => {
      const manifesto = aplicarManifesto(manifestoMinimo());
      const filtros = manifesto.manifest.application![0].activity![0]['intent-filter'] ?? [];
      const dial = filtros.filter((f) => nomes(f.action).includes('android.intent.action.DIAL'));
      expect(dial).toHaveLength(2);
      dial.forEach((f) => expect(nomes(f.category)).toContain('android.intent.category.DEFAULT'));
      const semDados = dial.filter((f) => !(f as any).data);
      const comTel = dial.filter((f) => (f as any).data?.[0]?.$['android:scheme'] === 'tel');
      expect(semDados).toHaveLength(1);
      expect(comTel).toHaveLength(1);
      expect(nomes(manifesto.manifest['uses-permission'])).toContain('android.permission.WAKE_LOCK');
    });

    it('não duplica serviço, activity, receiver nem filtros DIAL ao aplicar duas vezes', () => {
      const m = aplicarManifesto(aplicarManifesto(manifestoMinimo()));
      const a = m.manifest.application![0];
      const cont = (lista: any[] | undefined, n: string) =>
        (lista ?? []).filter((x) => x.$['android:name'] === n).length;
      expect(cont(a.service, 'com.saposidosos.protecao.ServicoChamadas')).toBe(1);
      expect(cont(a.activity, 'com.saposidosos.protecao.ChamadaActivity')).toBe(1);
      expect(cont((a as any).receiver, 'com.saposidosos.protecao.PerdidasReceiver')).toBe(1);
      expect(cont((a as any).receiver, 'com.saposidosos.protecao.AcoesLigacaoReceiver')).toBe(1);
      const dial = (a.activity![0]['intent-filter'] ?? []).filter((f) =>
        nomes(f.action).includes('android.intent.action.DIAL'),
      );
      expect(dial).toHaveLength(2);
    });
  });
});
