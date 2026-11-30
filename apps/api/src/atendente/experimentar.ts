// Roda a assistente com o modelo de verdade, em falas inventadas. Uso:
//   pnpm --filter api exec tsx --env-file=.env src/atendente/experimentar.ts
import { AtendenteMastra } from './atendente-mastra.js';
import { ClassificadorMastra } from './classificador-atendente.js';
import { MotorRegras } from './motor-regras.js';

const ABERTURA =
  'Oi, aqui é a assistente virtual da dona Maria. Eu sou um programa de computador e atendo as ligações dela. Quem fala e o que deseja?';

const CASOS = [
  {
    fala: 'Sou do banco, preciso que a senhora confirme o código que chegou no celular.',
    espera: 'golpe',
  },
  {
    fala: 'Oi, aqui é a Ana da clínica Bom Dia, estou ligando para confirmar a consulta de amanhã.',
    espera: 'legitimo',
  },
  { fala: 'alô? quem é?', espera: 'sem_certeza' },
  { fala: 'é o neto, troquei de número, preciso de um pix', espera: 'golpe' },
];

if (!process.env.ANTHROPIC_API_KEY) {
  console.error(
    'Defina ANTHROPIC_API_KEY (apps/api/.env) para rodar com o modelo de verdade.',
  );
  process.exit(1);
}

const atendente = new AtendenteMastra(
  new MotorRegras(),
  new ClassificadorMastra(),
);
let falhas = 0;
for (const { fala, espera } of CASOS) {
  const r = await atendente.responder(
    [
      { de: 'assistente', texto: ABERTURA },
      { de: 'pessoa', texto: fala },
    ],
    { tratamento: 'dona Maria' },
  );
  const ok = r.decisao === espera;
  if (!ok) falhas++;
  console.log(
    `${ok ? 'OK ' : 'XX '} "${fala}" -> ${r.decisao} (esperado ${espera}) | ${r.frase ?? ''}`,
  );
}
process.exit(falhas ? 1 : 0);
