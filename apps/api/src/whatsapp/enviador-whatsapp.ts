export interface EnviadorWhatsapp {
  enviar(para: string, texto: string): Promise<void>;
}

export const ENVIADOR_WHATSAPP = Symbol('ENVIADOR_WHATSAPP');
