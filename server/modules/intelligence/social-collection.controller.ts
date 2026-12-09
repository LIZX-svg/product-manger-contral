import type { Response } from 'express';
import { Body, Controller, Get, Param, Patch, Post, Res, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { SocialCollectionService } from './social-collection.service';
@Controller('api/intelligence/social')
@UseGuards(JwtAuthGuard)
export class SocialCollectionController {
  constructor(private social: SocialCollectionService) {}
  @Get() status() { return this.social.snapshot(); }
  @Patch(':platform/config') configure(@Param('platform') p: string, @Body() body: {mode?: 'accounts' | 'keywords';keywords?: string[];profiles?: string[];time?: string;enabled?: boolean}) { return this.social.configure(p,body); }
  @Get(':platform/login-screenshot') async screenshot(@Param('platform') p: string, @Res() res: Response) {const image=await this.social.loginScreenshot(p);res.setHeader('Cache-Control','no-store');res.type('png').send(image);}
  @Post(':platform/login') login(@Param('platform') p: string) { return this.social.login(p); }
  @Post(':platform/finish-login') finish(@Param('platform') p: string) { return this.social.finish(p); }
  @Post(':platform/collect') collect(@Param('platform') p: string) { return this.social.start(p); }
  @Post(':platform/disconnect') disconnect(@Param('platform') p: string) { return this.social.disconnect(p); }
}
