import { useEffect, useState } from 'react';

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Hora atual, que muda no começo de cada minuto. */
export function useAgora(): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    // Primeira batida no começo do próximo minuto, depois a cada 60s.
    let intervalo: ReturnType<typeof setInterval> | undefined;
    const atualizar = () => setAgora(new Date());
    const espera = 60_000 - (Date.now() % 60_000);
    const inicio = setTimeout(() => {
      atualizar();
      intervalo = setInterval(atualizar, 60_000);
    }, espera);
    return () => {
      clearTimeout(inicio);
      if (intervalo) clearInterval(intervalo);
    };
  }, []);
  return agora;
}

/** "10:29" e "Domingo, 29 de novembro". */
export function formatarRelogio(d: Date): { hora: string; data: string } {
  return {
    hora: d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    data: maiuscula(d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })),
  };
}
