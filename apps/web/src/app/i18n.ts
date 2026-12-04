import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';
import { pickLocale, type Locale, type SourceKind } from '@wrapanything/core';

/**
 * Runtime i18n (one build, two languages). The locale also decides the language the
 * model writes in, so it is a signal the whole app can read.
 */
const STRINGS = {
  es: {
    // landing
    heroA: 'Tu año,',
    heroB: 'envuelto desde',
    heroRotating: ['tu GitHub', 'tu Letterboxd', 'tu canal', 'tu blog', 'cualquier link'],
    lead: 'Pega un link y lo convertimos en un Wrapped: historias que se juegan, con música original y listas para compartir.',
    placeholder: 'github.com/tu-usuario',
    create: 'Envolver',
    invalidUrl: 'Eso no parece un link. Prueba con algo como github.com/tu-usuario.',
    examples: 'Prueba con',
    detected: 'Detectado',
    promise: 'Sin cuentas · Sin pagar · IA en tu navegador cuando se puede',
    marquee: ['GitHub', 'Letterboxd', 'YouTube', 'Blogs', 'RSS', 'Podcasts', 'Portfolios', 'Cualquier link'],
    howTitle: 'Así de simple',
    how: [
      ['Pega un link', 'Tu perfil, tu canal, tu blog o cualquier página pública.'],
      ['Lo leemos por ti', 'Sacamos los datos reales y una IA escribe la historia. Nunca inventa números.'],
      ['Juega y comparte', 'Adivina, revienta, raspa y descarga cada historia en formato vertical.'],
    ],
    playTitle: 'Historias que se juegan',
    play: [
      ['🎯', 'Adivina el número', 'Antes de ver tu dato, apuesta.'],
      ['🃏', 'Cuenta regresiva', 'Tu top 5 boca abajo, del 5 al 1.'],
      ['🫧', 'Burbujas', 'Revienta lo que más usaste.'],
      ['🗓️', 'Tu año en cuadritos', 'Cada día del año, a un toque.'],
      ['🪙', 'Raspa y gana', 'Descubre tu personaje del año.'],
      ['🎶', 'Música original', 'Una canción generada para tu Wrapped.'],
    ],
    demoCta: 'Ver un Wrapped de ejemplo',
    aiTitle: 'La IA, gratis y cerca',
    aiBody: 'Si tu Chrome trae Gemini Nano, tu Wrapped se escribe en tu compu y no sale de ahí. Si no, usamos modelos abiertos. Y si todo falla, plantillas hechas a mano.',
    localAiAvailable: 'Gemini Nano está activo en este navegador.',
    localAiDownloadable: 'Tu Chrome puede descargar Gemini Nano (una sola vez).',
    localAiEnable: 'Activar IA local',
    localAiUnavailable: 'Este navegador no trae IA local: usaremos modelos abiertos.',
    footer: 'Hecho con datos públicos, modelos abiertos y mucho cariño.',
    // loader
    steps: ['Leyendo', 'Escribiendo', 'Envolviendo'],
    loading: {
      github: ['Contando commits…', 'Midiendo tu racha…', 'Buscando tu lenguaje favorito…', 'Revisando PRs a escondidas…'],
      letterboxd: ['Rebobinando tus películas…', 'Contando estrellas…', 'Barriendo pochoclos…', 'Apagando las luces de la sala…'],
      goodreads: ['Pasando páginas…', 'Ordenando la biblioteca…', 'Quitando el polvo a los clásicos…'],
      youtube: ['Contando vistas…', 'Subiendo el volumen…', 'Ajustando la miniatura…'],
      feed: ['Leyendo tus publicaciones…', 'Buscando tus temas…', 'Subrayando frases…'],
      generic: ['Leyendo la página…', 'Buscando palabras clave…', 'Subrayando lo importante…', 'Contando enlaces…'],
    } satisfies Record<SourceKind, string[]>,
    thinking: ['Escribiendo historias…', 'Inventando tu personaje…', 'Eligiendo colores…', 'Afinando la música…'],
    downloading: (p: number) => `Descargando la IA de tu navegador… ${p}%`,
    // result
    plannedBy: {
      nano: 'Escrito por la IA de tu navegador (Gemini Nano)',
      fallback: 'Armado sin IA, con guiones hechos a mano',
      server: (id: string) => `Escrito por un modelo abierto (${id})`,
    },
    share: 'Guardar y copiar link',
    shared: '¡Link copiado!',
    again: 'Hacer otro',
    error: 'No pudimos leer ese link.',
    notFound: 'Ese Wrapped no existe (o lo borraron).',
    startTitle: (name: string) => `El Wrapped de ${name}`,
    start: 'Toca para empezar',
    soundOn: 'Con sonido',
    // deck
    deck: {
      mute: 'Silenciar',
      unmute: 'Activar sonido',
      shareStory: 'Compartir esta historia',
      pause: 'Pausar',
      play: 'Reproducir',
      prev: 'Historia anterior',
      next: 'Historia siguiente',
      exporting: 'Preparando la imagen…',
      shareImage: 'Compartir',
      download: 'Descargar',
      close: 'Cerrar',
      exportError: 'No pudimos crear la imagen. Prueba otra vez.',
      tapToPlay: 'Juega para seguir',
      replay: 'Ver de nuevo',
    },
    // stories
    tapToStart: 'Toca para avanzar',
    guessRight: ['¡Le atinaste!', '¡Bingo!', '¡Exacto!'],
    guessWrong: ['¡Uy, no!', '¡Casi!', 'Ni cerca 😅'],
    itWas: 'La respuesta era',
    revealNext: 'Toca para revelar',
    revealAll: 'Revelar todo',
    popThem: 'Revienta las burbujas',
    popped: 'reventadas',
    yourPeak: 'Tu pico',
    activeDays: 'días activos',
    bestDay: 'mejor día',
    tapDay: 'Toca un día',
    chooseSide: 'Toca un lado',
    youSaid: 'Dijiste',
    winner: 'Ganó',
    tie: '¡Empate!',
    flip: 'Toca para dar vuelta',
    open: 'Abrir',
    scratch: 'Raspa aquí',
    reveal: 'Revelar',
    personaEyebrow: 'Tu personaje del año',
    cardStyle: 'Estilo',
    shareCard: 'Compartir mi tarjeta',
  },
  en: {
    heroA: 'Your year,',
    heroB: 'wrapped from',
    heroRotating: ['your GitHub', 'your Letterboxd', 'your channel', 'your blog', 'any link'],
    lead: 'Paste a link and we turn it into a Wrapped: playable stories with original music, ready to share.',
    placeholder: 'github.com/your-username',
    create: 'Wrap it',
    invalidUrl: 'That does not look like a link. Try something like github.com/your-username.',
    examples: 'Try',
    detected: 'Detected',
    promise: 'No accounts · No fees · AI in your browser when possible',
    marquee: ['GitHub', 'Letterboxd', 'YouTube', 'Blogs', 'RSS', 'Podcasts', 'Portfolios', 'Any link'],
    howTitle: 'That simple',
    how: [
      ['Paste a link', 'Your profile, channel, blog or any public page.'],
      ['We read it for you', 'We pull the real data and an AI writes the story. It never makes up numbers.'],
      ['Play and share', 'Guess, pop, scratch and download every story in vertical format.'],
    ],
    playTitle: 'Stories you play',
    play: [
      ['🎯', 'Guess the number', 'Place your bet before you see it.'],
      ['🃏', 'Countdown', 'Your top 5 face down, from 5 to 1.'],
      ['🫧', 'Bubbles', 'Pop what you used the most.'],
      ['🗓️', 'Your year in squares', 'Every day of the year, one tap away.'],
      ['🪙', 'Scratch card', 'Uncover your persona of the year.'],
      ['🎶', 'Original music', 'A song generated for your Wrapped.'],
    ],
    demoCta: 'See a sample Wrapped',
    aiTitle: 'AI, free and close',
    aiBody: 'If your Chrome ships Gemini Nano, your Wrapped is written on your computer and never leaves it. Otherwise we use open models. And if all fails, handmade templates.',
    localAiAvailable: 'Gemini Nano is on in this browser.',
    localAiDownloadable: 'Your Chrome can download Gemini Nano (just once).',
    localAiEnable: 'Turn on local AI',
    localAiUnavailable: 'This browser has no local AI: we will use open models.',
    footer: 'Made with public data, open models and a lot of love.',
    steps: ['Reading', 'Writing', 'Wrapping'],
    loading: {
      github: ['Counting commits…', 'Measuring your streak…', 'Finding your favorite language…', 'Peeking at PRs…'],
      letterboxd: ['Rewinding your films…', 'Counting stars…', 'Sweeping popcorn…', 'Dimming the theater lights…'],
      goodreads: ['Turning pages…', 'Sorting the shelves…', 'Dusting off the classics…'],
      youtube: ['Counting views…', 'Turning the volume up…', 'Fixing the thumbnail…'],
      feed: ['Reading your posts…', 'Finding your topics…', 'Underlining quotes…'],
      generic: ['Reading the page…', 'Finding keywords…', 'Underlining what matters…', 'Counting links…'],
    } satisfies Record<SourceKind, string[]>,
    thinking: ['Writing stories…', 'Inventing your persona…', 'Picking colors…', 'Tuning the music…'],
    downloading: (p: number) => `Downloading your browser's AI… ${p}%`,
    plannedBy: {
      nano: "Written by your browser's AI (Gemini Nano)",
      fallback: 'Made without AI, from handmade scripts',
      server: (id: string) => `Written by an open-weight model (${id})`,
    },
    share: 'Save and copy link',
    shared: 'Link copied!',
    again: 'Make another',
    error: 'We could not read that link.',
    notFound: 'That Wrapped does not exist (or was deleted).',
    startTitle: (name: string) => `${name}'s Wrapped`,
    start: 'Tap to start',
    soundOn: 'Sound on',
    deck: {
      mute: 'Mute',
      unmute: 'Unmute',
      shareStory: 'Share this story',
      pause: 'Pause',
      play: 'Play',
      prev: 'Previous story',
      next: 'Next story',
      exporting: 'Preparing the image…',
      shareImage: 'Share',
      download: 'Download',
      close: 'Close',
      exportError: 'We could not create the image. Try again.',
      tapToPlay: 'Play to continue',
      replay: 'Watch again',
    },
    tapToStart: 'Tap to continue',
    guessRight: ['Nailed it!', 'Bingo!', 'Spot on!'],
    guessWrong: ['Oops, no!', 'So close!', 'Not even close 😅'],
    itWas: 'The answer was',
    revealNext: 'Tap to reveal',
    revealAll: 'Reveal all',
    popThem: 'Pop the bubbles',
    popped: 'popped',
    yourPeak: 'Your peak',
    activeDays: 'active days',
    bestDay: 'best day',
    tapDay: 'Tap a day',
    chooseSide: 'Tap a side',
    youSaid: 'You said',
    winner: 'Winner',
    tie: 'It’s a tie!',
    flip: 'Tap to flip',
    open: 'Open',
    scratch: 'Scratch here',
    reveal: 'Reveal',
    personaEyebrow: 'Your persona this year',
    cardStyle: 'Style',
    shareCard: 'Share my card',
  },
} satisfies Record<Locale, unknown>;

export type Strings = (typeof STRINGS)['es'];

@Injectable({ providedIn: 'root' })
export class I18n {
  private readonly document = inject(DOCUMENT);
  readonly locale = signal<Locale>(pickLocale(this.readStored() ?? globalThis.navigator?.language));
  readonly t = computed<Strings>(() => STRINGS[this.locale()] as Strings);

  constructor() {
    effect(() => {
      this.document.documentElement.lang = this.locale();
      try {
        localStorage.setItem('wa:locale', this.locale());
      } catch {
        /* storage unavailable */
      }
    });
  }

  toggle(): void {
    this.locale.update((l) => (l === 'es' ? 'en' : 'es'));
  }

  private readStored(): string | null {
    try {
      return localStorage.getItem('wa:locale');
    } catch {
      return null;
    }
  }
}
