import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import Alarme from '../app/alarme';
import AlarmeApagar from '../app/alarme-apagar';
import AlarmeHora from '../app/alarme-hora';
import AlarmeQuando from '../app/alarme-quando';
import AlarmeTocando from '../app/alarme-tocando';
import Alarmes from '../app/alarmes';
import * as nativo from '../modules/protecao-android';
import type { Alarme as TipoAlarme } from '../modules/protecao-android/src/ProtecaoAndroid.types';
import { rascunhoAlarme } from '../src/rascunhoAlarme';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
  useFocusEffect: (efeito: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => efeito(), [efeito]);
  },
}));
jest.mock('../modules/protecao-android', () => ({
  alarmes: jest.fn(),
  gravarAlarmes: jest.fn(),
  podeAgendarAlarmes: jest.fn(),
  pararAlarme: jest.fn(),
  adiarAlarme: jest.fn(),
  mostrarSobreBloqueio: jest.fn(),
}));

const mock = (f: unknown) => f as jest.Mock;
const alarme = (parcial: Partial<TipoAlarme> = {}): TipoAlarme => ({
  id: 'a1',
  hora: 7,
  minuto: 0,
  repetir: 'todoDia',
  dias: [],
  ligado: true,
  ...parcial,
});
const botao = (nome: string) => screen.getByRole('button', { name: nome });
const desabilitado = (nome: string) => botao(nome).props.accessibilityState?.disabled === true;

beforeEach(() => {
  jest.clearAllMocks();
  // 29/11/2026 é domingo.
  jest.useFakeTimers({ now: new Date(2026, 10, 29, 8, 0), advanceTimers: true });
  mock(useLocalSearchParams).mockReturnValue({});
  mock(nativo.alarmes).mockReturnValue([alarme()]);
  mock(nativo.gravarAlarmes).mockReturnValue(true);
  mock(nativo.podeAgendarAlarmes).mockReturnValue(true);
  rascunhoAlarme.comecar();
});
afterEach(() => jest.useRealTimers());

