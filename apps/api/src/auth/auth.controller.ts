import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { RequestMeta } from './auth.types';
import { AuthService } from './auth.service';
import { Public } from './auth.decorators';
import { LoginDto, RefreshDto, RegisterDto } from './dto';

const strict = { default: { limit: 10, ttl: 60_000 } };

const metaOf = (req: Request): RequestMeta => ({
  ip: req.ip,
  userAgent: req.headers['user-agent'],
});

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle(strict)
  @Post('register')
  register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.auth.register(dto, metaOf(req));
  }

  @Public()
  @Throttle(strict)
  @HttpCode(200)
  @Post('login')
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto, metaOf(req));
  }

  @Public()
  @Throttle(strict)
  @HttpCode(200)
  @Post('refresh')
  refresh(@Body() dto: RefreshDto, @Req() req: Request) {
    return this.auth.refresh(dto.refreshToken, metaOf(req));
  }

  /** Public on purpose: the refresh token itself is the credential. */
  @Public()
  @Throttle(strict)
  @HttpCode(204)
  @Post('logout')
  async logout(@Body() dto: RefreshDto, @Req() req: Request) {
    await this.auth.logout(dto.refreshToken, metaOf(req));
  }
}