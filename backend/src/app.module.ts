import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { PlacementModule } from './modules/placement/placement.module';
import { PackagesModule } from './modules/packages/packages.module';
import { CommissionEngineModule } from './modules/commission-engine/commission-engine.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { AdminModule } from './modules/admin/admin.module';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    UsersModule,
    PlacementModule,
    PackagesModule,
    CommissionEngineModule,
    WalletModule,
    AdminModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
