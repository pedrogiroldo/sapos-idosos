import { HttpException } from '@nestjs/common';

/** Erro no formato que o app lê: `{ mensagem }`, texto simples para mostrar na tela. */
export const erroApi = (status: number, mensagem: string) => new HttpException({ mensagem }, status);