describe('6a · lista de alarmes', () => {
  it('mostra o próximo alarme e um cartão por alarme', async () => {
    mock(nativo.alarmes).mockReturnValue([alarme(), alarme({ id: 'a2', hora: 20, ligado: false, repetir: 'umaVez' })]);
    await render(<Alarmes />);
    expect(screen.getByText('O próximo alarme toca')).toBeTruthy();
    expect(screen.getByText('Amanhã às 7:00 da manhã')).toBeTruthy();
    expect(screen.getByText('Vai tocar')).toBeTruthy();
    expect(screen.getByText('Desligado')).toBeTruthy();
    expect(screen.getByText('8:00')).toBeTruthy();
    expect(screen.getByText('da noite')).toBeTruthy();
    expect(screen.getByText('Só uma vez')).toBeTruthy();
  });

  it('tocar no cartão abre o alarme', async () => {
    await render(<Alarmes />);
    await fireEvent.press(screen.getByText('7:00'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/alarme', params: { id: 'a1' } });
  });

  it('lista vazia', async () => {
    mock(nativo.alarmes).mockReturnValue([]);
    await render(<Alarmes />);
    expect(screen.getByText('Nenhum alarme ainda')).toBeTruthy();
    expect(desabilitado('Novo alarme')).toBe(false);
  });

  it('com 4 alarmes não deixa criar outro', async () => {
    mock(nativo.alarmes).mockReturnValue([1, 2, 3, 4].map((n) => alarme({ id: `a${n}` })));
    await render(<Alarmes />);
    expect(desabilitado('Novo alarme')).toBe(true);
    expect(screen.getByText('Já tem 4 alarmes. Apague um para criar outro.')).toBeTruthy();
  });

  it('Novo alarme começa um rascunho e abre a hora', async () => {
    await render(<Alarmes />);
    await fireEvent.press(botao('Novo alarme'));
    expect(router.push).toHaveBeenCalledWith('/alarme-hora');
    expect(rascunhoAlarme.atual()).toMatchObject({ hora: 7, minuto: 0, repetir: 'todoDia', ligado: true });
    expect(rascunhoAlarme.atual().id).not.toBe('a1');
  });

  it('depois de salvar mostra a faixa verde', async () => {
    mock(useLocalSearchParams).mockReturnValue({ salvo: 'a1' });
    await render(<Alarmes />);
    expect(screen.getByText('Pronto! O alarme das 7:00 vai tocar amanhã.')).toBeTruthy();
  });
});

describe('6b · que horas?', () => {
  it('começa às 7:00 da manhã e muda com os botões', async () => {
    await render(<AlarmeHora />);
    expect(screen.getByText('7:00')).toBeTruthy();
    expect(screen.getByText('da manhã')).toBeTruthy();
    for (let i = 0; i < 10; i++) await fireEvent.press(botao('Mais tarde'));
    expect(screen.getByText('5:00')).toBeTruthy();
    expect(screen.getByText('da tarde')).toBeTruthy();
  });

  it('a hora dá a volta de 0 para 23', async () => {
    rascunhoAlarme.comecar(alarme({ hora: 0 }));
    await render(<AlarmeHora />);
    await fireEvent.press(botao('Mais cedo'));
    expect(screen.getByText('11:00')).toBeTruthy();
    expect(screen.getByText('da noite')).toBeTruthy();
  });

  it('minutos andam de 5 em 5 e passam a hora', async () => {
    rascunhoAlarme.comecar(alarme({ minuto: 55 }));
    await render(<AlarmeHora />);
    await fireEvent.press(botao('Mais 5 minutos'));
    expect(screen.getByText('8:00')).toBeTruthy();
    await fireEvent.press(botao('Menos 5 minutos'));
    expect(screen.getByText('7:55')).toBeTruthy();
  });

  it('Continuar leva a quando', async () => {
    await render(<AlarmeHora />);
    await fireEvent.press(botao('Continuar'));
    expect(router.push).toHaveBeenCalledWith('/alarme-quando');
  });
});

describe('6c · quando?', () => {
  it('escolher os dias mostra 7 botões e exige um dia', async () => {
    rascunhoAlarme.comecar(alarme({ id: 'a2' }));
    await render(<AlarmeQuando />);
    await fireEvent.press(botao('Escolher os dias'));
    for (const dia of ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']) {
      expect(botao(dia)).toBeTruthy();
    }
    expect(desabilitado('Salvar alarme')).toBe(true);
    await fireEvent.press(botao('Quarta'));
    expect(desabilitado('Salvar alarme')).toBe(false);
  });

  it('salvar grava o alarme novo e volta à lista', async () => {
    rascunhoAlarme.comecar(alarme({ id: 'a2', hora: 9 }));
    await render(<AlarmeQuando />);
    await fireEvent.press(botao('Segunda a sexta'));
    await fireEvent.press(botao('Salvar alarme'));
    expect(nativo.gravarAlarmes).toHaveBeenCalledWith([
      alarme(),
      alarme({ id: 'a2', hora: 9, repetir: 'semana' }),
    ]);
    expect(router.replace).toHaveBeenCalledWith({ pathname: '/alarmes', params: { salvo: 'a2' } });
  });

  it('editar troca o alarme no lugar', async () => {
    rascunhoAlarme.comecar(alarme({ hora: 6 }));
    await render(<AlarmeQuando />);
    await fireEvent.press(botao('Salvar alarme'));
    expect(nativo.gravarAlarmes).toHaveBeenCalledWith([alarme({ hora: 6 })]);
  });

  it('quando o celular não deixa, avisa e fica na tela', async () => {
    mock(nativo.gravarAlarmes).mockReturnValue(false);
    rascunhoAlarme.comecar(alarme({ id: 'a2' }));
    await render(<AlarmeQuando />);
    await fireEvent.press(botao('Salvar alarme'));
    expect(screen.getByText('Este celular não deixou criar o alarme')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe('6d · um alarme', () => {
  it('desligar grava ligado false', async () => {
    mock(useLocalSearchParams).mockReturnValue({ id: 'a1' });
    await render(<Alarme />);
    expect(screen.getByText('Todo dia')).toBeTruthy();
    await fireEvent.press(botao('Desligar este alarme'));
    expect(nativo.gravarAlarmes).toHaveBeenCalledWith([alarme({ ligado: false })]);
  });

  it('desligado mostra Ligar este alarme', async () => {
    mock(nativo.alarmes).mockReturnValue([alarme({ ligado: false })]);
    mock(useLocalSearchParams).mockReturnValue({ id: 'a1' });
    await render(<Alarme />);
    await fireEvent.press(botao('Ligar este alarme'));
    expect(nativo.gravarAlarmes).toHaveBeenCalledWith([alarme()]);
  });

  it('mudar abre a hora com o rascunho do alarme', async () => {
    mock(useLocalSearchParams).mockReturnValue({ id: 'a1' });
    await render(<Alarme />);
    await fireEvent.press(botao('Mudar a hora ou os dias'));
    expect(router.push).toHaveBeenCalledWith('/alarme-hora');
    expect(rascunhoAlarme.atual()).toEqual(alarme());
  });

  it('apagar leva à confirmação', async () => {
    mock(useLocalSearchParams).mockReturnValue({ id: 'a1' });
    await render(<Alarme />);
    await fireEvent.press(botao('Apagar este alarme'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/alarme-apagar', params: { id: 'a1' } });
  });
});

describe('6e · apagar?', () => {
  beforeEach(() => mock(useLocalSearchParams).mockReturnValue({ id: 'a1' }));

  it('Sim, apagar grava sem o alarme', async () => {
    await render(<AlarmeApagar />);
    expect(screen.getByText('Apagar o alarme das 7:00?')).toBeTruthy();
    await fireEvent.press(botao('Sim, apagar'));
    expect(nativo.gravarAlarmes).toHaveBeenCalledWith([]);
    expect(router.replace).toHaveBeenCalledWith('/alarmes');
  });

  it('Não, voltar volta', async () => {
    await render(<AlarmeApagar />);
    await fireEvent.press(botao('Não, voltar'));
    expect(router.back).toHaveBeenCalled();
    expect(nativo.gravarAlarmes).not.toHaveBeenCalled();
  });
});

describe('6f · alarme tocando', () => {
  beforeEach(() => mock(useLocalSearchParams).mockReturnValue({ id: 'a1' }));

  it('mostra hora e data', async () => {
    await render(<AlarmeTocando />);
    expect(screen.getByText('Hora do alarme')).toBeTruthy();
    expect(screen.getByText('7:00')).toBeTruthy();
    expect(screen.getByText('da manhã')).toBeTruthy();
    expect(screen.getByText('Domingo, 29 de novembro')).toBeTruthy();
    expect(screen.getByText('Toque uma vez. Não precisa arrastar.')).toBeTruthy();
  });

  it('aparece por cima da tela de bloqueio enquanto está aberta', async () => {
    const tela = await render(<AlarmeTocando />);
    expect(nativo.mostrarSobreBloqueio).toHaveBeenCalledWith(true);
    await tela.unmount();
    expect(nativo.mostrarSobreBloqueio).toHaveBeenLastCalledWith(false);
  });

  it('Desligar para o alarme', async () => {
    await render(<AlarmeTocando />);
    await fireEvent.press(botao('Desligar'));
    expect(nativo.pararAlarme).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });

  it('Tocar de novo adia', async () => {
    await render(<AlarmeTocando />);
    await fireEvent.press(botao('Tocar de novo em 10 minutos'));
    expect(nativo.adiarAlarme).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });
});
