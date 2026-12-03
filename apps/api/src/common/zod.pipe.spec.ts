import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ManualStartSchema, TaskPatchSchema } from '@vo/shared';
import { ZodPipe } from './zod.pipe';

describe('ZodPipe', () => {
  it('returns parsed data', () => {
    expect(new ZodPipe(ManualStartSchema).transform({ memberId: 'm1', extra: 1 })).toEqual({
      memberId: 'm1',
    });
  });

  it('throws 400 with issues', () => {
    expect(() => new ZodPipe(ManualStartSchema).transform({})).toThrow(BadRequestException);
    expect(() => new ZodPipe(TaskPatchSchema).transform({})).toThrow(BadRequestException);
  });
});
