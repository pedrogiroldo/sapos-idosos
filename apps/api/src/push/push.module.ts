import { Global, Module } from '@nestjs/common';

import { GanchosPush } from './ganchos-push.js';

@Global()
@Module({ providers: [GanchosPush], exports: [GanchosPush] })
export class PushModule {}
