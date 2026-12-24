// Silence jsdom's unimplemented Canvas 2D stderr noise while keeping real DOM tests fast.
if (typeof HTMLCanvasElement !== 'undefined') {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    value: () => null,
    configurable: true,
  });
}
