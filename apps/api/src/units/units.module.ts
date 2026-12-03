import { Module } from '@nestjs/common';
import { TasksModule } from '../tasks/tasks.module';
import { UnitsController } from './units.controller';

@Module({ imports: [TasksModule], controllers: [UnitsController] })
export class UnitsModule {}
