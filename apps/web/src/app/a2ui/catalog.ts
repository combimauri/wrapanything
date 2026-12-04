import { BasicCatalog, createComponentImplementation } from '@a2ui/angular';
import { ChildListSchema, dynamicNumber, dynamicString, dynamicStringList, dynamicValue } from '@a2ui/web_core/v1_0';
import { THEMES, WRAPPED_CATALOG_ID } from '@wrapanything/core';
import { z } from 'zod';
import { BarTimeline } from './components/bar-timeline';
import { BigNumber } from './components/big-number';
import { Bubbles } from './components/bubbles';
import { Countdown } from './components/countdown';
import { GuessNumber } from './components/guess-number';
import { Heatmap } from './components/heatmap';
import { Highlight } from './components/highlight';
import { Persona } from './components/persona';
import { PullQuote } from './components/pull-quote';
import { StoryCover } from './components/story-cover';
import { StoryDeck } from './components/story-deck';
import { SummaryCard } from './components/summary-card';
import { Versus } from './components/versus';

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
    theme: z.enum(THEMES).optional(),
    interactive: dynamicStringList().optional(),
    footer: dynamicString().optional(),
  }),
};

export const StoryCoverApi = {
  name: 'StoryCover',
  schema: z.object({
    ...copy,
    site: dynamicString().optional(),
    year: dynamicNumber().optional(),
    name: dynamicString().optional(),
    handle: dynamicString().optional(),
    avatarUrl: dynamicString().optional(),
  }),
};

export const GuessNumberApi = {
  name: 'GuessNumber',
  schema: z.object({ ...copy, value: dynamicNumber(), unit: dynamicString().optional(), label: dynamicString().optional(), options: dynamicValue() }),
};

export const BigNumberApi = {
  name: 'BigNumber',
  schema: z.object({ ...copy, value: dynamicNumber(), unit: dynamicString().optional(), label: dynamicString().optional() }),
};

export const VersusApi = {
  name: 'Versus',
  schema: z.object({
    ...copy,
    leftvalue: dynamicNumber(),
    leftunit: dynamicString().optional(),
    leftlabel: dynamicString().optional(),
    rightvalue: dynamicNumber(),
    rightunit: dynamicString().optional(),
    rightlabel: dynamicString().optional(),
  }),
};

const ranking = { ...copy, items: dynamicValue('Array of ranking items.'), unit: dynamicString().optional() };
export const CountdownApi = { name: 'Countdown', schema: z.object(ranking) };
export const BubblesApi = { name: 'Bubbles', schema: z.object(ranking) };

const series = { ...copy, points: dynamicValue('Array of {label, value}.'), unit: dynamicString().optional() };
export const BarTimelineApi = { name: 'BarTimeline', schema: z.object(series) };
export const HeatmapApi = { name: 'Heatmap', schema: z.object(series) };

export const HighlightApi = {
  name: 'Highlight',
  schema: z.object({
    ...copy,
    itemTitle: dynamicString(),
    itemBody: dynamicString().optional(),
    date: dynamicString().optional(),
    imageUrl: dynamicString().optional(),
    url: dynamicString().optional(),
  }),
};

export const PullQuoteApi = {
  name: 'PullQuote',
  schema: z.object({ ...copy, text: dynamicString(), source: dynamicString().optional() }),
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
      createComponentImplementation(GuessNumberApi, GuessNumber),
      createComponentImplementation(BigNumberApi, BigNumber),
      createComponentImplementation(VersusApi, Versus),
      createComponentImplementation(CountdownApi, Countdown),
      createComponentImplementation(BubblesApi, Bubbles),
      createComponentImplementation(BarTimelineApi, BarTimeline),
      createComponentImplementation(HeatmapApi, Heatmap),
      createComponentImplementation(HighlightApi, Highlight),
      createComponentImplementation(PullQuoteApi, PullQuote),
      createComponentImplementation(PersonaApi, Persona),
      createComponentImplementation(SummaryCardApi, SummaryCard),
    ],
  });
}
