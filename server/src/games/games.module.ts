import { Module } from '@nestjs/common';
import { GamesGateway } from './games.gateway';
import { GamesService } from './games.service';

@Module({
  providers: [GamesGateway, GamesService],
  exports: [GamesService],
})
export class GamesModule {}
