import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { pickLocale } from '@wrapanything/core';
import { IsIn, IsObject, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { WrapsService } from './wraps.service';

export class CreateWrapDto {
  @IsString()
  @MaxLength(2048)
  url!: string;

  @IsOptional()
  @IsIn(['es', 'en'])
  locale?: string;

  @IsObject()
  plan!: Record<string, unknown>;

  @IsString()
  @Matches(/^[a-z0-9-]{1,32}$/)
  planner!: string;
}

@Controller('wraps')
export class WrapsController {
  constructor(private readonly wraps: WrapsService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  create(@Body() body: CreateWrapDto) {
    return this.wraps.create({ url: body.url, locale: pickLocale(body.locale), plan: body.plan, planner: body.planner });
  }

  @Get(':slug')
  get(@Param('slug') slug: string) {
    return this.wraps.get(slug);
  }

  @Delete(':slug')
  @HttpCode(204)
  delete(@Param('slug') slug: string, @Headers('x-delete-token') token = '') {
    return this.wraps.delete(slug, token);
  }
}
