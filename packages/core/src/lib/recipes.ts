import type { SourceKind } from './digest';
import type { Locale } from './i18n';
import type { StoryType } from './plan';

/**
 * Recipes: the story arc for each kind of source. A GitHub Wrapped opens with a guessing
 * game and a contribution heatmap; a Letterboxd one with a countdown of posters and how
 * you hand out stars; a random web page with a pull quote and a bubble cloud of keywords.
 *
 * Each slot names candidate digest keys; slots whose data is missing are skipped, so the
 * same recipe adapts to whatever the adapter managed to read. The deterministic planner
 * uses recipes directly, and the model gets them as a suggested outline to improve on.
 */

type Copy = Record<Locale, [title: string, body: string]>;

export interface Slot {
  type: StoryType;
  /** Candidate keys, first match wins. `*` = first entry of the right kind. */
  refs?: string[];
  /** Second stat for versus. */
  refs2?: string[];
  copy?: Copy;
}

const c = (es: [string, string], en: [string, string]): Copy => ({ es, en });

const RECIPES: Record<SourceKind, Slot[]> = {
  github: [
    { type: 'cover' },
    {
      type: 'guess',
      refs: ['contributions', 'commits', 'new_repos'],
      copy: c(
        ['Calentemos: ¿cuántas contribuciones crees que hiciste?', 'Elige una. Sin trampa.'],
        ['Warm-up: how many contributions do you think you made?', 'Pick one. No peeking.'],
      ),
    },
    {
      type: 'heatmap',
      refs: ['contributions_daily'],
      copy: c(
        ['Tu año, cuadradito por cuadradito', 'Cada cuadro es un día. Toca uno.'],
        ['Your year, square by square', 'Every square is a day. Tap one.'],
      ),
    },
    {
      type: 'bigNumber',
      refs: ['longest_streak'],
      copy: c(['Tu racha más larga', 'Días seguidos sin soltar el teclado.'], ['Your longest streak', 'Days in a row without letting go of the keyboard.']),
    },
    {
      type: 'bubbles',
      refs: ['languages'],
      copy: c(
        ['Los idiomas que hablaste', 'Revienta las burbujas: cuanto más grande, más lo usaste.'],
        ['The languages you spoke', 'Pop the bubbles: the bigger, the more you used it.'],
      ),
    },
    {
      type: 'countdown',
      refs: ['repos'],
      copy: c(['Tu top 5 de repos', 'Toca para revelar, del 5 al 1.'], ['Your top 5 repos', 'Tap to reveal, from 5 to 1.']),
    },
    {
      type: 'timeline',
      refs: ['contributions_by_weekday'],
      copy: c(['Tu semana tipo', 'Hay días que se programan solos.'], ['Your typical week', 'Some days just code themselves.']),
    },
    {
      type: 'versus',
      refs: ['pull_requests'],
      refs2: ['reviews', 'issues'],
      copy: c(['¿Más de crear o de revisar?', 'Toca el lado que creas que ganó.'], ['More of a maker or a reviewer?', 'Tap the side you think won.']),
    },
    {
      type: 'timeline',
      refs: ['contributions_by_month', 'repos_by_month'],
      copy: c(['Tu año, mes a mes', 'Picos, valles y ese mes que no paraste.'], ['Your year, month by month', 'Peaks, valleys and that month you never stopped.']),
    },
    {
      type: 'highlight',
      refs: ['*'],
      copy: c(['El repo estrella del año', ''], ['Your star repo of the year', '']),
    },
    { type: 'persona' },
    { type: 'summary' },
  ],

  letterboxd: [
    { type: 'cover' },
    {
      type: 'guess',
      refs: ['films'],
      copy: c(['¿Cuántas películas crees que viste?', 'Las de tu diario. Elige una.'], ['How many films do you think you watched?', 'The ones in your diary. Pick one.']),
    },
    {
      type: 'countdown',
      refs: ['top_films'],
      copy: c(['Tu top 5 del año', 'Del 5 al 1. Redoble de tambores.'], ['Your top 5 of the year', 'From 5 to 1. Drum roll.']),
    },
    {
      type: 'timeline',
      refs: ['ratings'],
      copy: c(['Cómo repartiste las estrellas', '¿Generoso o exigente? Los números no mienten.'], ['How you handed out stars', 'Generous or tough? Numbers don’t lie.']),
    },
    {
      type: 'versus',
      refs: ['loved'],
      refs2: ['meh'],
      copy: c(['¿Más amores o más decepciones?', 'Toca el lado que crees que ganó.'], ['More loves or more letdowns?', 'Tap the side you think won.']),
    },
    {
      type: 'bubbles',
      refs: ['decades'],
      copy: c(['Viajaste en el tiempo', 'Cada burbuja es una década. Revienta las que quieras.'], ['You time-traveled', 'Every bubble is a decade. Pop away.']),
    },
    {
      type: 'timeline',
      refs: ['films_by_weekday'],
      copy: c(['Tus noches de cine', 'El día de la semana con más pantalla.'], ['Your movie nights', 'The weekday with the most screen time.']),
    },
    {
      type: 'highlight',
      refs: ['*'],
      copy: c(['La última que te marcó', ''], ['The latest one that stuck', '']),
    },
    {
      type: 'bigNumber',
      refs: ['rewatches', 'avg_rating'],
      copy: c(['Las que repetiste', 'Porque hay pelis que se merecen otra vuelta.'], ['The ones you rewatched', 'Some films deserve another spin.']),
    },
    { type: 'persona' },
    { type: 'summary' },
  ],

  goodreads: [
    { type: 'cover' },
    {
      type: 'guess',
      refs: ['books', 'pages'],
      copy: c(['¿Cuántos libros crees que leíste?', 'Elige una. Sin espiar.'], ['How many books do you think you read?', 'Pick one. No peeking.']),
    },
    { type: 'countdown', refs: ['top_books'], copy: c(['Tus favoritos', 'Del 5 al 1.'], ['Your favorites', 'From 5 to 1.']) },
    { type: 'bigNumber', refs: ['pages'], copy: c(['Páginas pasadas', 'Una montaña de papel.'], ['Pages turned', 'A mountain of paper.']) },
    { type: 'bubbles', refs: ['authors'], copy: c(['Las voces de tu año', 'Revienta las burbujas.'], ['The voices of your year', 'Pop the bubbles.']) },
    { type: 'timeline', refs: ['books_by_month'], copy: c(['Tu ritmo lector', ''], ['Your reading rhythm', '']) },
    { type: 'highlight', refs: ['*'], copy: c(['El más gordo del año', ''], ['The chunkiest of the year', '']) },
    { type: 'persona' },
    { type: 'summary' },
  ],

  youtube: [
    { type: 'cover' },
    {
      type: 'guess',
      refs: ['views', 'videos'],
      copy: c(['¿Cuántas vistas sumaron tus últimos videos?', 'Adivina antes de mirar.'], ['How many views did your latest videos add up to?', 'Guess before you look.']),
    },
    { type: 'countdown', refs: ['top_videos'], copy: c(['Tus videos más vistos', 'Toca para revelar del 5 al 1.'], ['Your most viewed videos', 'Tap to reveal from 5 to 1.']) },
    {
      type: 'versus',
      refs: ['best_views'],
      refs2: ['avg_views'],
      copy: c(['Tu hit contra tu promedio', '¿Cuánta diferencia crees que hay?'], ['Your hit vs your average', 'How big do you think the gap is?']),
    },
    { type: 'timeline', refs: ['videos_by_weekday'], copy: c(['Tu día de estreno', 'El día que más publicas.'], ['Your premiere day', 'The day you publish the most.']) },
    { type: 'bigNumber', refs: ['avg_views'], copy: c(['Vistas por video', 'En promedio, cada estreno.'], ['Views per video', 'On average, every premiere.']) },
    { type: 'highlight', refs: ['*'], copy: c(['Tu video del momento', ''], ['Your video of the moment', '']) },
    { type: 'persona' },
    { type: 'summary' },
  ],

  feed: [
    { type: 'cover' },
    {
      type: 'guess',
      refs: ['posts'],
      copy: c(['¿Cuántas veces publicaste este año?', 'Elige una.'], ['How many times did you publish this year?', 'Pick one.']),
    },
    { type: 'bubbles', refs: ['topics', 'keywords'], copy: c(['De qué hablaste', 'Revienta las burbujas.'], ['What you talked about', 'Pop the bubbles.']) },
    { type: 'quote', refs: ['*'], copy: c(['Una frase tuya', ''], ['A line of yours', '']) },
    { type: 'timeline', refs: ['posts_by_weekday'], copy: c(['Tu día de escribir', 'El día de la semana que más publicas.'], ['Your writing day', 'The weekday you publish the most.']) },
    { type: 'heatmap', refs: ['posts_daily'], copy: c(['Tu año publicando', 'Cada cuadro es un día.'], ['Your year of posting', 'Every square is a day.']) },
    { type: 'countdown', refs: ['latest'], copy: c(['Lo último que publicaste', 'Toca para revelar.'], ['Your latest posts', 'Tap to reveal.']) },
    { type: 'bigNumber', refs: ['words', 'avg_words'], copy: c(['Palabras escritas', 'En lo que trae tu feed.'], ['Words written', 'In what your feed carries.']) },
    { type: 'timeline', refs: ['posts_by_month'], copy: c(['Tu año, mes a mes', ''], ['Your year, month by month', '']) },
    { type: 'persona' },
    { type: 'summary' },
  ],

  generic: [
    { type: 'cover' },
    { type: 'quote', refs: ['*'], copy: c(['La página en una frase', ''], ['The page in one line', '']) },
    { type: 'bubbles', refs: ['keywords'], copy: c(['Las palabras que más se repiten', 'Revienta las burbujas.'], ['The words that repeat the most', 'Pop the bubbles.']) },
    {
      type: 'guess',
      refs: ['reading_minutes', 'words'],
      copy: c(['¿Cuánto tardarías en leerla entera?', 'En minutos. Elige una.'], ['How long would it take to read it all?', 'In minutes. Pick one.']),
    },
    { type: 'countdown', refs: ['sections'], copy: c(['Lo que hay adentro', 'Toca para revelar las secciones.'], ['What’s inside', 'Tap to reveal the sections.']) },
    { type: 'versus', refs: ['links'], refs2: ['images'], copy: c(['¿Más enlaces o más imágenes?', 'Toca el que creas que ganó.'], ['More links or more images?', 'Tap the one you think won.']) },
    { type: 'timeline', refs: ['items_by_month'], copy: c(['Fechas del año', ''], ['Dates of the year', '']) },
    { type: 'highlight', refs: ['*'], copy: c(['Algo que destaca', ''], ['Something that stands out', '']) },
    { type: 'freeform', copy: c(['Datos sueltos', ''], ['Odds and ends', '']) },
    { type: 'persona' },
    { type: 'summary' },
  ],
};

export function recipeFor(kind: SourceKind): Slot[] {
  return RECIPES[kind] ?? RECIPES.generic;
}
