import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { form, FormField, pattern, required, submit } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { WrappedSurface } from '../a2ui/wrapped-surface';
import { Soundtrack } from '../audio/soundtrack';
import { detectSource } from '../data/detect';
import { I18n } from '../i18n';
import { NanoPlanner } from '../planner/nano-planner';
import { WrappedGenerator } from '../planner/wrapped-generator';
import { Loader } from './loader';

const EXAMPLES = ['github.com/torvalds', 'letterboxd.com/davidehrlich', 'youtube.com/@Fireship', 'simonwillison.net'];

@Component({
  selector: 'wa-home',
  imports: [FormField, WrappedSurface, Loader, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (busy()) {
      <wa-loader [phase]="generator.phase()" [kind]="detected()?.kind ?? 'generic'" />
    }

    @if (generator.result(); as wrap) {
      <section class="result">
        <wa-wrapped-surface [messages]="wrap.messages" />
        <p class="planner">✦ {{ plannerLabel() }}</p>
        <div class="actions">
          <button type="button" class="btn primary" (click)="share()">🔗 {{ shareLabel() }}</button>
          <button type="button" class="btn" (click)="generator.reset()">↺ {{ t().again }}</button>
        </div>
      </section>
    } @else {
      <!-- ============================================================ hero -->
      <section class="hero" (pointermove)="parallax($event)">
        <div class="copy">
          <p class="kicker">✦ WrapAnything ✦</p>
          <h1>
            <span class="l1">{{ t().heroA }}</span>
            <span class="l2">{{ t().heroB }}</span>
            @for (word of [rotating()]; track word) {
              <span class="rot" [attr.data-i]="rotIndex() % 4">{{ word }}</span>
            }
          </h1>
          <p class="lead">{{ t().lead }}</p>

          <form class="linkbox" (submit)="$event.preventDefault(); create()">
            <span class="detect" [class.on]="!!detected()">
              {{ detected()?.emoji ?? '🔗' }}
              @if (detected(); as d) { <span class="dname">{{ d.name }}</span> }
            </span>
            <label class="visually-hidden" for="url">URL</label>
            <input id="url" type="text" inputmode="url" autocomplete="url" spellcheck="false" [placeholder]="typed()" [formField]="linkForm.url" />
            <button type="submit" class="btn hot go" [disabled]="busy()">{{ t().create }} ✨</button>
          </form>
          @if (linkForm.url().touched() && linkForm.url().invalid()) {
            <p class="error" role="alert">{{ t().invalidUrl }}</p>
          }
          @if (generator.phase() === 'error') {
            <p class="error" role="alert">😵 {{ t().error }} {{ generator.error() }}</p>
          }
          <p class="examples">
            <span>{{ t().examples }}</span>
            @for (ex of examples; track ex) {
              <button type="button" class="chip" (click)="model.set({ url: ex }); create()">{{ ex }}</button>
            }
          </p>
          <p class="promise">{{ t().promise }}</p>
        </div>

        <div class="fan" aria-hidden="true">
          <div class="mini m1" data-theme="arcade" data-tone="1">
            <span class="wa-eyebrow">commits</span>
            <b class="mnum">1.234</b>
            <i class="mtitle">{{ i18n.locale() === 'es' ? 'Tu año en commits' : 'Your year in commits' }}</i>
            <span class="blob"></span>
          </div>
          <div class="mini m2" data-theme="sunset" data-tone="0">
            <i class="mtitle">Top 5</i>
            <ol><li><b>1</b>Paper Tiger</li><li><b>2</b>Siete veranos</li><li><b>3</b>?</li><li><b>4</b>?</li></ol>
            <span class="ring"></span>
          </div>
          <div class="mini m3" data-theme="bubblegum" data-tone="4">
            <span class="memoji">🦉</span>
            <i class="mtitle">{{ i18n.locale() === 'es' ? 'La lechuza nocturna' : 'The night owl' }}</i>
            <span class="foil">✦ {{ t().scratch }} ✦</span>
          </div>
          <span class="sticker st1">🎶</span>
          <span class="sticker st2">🫧</span>
          <span class="sticker st3">🎯</span>
        </div>
      </section>

      <!-- ============================================================ marquee -->
      <div class="marquee" aria-hidden="true">
        <div class="track">
          @for (round of [0, 1]; track round) {
            @for (m of t().marquee; track m) { <span>{{ m }}</span><b>✦</b> }
          }
        </div>
      </div>

      <!-- ============================================================ how -->
      <section class="how">
        <h2>{{ t().howTitle }}</h2>
        <ol>
          @for (step of t().how; track $index) {
            <li [attr.data-i]="$index"><b>{{ $index + 1 }}</b><strong>{{ step[0] }}</strong><span>{{ step[1] }}</span></li>
          }
        </ol>
      </section>

      <!-- ============================================================ play -->
      <section class="play">
        <h2>{{ t().playTitle }}</h2>
        <div class="tiles">
          @for (f of t().play; track $index) {
            <article [attr.data-i]="$index">
              <span class="femoji">{{ f[0] }}</span>
              <strong>{{ f[1] }}</strong>
              <span>{{ f[2] }}</span>
            </article>
          }
        </div>
      </section>

      <!-- ============================================================ demo -->
      <section class="demo">
        <div class="demo-card">
          <h2>{{ t().demoCta }}</h2>
          <div class="demo-actions">
            <a class="btn primary" routerLink="/demo">💻 Dev</a>
            <a class="btn" routerLink="/demo/cine">🎬 {{ i18n.locale() === 'es' ? 'Cine' : 'Film' }}</a>
          </div>
        </div>
      </section>

      <!-- ============================================================ ai -->
      <section class="ai">
        <div class="ai-card" [attr.data-state]="nano.availability()">
          <span class="chipbig">🧠</span>
          <div>
            <h2>{{ t().aiTitle }}</h2>
            <p>{{ t().aiBody }}</p>
            <p class="status">
              @switch (nano.availability()) {
                @case ('available') { ✅ {{ t().localAiAvailable }} }
                @case ('unavailable') { ☁️ {{ t().localAiUnavailable }} }
                @default {
                  ⬇️ {{ t().localAiDownloadable }}
                  <button type="button" class="chip" (click)="enableLocalAi()">{{ t().localAiEnable }}</button>
                }
              }
            </p>
          </div>
        </div>
      </section>

      <footer class="foot">
        <span class="logo">wrap<b>anything</b></span>
        <span>{{ t().footer }}</span>
      </footer>
    }
  `,
  styles: `
    :host { display: block; }

    /* ---------------- hero */
    .hero {
      --px: 0; --py: 0;
      display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); gap: 2rem; align-items: center;
      max-width: 72rem; margin: 0 auto; padding: 2rem 1rem 4rem;
    }
    .kicker { display: inline-block; margin: 0 0 1rem; padding: 0.3rem 0.8rem; border-radius: 999px; background: var(--night); color: var(--c-sun); font-weight: 800; font-size: 0.8rem; letter-spacing: 0.1em; text-transform: uppercase; }
    h1 { margin: 0; font-family: var(--font-display); font-weight: 800; font-stretch: 78%; letter-spacing: -0.045em; line-height: 0.88; font-size: clamp(3.2rem, 9vw, 7.2rem); }
    h1 span { display: block; }
    .l2 { font-size: 0.55em; letter-spacing: -0.03em; margin-top: 0.15em; font-stretch: 90%; }
    .rot {
      display: inline-block !important; margin-top: 0.12em; font-size: 0.62em; white-space: nowrap; padding: 0 0.18em 0.06em; border-radius: 0.18em; border: 0.05em solid var(--night);
      box-shadow: 0.07em 0.07em 0 var(--night); rotate: -2deg; animation: flipin 600ms var(--ease-spring);
    }
    .rot[data-i='0'] { background: var(--c-mint); }
    .rot[data-i='1'] { background: var(--c-pink); }
    .rot[data-i='2'] { background: var(--c-sun); }
    .rot[data-i='3'] { background: var(--c-sky); }
    .lead { font-size: clamp(1.05rem, 2.2vw, 1.3rem); font-weight: 600; max-width: 34rem; margin: 1.4rem 0; color: var(--muted); }
    .linkbox {
      display: flex; align-items: center; gap: 0.4rem; padding: 0.4rem; border-radius: 999px; background: #fff;
      border: 3px solid var(--night); box-shadow: var(--shadow-pop); max-width: 36rem;
    }
    .detect { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.45rem 0.7rem; border-radius: 999px; background: var(--paper); font-size: 1.1rem; transition: background-color 200ms; white-space: nowrap; }
    .detect.on { background: var(--c-mint); animation: wa-pop-in 300ms var(--ease-spring); }
    .dname { font-size: 0.75rem; font-weight: 800; max-width: 7rem; overflow: hidden; text-overflow: ellipsis; }
    input { flex: 1; min-width: 0; border: 0; background: transparent; font-size: 1.05rem; font-weight: 600; padding: 0.6rem 0.2rem; outline: none; }
    .go { flex: none; box-shadow: none; border-width: 2.5px; }
    .go:hover { box-shadow: 3px 3px 0 var(--night); }
    .error { color: #c4002f; font-weight: 700; margin: 0.8rem 0 0; }
    .examples { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; margin: 1.2rem 0 0.6rem; font-weight: 700; }
    .promise { margin: 0.6rem 0 0; font-size: 0.85rem; font-weight: 700; color: var(--muted); }

    /* ---------------- floating cards */
    .fan { position: relative; height: 30rem; }
    .mini {
      position: absolute; width: 11.5rem; aspect-ratio: 9 / 16; border-radius: 1.2rem; border: 3px solid var(--night); padding: 1rem; overflow: hidden;
      background: var(--bg); color: var(--fg); box-shadow: 8px 8px 0 var(--night); display: flex; flex-direction: column; justify-content: center; gap: 0.4rem;
      transition: transform 200ms var(--ease-out);
    }
    .m1 { left: 0; top: 8%; transform: translate(calc(var(--px) * -14px), calc(var(--py) * -10px)) rotate(-9deg); animation: bob 5s ease-in-out infinite; }
    .m2 { left: 33%; top: 0; z-index: 2; transform: translate(calc(var(--px) * 10px), calc(var(--py) * 12px)) rotate(4deg); animation: bob 6s ease-in-out infinite reverse; }
    .m3 { left: 64%; top: 16%; z-index: 1; transform: translate(calc(var(--px) * 18px), calc(var(--py) * -8px)) rotate(11deg); animation: bob 5.5s 0.5s ease-in-out infinite; }
    .mnum { font: 800 3.4rem/0.9 var(--font-display); font-stretch: 75%; color: var(--pop); -webkit-text-stroke: 2px var(--fg); paint-order: stroke fill; }
    .mtitle { font: 800 1.2rem/1 var(--font-display); font-style: normal; font-stretch: 85%; }
    .mini ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.35rem; }
    .mini li { display: flex; gap: 0.5rem; align-items: center; padding: 0.35rem 0.5rem; border-radius: 0.6rem; border: 2px solid var(--fg); font-size: 0.75rem; font-weight: 800; background: var(--bg); }
    .mini li:first-child { background: var(--pop); color: var(--bg); }
    .mini li b { font-family: var(--font-display); font-size: 1rem; }
    .memoji { font-size: 4rem; text-align: center; }
    .m3 .mtitle { text-align: center; }
    .foil { position: absolute; left: 0; right: 0; bottom: 0; height: 38%; display: grid; place-items: center; background: repeating-linear-gradient(45deg, var(--pop) 0 10px, color-mix(in srgb, var(--pop) 80%, black) 10px 20px); color: var(--bg); font-weight: 800; font-size: 0.75rem; clip-path: polygon(0 20%, 30% 0, 60% 25%, 100% 5%, 100% 100%, 0 100%); }
    .blob { position: absolute; width: 9rem; height: 9rem; right: -3rem; bottom: -3rem; border-radius: 40% 60% 55% 45%; background: var(--pop); animation: spin 12s linear infinite; z-index: -1; }
    .mini { isolation: isolate; }
    .ring { position: absolute; width: 8rem; height: 8rem; border-radius: 50%; border: 12px dashed var(--pop); right: -3rem; top: -3rem; animation: spin 14s linear infinite; z-index: -1; }
    .sticker { position: absolute; font-size: 2.6rem; filter: drop-shadow(3px 3px 0 var(--night)); animation: bob 4s ease-in-out infinite; }
    .st1 { left: 0; bottom: 12%; } .st2 { right: 2%; top: 0; animation-delay: -1s; } .st3 { left: 40%; bottom: 0; animation-delay: -2s; }

    /* ---------------- marquee */
    .marquee { overflow: hidden; background: var(--night); color: var(--c-sun); border-block: 3px solid var(--night); rotate: -2deg; margin: 1rem -2rem 4rem; }
    .track { display: flex; gap: 1.6rem; width: max-content; padding: 0.9rem 0; animation: marquee 28s linear infinite; font: 800 clamp(1.6rem, 4vw, 2.6rem) var(--font-display); font-stretch: 80%; text-transform: uppercase; letter-spacing: -0.02em; }
    .track b { color: var(--c-pink); }

    /* ---------------- sections */
    section h2 { font-family: var(--font-display); font-weight: 800; font-stretch: 80%; letter-spacing: -0.04em; font-size: clamp(2.4rem, 6vw, 4.2rem); line-height: 0.9; margin: 0 0 1.6rem; }
    .how, .play, .demo, .ai { max-width: 72rem; margin: 0 auto; padding: 1rem 1rem 4rem; }
    .how ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; }
    .how li { position: relative; padding: 1.4rem; border-radius: var(--radius); border: 3px solid var(--night); box-shadow: var(--shadow-pop); display: grid; gap: 0.4rem; align-content: start; min-height: 13rem; }
    .how li[data-i='0'] { background: var(--c-sun); rotate: -1.5deg; }
    .how li[data-i='1'] { background: var(--c-pink); rotate: 1deg; }
    .how li[data-i='2'] { background: var(--c-mint); rotate: -0.5deg; }
    .how b { font: 800 4rem/0.8 var(--font-display); color: #fff; -webkit-text-stroke: 3px var(--night); paint-order: stroke fill; }
    .how strong { font: 800 1.6rem/1 var(--font-display); }
    .how span { font-weight: 600; }
    .tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; }
    .tiles article {
      padding: 1.2rem; border-radius: var(--radius); border: 3px solid var(--night); background: #fff; display: grid; gap: 0.3rem; align-content: start;
      transition: transform 200ms var(--ease-spring), box-shadow 200ms; box-shadow: 4px 4px 0 var(--night);
    }
    .tiles article:hover { transform: translate(-3px, -3px) rotate(-1deg); box-shadow: 8px 8px 0 var(--night); }
    .tiles article:hover .femoji { animation: wa-shake 500ms; }
    .femoji { font-size: 2.6rem; display: inline-block; width: 4rem; height: 4rem; display: grid; place-items: center; border-radius: 1rem; margin-bottom: 0.4rem; border: 2.5px solid var(--night); }
    .tiles article[data-i='0'] .femoji { background: var(--c-tomato); }
    .tiles article[data-i='1'] .femoji { background: var(--c-sun); }
    .tiles article[data-i='2'] .femoji { background: var(--c-sky); }
    .tiles article[data-i='3'] .femoji { background: var(--c-lime); }
    .tiles article[data-i='4'] .femoji { background: var(--c-orange); }
    .tiles article[data-i='5'] .femoji { background: var(--c-pink); }
    .tiles strong { font: 800 1.3rem/1 var(--font-display); }
    .tiles span:last-child { font-weight: 600; color: var(--muted); }
    .demo-card {
      position: relative; overflow: hidden; padding: 2.4rem 1.6rem; border-radius: 1.8rem; border: 3px solid var(--night); box-shadow: var(--shadow-pop); text-align: center;
      background: radial-gradient(circle at 10% 20%, var(--c-pink) 0 12%, transparent 13%), radial-gradient(circle at 90% 85%, var(--c-sun) 0 16%, transparent 17%), radial-gradient(circle at 85% 15%, var(--c-mint) 0 7%, transparent 8%), var(--c-violet);
      color: #fff;
    }
    .demo-card h2 { margin-bottom: 1.2rem; }
    .demo-actions { display: flex; gap: 0.8rem; justify-content: center; flex-wrap: wrap; }
    .ai-card { display: flex; gap: 1.2rem; align-items: flex-start; padding: 1.6rem; border-radius: 1.8rem; border: 3px solid var(--night); background: var(--c-sky); box-shadow: var(--shadow-pop); }
    .ai-card h2 { font-size: clamp(1.8rem, 4vw, 2.6rem); margin-bottom: 0.6rem; }
    .ai-card p { margin: 0 0 0.6rem; font-weight: 600; max-width: 46rem; }
    .chipbig { font-size: 3rem; }
    .status { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; font-weight: 800 !important; }
    .foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 1rem; max-width: 72rem; margin: 0 auto; padding: 2rem 1rem 3rem; border-top: 3px solid var(--night); font-weight: 600; }
    .logo { font-family: var(--font-display); font-size: 1.3rem; }

    /* ---------------- result */
    .result { display: grid; gap: 0.8rem; justify-items: center; padding: 0 1rem 2rem; }
    .result wa-wrapped-surface { width: 100%; }
    .planner { margin: 0; font-size: 0.85rem; font-weight: 700; color: var(--muted); }
    .actions { display: flex; gap: 0.6rem; flex-wrap: wrap; justify-content: center; }

    @keyframes flipin { from { opacity: 0; transform: rotateX(90deg) translateY(0.3em); } }
    @keyframes bob { 50% { translate: 0 -12px; } }
    @keyframes spin { to { rotate: 360deg; } }
    @keyframes marquee { to { transform: translateX(-50%); } }

    @media (max-width: 820px) {
      .hero { grid-template-columns: 1fr; padding-top: 1rem; gap: 1rem; }
      .fan { height: 19rem; margin-top: 0.5rem; }
      .mini { width: 8.4rem; padding: 0.7rem; }
      .mnum { font-size: 2.3rem; }
      .mtitle { font-size: 0.9rem; }
      .memoji { font-size: 2.6rem; }
      .m1 { left: 0; } .m2 { left: 31%; } .m3 { left: auto; right: 0; }
      .sticker { font-size: 1.8rem; }
      .how ol, .tiles { grid-template-columns: 1fr; }
      .tiles { grid-template-columns: repeat(2, 1fr); }
      .how li { min-height: 0; }
      .linkbox { flex-wrap: wrap; border-radius: 1.4rem; }
      .linkbox input { flex-basis: 60%; }
      .go { width: 100%; }
      .ai-card { flex-direction: column; }
    }
  `,
})
export class Home {
  protected readonly i18n = inject(I18n);
  protected readonly generator = inject(WrappedGenerator);
  protected readonly nano = inject(NanoPlanner);
  private readonly soundtrack = inject(Soundtrack);
  protected readonly t = this.i18n.t;
  protected readonly examples = EXAMPLES;

  protected readonly model = signal({ url: '' });
  protected readonly linkForm = form(this.model, (p) => {
    required(p.url);
    pattern(p.url, /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i);
  });
  protected readonly detected = computed(() => detectSource(this.model().url));

  protected readonly rotIndex = signal(0);
  protected readonly rotating = computed(() => {
    const words = this.t().heroRotating;
    return words[this.rotIndex() % words.length];
  });
  protected readonly typed = signal('');

  protected readonly busy = computed(() => ['reading', 'thinking'].includes(this.generator.phase()));
  protected readonly plannerLabel = computed(() => {
    const planner = this.generator.result()?.planner ?? 'fallback';
    const labels = this.t().plannedBy;
    return planner === 'nano' ? labels.nano : planner === 'fallback' ? labels.fallback : labels.server(planner);
  });
  protected readonly shareLabel = signal('');

  constructor() {
    effect(() => {
      this.shareLabel.set(this.t().share);
      void this.nano.refresh(this.i18n.locale());
    });

    const rot = setInterval(() => this.rotIndex.update((i) => i + 1), 2200);
    // Typewriter placeholder cycling through example links.
    let ex = 0;
    let chars = 0;
    let pause = 0;
    const type = setInterval(() => {
      if (pause-- > 0) return;
      const target = EXAMPLES[ex % EXAMPLES.length];
      chars++;
      this.typed.set(target.slice(0, chars));
      if (chars >= target.length) {
        chars = 0;
        ex++;
        pause = 18;
      }
    }, 70);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(rot);
      clearInterval(type);
    });
  }

  protected parallax(event: PointerEvent): void {
    const el = event.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--px', String(((event.clientX - rect.left) / rect.width - 0.5) * 2));
    el.style.setProperty('--py', String(((event.clientY - rect.top) / rect.height - 0.5) * 2));
  }

  protected create(): void {
    // Inside the click: browsers only allow the soundtrack after a user gesture.
    this.soundtrack.unlock();
    void submit(this.linkForm, async () => {
      await this.generator.generate(this.model().url, this.i18n.locale());
      if (this.generator.result()) window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  protected async enableLocalAi(): Promise<void> {
    (await this.nano.createSession(this.i18n.locale()))?.destroy();
  }

  protected async share(): Promise<void> {
    const wrap = this.generator.result();
    if (!wrap) return;
    const link = await this.generator.share(wrap);
    try {
      await navigator.clipboard.writeText(link);
      this.shareLabel.set(this.t().shared);
    } catch {
      this.shareLabel.set(link);
    }
  }
}
