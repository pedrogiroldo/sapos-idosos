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
        // O relógio do Samsung recusa SHOW_ALARMS de quem não declara SET_ALARM.
        'com.android.alarm.permission.SET_ALARM',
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
    expect(app.service!.filter((x) => x.$['android:name'].endsWith('TriagemService'))).toHaveLength(1);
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

  it('declara em queries as ações de câmera de vídeo e alarmes, mantendo o WhatsApp', () => {
    const uma = aplicarManifesto(manifestoMinimo());
    const duas = aplicarManifesto(uma);
    const texto = JSON.stringify((duas.manifest as unknown as { queries: unknown[] }).queries);
    expect(texto.match(/"android:name":"android\.media\.action\.VIDEO_CAPTURE"/g)).toHaveLength(1);
    expect(texto).not.toContain('VIDEO_CAMERA');
    expect(texto.match(/"android:name":"android\.intent\.action\.SHOW_ALARMS"/g)).toHaveLength(1);
    expect(texto).toContain('com.whatsapp');
  });

  describe('app como telefone padrão', () => {
    const app = () => aplicarManifesto(manifestoMinimo()).manifest.application![0];

    it('registra o SaposInCallService como UI de chamada, sem tocar o toque', () => {
      const servicos = (app().service ?? []).filter(
        (s) => s.$['android:name'] === 'com.saposidosos.protecao.SaposInCallService',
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
      expect(JSON.stringify(aplicarManifesto(manifestoMinimo()))).not.toContain('IN_CALL_SERVICE_RINGING');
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
      expect(cont(a.service, 'com.saposidosos.protecao.SaposInCallService')).toBe(1);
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
