import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHmac } from 'node:crypto';
import { randomToken } from '../common/crypto';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  get accessTtlSeconds(): number {
    return this.config.get<number>('ACCESS_TOKEN_TTL_SECONDS') ?? 900;
  }

  get refreshTtlMs(): number {
    return (this.config.get<number>('REFRESH_TOKEN_TTL_DAYS') ?? 30) * 24 * 60 * 60 * 1000;
  }

  signAccess(userId: string, isPlatformAdmin: boolean): Promise<string> {
    return this.jwt.signAsync(
      { sub: userId, pa: isPlatformAdmin },
      { secret: this.config.get<string>('JWT_ACCESS_SECRET'), expiresIn: this.accessTtlSeconds },
    );
  }

  /** Opaque random token; only its keyed hash is stored, so a DB leak yields nothing usable. */
  generateRefresh(): string {
    return randomToken(48);
  }

  hashRefresh(token: string): string {
    return createHmac('sha256', this.config.get<string>('JWT_REFRESH_SECRET')!)
      .update(token)
      .digest('hex');
  }
}