import { Injectable } from '@angular/core';

/**
 * Story → 1080×1920 PNG (Instagram Stories size). Renders the live DOM node with
 * html-to-image, skipping controls marked with `data-export-ignore`. Remote images are
 * already same-origin thanks to /api/img, so the canvas is never tainted.
 */
@Injectable({ providedIn: 'root' })
export class StoryExport {
  async toBlob(node: HTMLElement): Promise<Blob> {
    const { toBlob } = await import('html-to-image');
    await document.fonts?.ready;
    const blob = await toBlob(node, {
      // Draw at the node's own size and let the canvas scale it to exactly 1080×1920.
      canvasWidth: 1080,
      canvasHeight: 1920,
      pixelRatio: 1,
      cacheBust: false,
      filter: (el) => !(el instanceof HTMLElement && 'exportIgnore' in el.dataset),
    });
    if (!blob) throw new Error('Export failed');
    return blob;
  }

  canShareFiles(): boolean {
    const probe = new File([new Blob()], 'x.png', { type: 'image/png' });
    return typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [probe] });
  }

  async share(blob: Blob, filename: string, title: string): Promise<boolean> {
    const file = new File([blob], filename, { type: 'image/png' });
    try {
      await navigator.share({ files: [file], title });
      return true;
    } catch {
      return false;
    }
  }

  download(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
}
