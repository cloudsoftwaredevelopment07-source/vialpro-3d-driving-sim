import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverStub {
    observe(): void {
      // No-op en entorno jsdom
    }
    unobserve(): void {
      // No-op en entorno jsdom
    }
    disconnect(): void {
      // No-op en entorno jsdom
    }
  }
  globalThis.ResizeObserver = ResizeObserverStub;
}
