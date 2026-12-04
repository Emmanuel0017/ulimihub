import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';

const MAP: Record<string, [number, string]> = {
  P2002: [HttpStatus.CONFLICT, 'A record with these values already exists'],
  P2003: [HttpStatus.BAD_REQUEST, 'A referenced record does not exist'],
  P2025: [HttpStatus.NOT_FOUND, 'Record not found'],
};

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly log = new Logger('Prisma');

  catch(e: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const [status, message] = MAP[e.code] ?? [HttpStatus.INTERNAL_SERVER_ERROR, 'Database error'];
    if (status === HttpStatus.INTERNAL_SERVER_ERROR) this.log.error(`${e.code}: ${e.message}`);
    res.status(status).json({ statusCode: status, message, error: HttpStatus[status] });
  }
}