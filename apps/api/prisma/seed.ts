import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client.js';
import { semear } from './semear.js';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const versao = await semear(prisma);
console.log(`Base semeada (versão ${versao}).`);
await prisma.$disconnect();
