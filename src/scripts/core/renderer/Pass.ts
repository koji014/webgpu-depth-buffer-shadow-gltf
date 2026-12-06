import type { FrameContext } from './FrameContext';

export interface Pass {
  execute(encoder: GPUCommandEncoder, frameContext: FrameContext): void;
}
