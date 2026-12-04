import type { Theme } from './plan';

/** One tone of a theme: background, ink (text) and pop (accent). */
export interface Tone {
  bg: string;
  ink: string;
  pop: string;
}

/**
 * Theme palettes, five tones each. The web app mirrors these as CSS variables in
 * apps/web/src/styles.scss; the API uses them to draw share thumbnails.
 */
export const THEME_TONES: Record<Theme, [Tone, Tone, Tone, Tone, Tone]> = {
  sunset: [
    { bg: '#ff4e2b', ink: '#1b0a2a', pop: '#ffe14d' },
    { bg: '#2a0b3d', ink: '#ffe9d6', pop: '#ff6b9a' },
    { bg: '#ffb01f', ink: '#2a0b3d', pop: '#ff4e2b' },
    { bg: '#ff7bac', ink: '#2a0b3d', pop: '#fff35c' },
    { bg: '#7a1fff', ink: '#fff4e0', pop: '#ffb01f' },
  ],
  arcade: [
    { bg: '#0b0b1f', ink: '#e8ff4d', pop: '#ff3cac' },
    { bg: '#3cffb0', ink: '#0b0b1f', pop: '#6a00ff' },
    { bg: '#6a00ff', ink: '#f1f0ff', pop: '#3cffb0' },
    { bg: '#ff3cac', ink: '#0b0b1f', pop: '#e8ff4d' },
    { bg: '#e8ff4d', ink: '#0b0b1f', pop: '#6a00ff' },
  ],
  jungle: [
    { bg: '#0f3d2e', ink: '#d6ff7a', pop: '#ff8a3d' },
    { bg: '#d6ff7a', ink: '#0f3d2e', pop: '#ff4f79' },
    { bg: '#ff8a3d', ink: '#0f2a20', pop: '#fff1c1' },
    { bg: '#1f7a4d', ink: '#fff1c1', pop: '#d6ff7a' },
    { bg: '#fff1c1', ink: '#0f3d2e', pop: '#ff8a3d' },
  ],
  bubblegum: [
    { bg: '#ff8ad8', ink: '#2b0a3d', pop: '#fff06a' },
    { bg: '#8af3ff', ink: '#2b0a3d', pop: '#ff5fa2' },
    { bg: '#2b0a3d', ink: '#ffd1f0', pop: '#8af3ff' },
    { bg: '#fff06a', ink: '#2b0a3d', pop: '#ff5fa2' },
    { bg: '#b78cff', ink: '#1a0630', pop: '#fff06a' },
  ],
  citrus: [
    { bg: '#ffd400', ink: '#1f2a00', pop: '#ff5a00' },
    { bg: '#ff7a00', ink: '#1f0f00', pop: '#fff2b3' },
    { bg: '#0fa958', ink: '#fffbe6', pop: '#ffd400' },
    { bg: '#fff2b3', ink: '#1f3a00', pop: '#ff7a00' },
    { bg: '#1f3a00', ink: '#ffd400', pop: '#ff7a00' },
  ],
  ocean: [
    { bg: '#0047ff', ink: '#e6f7ff', pop: '#5cf2ff' },
    { bg: '#5cf2ff', ink: '#001a4d', pop: '#ff5c7a' },
    { bg: '#001a4d', ink: '#5cf2ff', pop: '#ffd23f' },
    { bg: '#ff5c7a', ink: '#001a4d', pop: '#e6f7ff' },
    { bg: '#e6f7ff', ink: '#0047ff', pop: '#ff5c7a' },
  ],
  cosmic: [
    { bg: '#120024', ink: '#f5e1ff', pop: '#ff4fd8' },
    { bg: '#4b00ff', ink: '#f5e1ff', pop: '#00f0ff' },
    { bg: '#ff4fd8', ink: '#120024', pop: '#ffe600' },
    { bg: '#00f0ff', ink: '#120024', pop: '#4b00ff' },
    { bg: '#ffe600', ink: '#120024', pop: '#ff4fd8' },
  ],
  candy: [
    { bg: '#ff2e63', ink: '#fff5f7', pop: '#ffde59' },
    { bg: '#08d9d6', ink: '#252a34', pop: '#ff2e63' },
    { bg: '#252a34', ink: '#eaeaea', pop: '#08d9d6' },
    { bg: '#ffde59', ink: '#252a34', pop: '#ff2e63' },
    { bg: '#a66cff', ink: '#ffffff', pop: '#ffde59' },
  ],
};
