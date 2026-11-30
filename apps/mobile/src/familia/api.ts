// Chamadas do modo responsável. Rotas da spec (seção "API").
import type { Acompanhado, CodigoDestravar, ConfigEntrada, ConfigIdoso, DetalheAcompanhado, Evento } from '@sapos/contratos';

import { api } from '../api/cliente';

const id = (idosoId: string) => encodeURIComponent(idosoId);

export const aceitarPareamento = (codigo: string, apelido: string) =>
  api<{ idosoId: string }>(`/pareamentos/${encodeURIComponent(codigo)}/aceitar`, {
    metodo: 'POST',
    corpo: { apelido },
  });

export const listarAcompanhados = () => api<Acompanhado[]>('/acompanhados');

export const detalhe = (idosoId: string) => api<DetalheAcompanhado>(`/acompanhados/${id(idosoId)}`);

export const eventos = (idosoId: string, antes?: string) =>
  api<Evento[]>(`/acompanhados/${id(idosoId)}/eventos${antes ? `?antes=${encodeURIComponent(antes)}` : ''}`);

export const lerConfig = (idosoId: string) => api<ConfigIdoso>(`/acompanhados/${id(idosoId)}/config`);

export const gravarConfig = (idosoId: string, c: ConfigEntrada) =>
  api<ConfigIdoso>(`/acompanhados/${id(idosoId)}/config`, { metodo: 'PUT', corpo: c });

export const trocarCodigoDestravar = (idosoId: string) =>
  api<CodigoDestravar>(`/acompanhados/${id(idosoId)}/codigo-destravar`, { metodo: 'POST' });
