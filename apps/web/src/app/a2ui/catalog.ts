import { BasicCatalog, createComponentImplementation } from '@a2ui/angular';
import {
  ChildListSchema,
  dynamicNumber,
  dynamicString,
  dynamicStringList,
  dynamicValue,
} from '@a2ui/web_core/v1_0';
import { ACCENTS, WRAPPED_CATALOG_ID } from '@wrapanything/core';
import { z } from 'zod';
import { BarTimeline } from './components/bar-timeline';
import { BigNumber } from './components/big-number';
import { Highlight } from './components/highlight';
import { Persona } from './components/persona';
import { StoryCover } from './components/story-cover';
import { StoryDeck } from './components/story-deck';
import { SummaryCard } from './components/summary-card';
import { TopList } from './components/top-list';

/**
 * The Wrapped catalog = A2UI's basic catalog (Column, Text, Image, Card… used by
 * freeform stories) + our own story components. The zod schemas are the contract the
 * compiler in @wrapanything/core writes against; A2UI validates every message with them.
 */

const copy = {
  title: dynamicString('Headline of the story.'),
  body: dynamicString('One or two sentences of copy.').optional(),
};

export const StoryDeckApi = {
  name: 'StoryDeck',
  schema: z.object({
    children: ChildListSchema,
    accent: z.enum(ACCENTS).optional(),
    footer: dynamicString().optional(),
  }),
};

export const StoryCoverApi = {
  name: 'StoryCover',
  schema: z.object({
    ...copy,
    eyebrow: dynamicString().optional(),
    year: dynamicNumber().optional(),
    name: dynamicString().optional(),
    avatarUrl: dynamicString().optional(),
  }),
};

export const BigNumberApi = {
  name: 'BigNumber',
  schema: z.object({
    ...copy,
    value: dynamicNumber(),
    unit: dynamicString().optional(),
    label: dynamicString().optional(),
  }),
};

export const TopListApi = {
  name: 'TopList',
  schema: z.object({ ...copy, items: dynamicValue('Array of ranking items.'), unit: dynamicString().optional() }),
};

export const BarTimelineApi = {
  name: 'BarTimeline',
  schema: z.object({ ...copy, points: dynamicValue('Array of {label, value}.'), unit: dynamicString().optional() }),
};

export const HighlightApi = {
  name: 'Highlight',
  schema: z.object({
    ...copy,
    itemTitle: dynamicString(),
    itemBody: dynamicString().optional(),
    date: dynamicString().optional(),
    imageUrl: dynamicString().optional(),
  }),
};

export const PersonaApi = {
  name: 'Persona',
  schema: z.object({ ...copy, emoji: dynamicString().optional() }),
};

export const SummaryCardApi = {
  name: 'SummaryCard',
  schema: z.object({
    title: dynamicString(),
    lines: dynamicStringList(),
    name: dynamicString().optional(),
    avatarUrl: dynamicString().optional(),
    site: dynamicString().optional(),
    year: dynamicNumber().optional(),
  }),
};

export function createWrappedCatalog(): BasicCatalog {
  return new BasicCatalog({
    id: WRAPPED_CATALOG_ID,
    extraComponents: [
      createComponentImplementation(StoryDeckApi, StoryDeck),
      createComponentImplementation(StoryCoverApi, StoryCover),
      createComponentImplementation(BigNumberApi, BigNumber),
      createComponentImplementation(TopListApi, TopList),
      createComponentImplementation(BarTimelineApi, BarTimeline),
      createComponentImplementation(HighlightApi, Highlight),
      createComponentImplementation(PersonaApi, Persona),
      createComponentImplementation(SummaryCardApi, SummaryCard),
    ],
  });
}
