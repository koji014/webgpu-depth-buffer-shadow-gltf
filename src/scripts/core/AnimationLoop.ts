type AnimationLoopCallback = (time: number, deltaTime: number) => void;

export default class AnimationLoop {
  private readonly callback: AnimationLoopCallback;
  private requestId: number | null = null;
  private previousTime: number | null = null;

  constructor(callback: AnimationLoopCallback) {
    this.callback = callback;
    this.onAnimationFrame = this.onAnimationFrame.bind(this);
  }

  start() {
    if (this.requestId !== null) return;
    this.requestId = requestAnimationFrame(this.onAnimationFrame);
  }

  stop() {
    if (this.requestId === null) return;
    cancelAnimationFrame(this.requestId);
    this.requestId = null;
    this.previousTime = null;
  }

  private onAnimationFrame(time: number) {
    const deltaTime = this.previousTime === null ? 0 : time - this.previousTime;
    this.previousTime = time;
    this.requestId = requestAnimationFrame(this.onAnimationFrame);
    this.callback(time, deltaTime);
  }
}
