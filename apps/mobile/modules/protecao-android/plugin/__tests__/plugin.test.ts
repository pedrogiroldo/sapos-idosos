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

  it('não duplica nada quando aplicado duas vezes', () => {
    const manifesto = aplicarManifesto(aplicarManifesto(manifestoMinimo()));
    const app = manifesto.manifest.application![0];
    expect(
      (app.service ?? []).filter((s) => s.$['android:name'] === 'com.saposidosos.protecao.TriagemService'),
    ).toHaveLength(1);
    const permissoes = nomes(manifesto.manifest['uses-permission']);
    expect(new Set(permissoes).size).toBe(permissoes.length);
    const filtrosHome = (app.activity![0]['intent-filter'] ?? []).filter((f) =>
      nomes(f.category).includes('android.intent.category.HOME'),
    );
    expect(filtrosHome).toHaveLength(1);
  });

  it('declara o pacote do WhatsApp em queries, uma só vez', () => {
    const uma = aplicarManifesto(manifestoMinimo());
    const duas = aplicarManifesto(uma);
    const queries = (duas.manifest as unknown as { queries: unknown[] }).queries;
    const pacotes = JSON.stringify(queries).match(/"android:name":"com\.whatsapp"/g);
    expect(pacotes).toHaveLength(1);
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
});
