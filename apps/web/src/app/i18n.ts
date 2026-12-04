import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';
import { pickLocale, type Locale } from '@wrapanything/core';

/**
 * Runtime i18n (one build, two languages). The locale also decides the language the
 * model writes in, so it is a signal the whole app can read.
 */
const STRINGS = {
  es: {
    tagline: 'Un Wrapped de cualquier link.',
    lead: 'Pega tu GitHub, tu Letterboxd, tu canal de YouTube, tu blog o casi cualquier página, y arma tu resumen del año en historias.',
    placeholder: 'github.com/tu-usuario',
    create: 'Armar mi Wrapped',
    invalidUrl: 'Eso no parece un link.',
    examples: 'Prueba con',
    reading: 'Leyendo la página…',
    thinking: 'Pensando las historias…',
    downloading: (p: number) => `Descargando la IA de tu navegador… ${p}%`,
    ready: 'Listo',
    plannedBy: {
      nano: 'Escrito por la IA de tu navegador (Gemini Nano)',
      fallback: 'Armado sin IA, con plantillas',
      server: (id: string) => `Escrito por un modelo abierto (${id})`,
    },
    localAi: 'IA en tu navegador',
    localAiAvailable: 'Activa: Gemini Nano escribe tu Wrapped sin salir de tu compu.',
    localAiDownloadable: 'Chrome puede escribir tu Wrapped en tu compu. Requiere una descarga única.',
    localAiEnable: 'Activar',
    localAiUnavailable: 'No disponible en este navegador: usamos modelos abiertos en el servidor.',
    share: 'Guardar y copiar link',
    shared: '¡Link copiado!',
    again: 'Hacer otro',
    error: 'No pudimos leer ese link.',
    notFound: 'Ese Wrapped no existe (o lo borraron).',
    personaEyebrow: 'Tu personaje del año',
  },
  en: {
    tagline: 'A Wrapped for any link.',
    lead: 'Paste your GitHub, Letterboxd, YouTube channel, blog or almost any page, and get your year in review as stories.',
    placeholder: 'github.com/your-username',
    create: 'Make my Wrapped',
    invalidUrl: 'That does not look like a link.',
    examples: 'Try',
    reading: 'Reading the page…',
    thinking: 'Thinking up the stories…',
    downloading: (p: number) => `Downloading your browser's AI… ${p}%`,
    ready: 'Ready',
    plannedBy: {
      nano: "Written by your browser's AI (Gemini Nano)",
      fallback: 'Made without AI, from templates',
      server: (id: string) => `Written by an open-weight model (${id})`,
    },
    localAi: 'AI in your browser',
    localAiAvailable: 'On: Gemini Nano writes your Wrapped without leaving your computer.',
    localAiDownloadable: 'Chrome can write your Wrapped on your computer. One-time download.',
    localAiEnable: 'Turn on',
    localAiUnavailable: 'Not available in this browser: we use open models on the server.',
    share: 'Save and copy link',
    shared: 'Link copied!',
    again: 'Make another',
    error: 'We could not read that link.',
    notFound: 'That Wrapped does not exist (or was deleted).',
    personaEyebrow: 'Your persona this year',
  },
} satisfies Record<Locale, unknown>;

@Injectable({ providedIn: 'root' })
export class I18n {
  private readonly document = inject(DOCUMENT);
  readonly locale = signal<Locale>(pickLocale(this.readStored() ?? globalThis.navigator?.language));
  readonly t = computed(() => STRINGS[this.locale()]);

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
