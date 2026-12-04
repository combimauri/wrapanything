import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  compileWrapped,
  PlanSchema,
  sanitizePlan,
  type A2uiMessage,
  type Locale,
  type WrappedPlan,
} from '@wrapanything/core';
import { createHash, randomBytes } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DigestService } from '../scrape/digest.service';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export interface StoredWrap {
  slug: string;
  url: string;
  site: string;
  title: string;
  year: number;
  locale: string;
  planner: string;
  messages: A2uiMessage[];
  createdAt: Date;
}

@Injectable()
export class WrapsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly digests: DigestService,
  ) {}

  /**
   * The client sends the plan (it may come from Gemini Nano in the browser) but never
   * A2UI: we re-read the source, sanitize the plan against it and compile the messages
   * here, so a shared link can only contain UI our own compiler produced.
   */
  async create(input: { url: string; locale: Locale; plan: unknown; planner: string }) {
    const parsed = PlanSchema.safeParse(input.plan);
    if (!parsed.success) throw new BadRequestException('Invalid plan');
    const digest = await this.digests.digest(input.url, input.locale);
    const plan: WrappedPlan = sanitizePlan(digest, parsed.data, input.locale);
    const messages = compileWrapped(digest, plan, input.locale);

    const deleteToken = randomBytes(24).toString('base64url');
    const wrap = await this.prisma.wrap.create({
      data: {
        slug: randomBytes(8).toString('base64url').replace(/[-_]/g, '').slice(0, 10) || randomBytes(6).toString('hex'),
        url: digest.url,
        site: digest.site,
        kind: digest.kind,
        year: digest.year,
        locale: input.locale,
        title: digest.subject.name,
        planner: input.planner.slice(0, 32),
        messages: messages as unknown as Prisma.InputJsonValue,
        deleteTokenHash: sha256(deleteToken),
      },
    });
    return { slug: wrap.slug, deleteToken };
  }

  async get(slug: string): Promise<StoredWrap> {
    const wrap = await this.prisma.wrap.findUnique({ where: { slug } });
    if (!wrap) throw new NotFoundException();
    return {
      slug: wrap.slug,
      url: wrap.url,
      site: wrap.site,
      title: wrap.title,
      year: wrap.year,
      locale: wrap.locale,
      planner: wrap.planner,
      messages: wrap.messages as unknown as A2uiMessage[],
      createdAt: wrap.createdAt,
    };
  }

  async delete(slug: string, token: string): Promise<void> {
    const wrap = await this.prisma.wrap.findUnique({ where: { slug }, select: { deleteTokenHash: true } });
    if (!wrap) throw new NotFoundException();
    if (wrap.deleteTokenHash !== sha256(token)) throw new ForbiddenException();
    await this.prisma.wrap.delete({ where: { slug } });
  }
}
