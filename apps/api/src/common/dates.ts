import { BadRequestException } from '@nestjs/common';

/** '2026-12-04' or full ISO -> Date at UTC midnight (for @db.Date columns). */
export function toDateOnly(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
}

/** Allows up to end of tomorrow (UTC) so device clocks and time zones can't block a valid entry. */
export function assertNotFuture(d: Date, label: string): void {
  const limit = new Date();
  limit.setUTCDate(limit.getUTCDate() + 1);
  limit.setUTCHours(23, 59, 59, 999);
  if (d > limit) throw new BadRequestException(`${label} cannot be in the future`);
}