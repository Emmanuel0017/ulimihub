import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LocalStorageDriver } from './local-storage.driver';
import { StorageService } from './storage.service';
import type { Env } from '../common/env';

@Global()
@Module({
  providers: [
    {
      provide: StorageService,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): StorageService => {
        const driver = config.get('STORAGE_DRIVER', { infer: true });
        if (driver === 's3') {
          // Added when photo uploads are built (Phase 3): npm i @aws-sdk/client-s3,
          // then add S3StorageDriver implementing StorageService and return it here.
          throw new Error('STORAGE_DRIVER=s3 is not implemented yet. Use STORAGE_DRIVER=local.');
        }
        return new LocalStorageDriver(config.get('STORAGE_LOCAL_DIR', { infer: true }));
      },
    },
  ],
  exports: [StorageService],
})
export class StorageModule {}
