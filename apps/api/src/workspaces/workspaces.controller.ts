import { Body, Controller, Param, Patch } from '@nestjs/common';
import { BindingPatchSchema, type BindingDto, type BindingPatchInput } from '@vo/shared';
import { ZodPipe } from '../common/zod.pipe';
import { WorkspacesService } from './workspaces.service';

@Controller('bindings')
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  /** Reassign a worktree to another desk (its open sessions move along). */
  @Patch(':id')
  move(
    @Param('id') id: string,
    @Body(new ZodPipe(BindingPatchSchema)) body: BindingPatchInput,
  ): Promise<BindingDto> {
    return this.workspaces.moveBinding(id, body.memberId);
  }
}
