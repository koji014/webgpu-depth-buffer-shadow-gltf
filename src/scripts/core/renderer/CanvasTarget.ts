export type SampleCount = 1 | 4;

export default class CanvasTarget {
  readonly colorFormat: GPUTextureFormat;
  readonly depthFormat: GPUTextureFormat = 'depth24plus';
  readonly sampleCount: SampleCount;
  private readonly canvas: HTMLCanvasElement;
  private readonly device: GPUDevice;
  private readonly context: GPUCanvasContext;
  private readonly resizeObserver: ResizeObserver;
  private multisampleTexture: GPUTexture | null = null;
  private depthTexture: GPUTexture | null = null;

  onResize: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, device: GPUDevice, sampleCount: SampleCount) {
    this.canvas = canvas;
    this.device = device;
    this.sampleCount = sampleCount;

    const context = canvas.getContext('webgpu');
    if (!context) {
      throw new Error('WebGPU のコンテキストを取得できませんでした');
    }
    this.context = context;

    this.colorFormat = navigator.gpu.getPreferredCanvasFormat();
    this.context.configure({
      device,
      format: this.colorFormat,
    });

    this.resizeObserver = new ResizeObserver((entries) => this.resize(entries));
    this.resizeObserver.observe(canvas);
  }

  get width() {
    return this.canvas.width;
  }

  get height() {
    return this.canvas.height;
  }

  getCurrentTextureViews() {
    const canvasTexture = this.context.getCurrentTexture();

    if (
      !this.depthTexture ||
      this.depthTexture.width !== canvasTexture.width ||
      this.depthTexture.height !== canvasTexture.height
    ) {
      this.multisampleTexture?.destroy();
      this.depthTexture?.destroy();
      const size = [canvasTexture.width, canvasTexture.height];
      this.multisampleTexture =
        this.sampleCount > 1
          ? this.device.createTexture({
              size,
              format: this.colorFormat,
              sampleCount: this.sampleCount,
              usage: GPUTextureUsage.RENDER_ATTACHMENT,
            })
          : null;
      this.depthTexture = this.device.createTexture({
        size,
        format: this.depthFormat,
        sampleCount: this.sampleCount,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
    }

    const canvasDepthView = this.depthTexture.createView();

    if (!this.multisampleTexture) {
      return { canvasColorView: canvasTexture.createView(), canvasDepthView };
    }

    return {
      canvasColorView: this.multisampleTexture.createView(),
      canvasResolveView: canvasTexture.createView(),
      canvasDepthView,
    };
  }

  dispose() {
    this.resizeObserver.disconnect();
    this.multisampleTexture?.destroy();
    this.multisampleTexture = null;
    this.depthTexture?.destroy();
    this.depthTexture = null;
    this.context.unconfigure();
  }

  private resize(entries: ResizeObserverEntry[]) {
    for (const entry of entries) {
      const width = entry.contentBoxSize[0].inlineSize * devicePixelRatio;
      const height = entry.contentBoxSize[0].blockSize * devicePixelRatio;

      const maxSize = this.device.limits.maxTextureDimension2D;
      this.canvas.width = Math.max(1, Math.min(width, maxSize));
      this.canvas.height = Math.max(1, Math.min(height, maxSize));
    }

    this.onResize?.();
  }
}
