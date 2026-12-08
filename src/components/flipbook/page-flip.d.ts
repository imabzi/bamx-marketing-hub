// page-flip 2.0.7 ships no TypeScript declarations. This covers the public API
// used by the viewer; see node_modules/page-flip/src/PageFlip.ts for reference.
declare module 'page-flip' {
  export type PageFlipOrientation = 'portrait' | 'landscape';
  export type FlipCorner = 'top' | 'bottom';
  export type FlippingState = 'user_fold' | 'fold_corner' | 'flipping' | 'read';

  export interface PageFlipEvent<T = unknown> {
    data: T;
    object: PageFlip;
  }

  export interface PageRect {
    left: number;
    top: number;
    width: number;
    height: number;
    pageWidth: number;
  }

  export interface PageFlipSettings {
    width: number;
    height: number;
    size?: 'fixed' | 'stretch';
    minWidth?: number;
    maxWidth?: number;
    minHeight?: number;
    maxHeight?: number;
    drawShadow?: boolean;
    flippingTime?: number;
    usePortrait?: boolean;
    startZIndex?: number;
    startPage?: number;
    autoSize?: boolean;
    maxShadowOpacity?: number;
    showCover?: boolean;
    mobileScrollSupport?: boolean;
    swipeDistance?: number;
    clickEventForward?: boolean;
    useMouseEvents?: boolean;
    showPageCorners?: boolean;
    disableFlipByClick?: boolean;
  }

  export class PageFlip {
    constructor(element: HTMLElement, settings: PageFlipSettings);
    loadFromImages(images: string[]): void;
    loadFromHTML(items: NodeListOf<HTMLElement> | HTMLElement[]): void;
    updateFromImages(images: string[]): void;
    updateFromHtml(items: NodeListOf<HTMLElement> | HTMLElement[]): void;
    /** Removes the book DOM, including the element passed to the constructor. */
    destroy(): void;
    clear(): void;
    update(): void;
    getPageCount(): number;
    getCurrentPageIndex(): number;
    getOrientation(): PageFlipOrientation;
    getBoundsRect(): PageRect;
    getState(): FlippingState;
    getSettings(): Required<PageFlipSettings>;
    /** Internal renderer; exposed by the library but not part of its documented API. */
    getRender(): unknown;
    turnToPage(pageNum: number): void;
    turnToNextPage(): void;
    turnToPrevPage(): void;
    flip(pageNum: number, corner?: FlipCorner): void;
    flipNext(corner?: FlipCorner): void;
    flipPrev(corner?: FlipCorner): void;
    on(event: 'flip', callback: (event: PageFlipEvent<number>) => void): PageFlip;
    on(event: 'changeOrientation', callback: (event: PageFlipEvent<PageFlipOrientation>) => void): PageFlip;
    on(event: 'changeState', callback: (event: PageFlipEvent<FlippingState>) => void): PageFlip;
    on(event: 'init' | 'update', callback: (event: PageFlipEvent<{ page: number; mode: PageFlipOrientation }>) => void): PageFlip;
    off(event: 'flip' | 'changeOrientation' | 'changeState' | 'init' | 'update'): void;
  }
}
