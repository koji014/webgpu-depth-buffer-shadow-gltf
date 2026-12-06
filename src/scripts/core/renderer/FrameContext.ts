import type { Light } from '@core/scene/Light';
import type { Material } from '@core/scene/Material';
import type SceneGraphNode from '@core/scene/SceneGraphNode';
import type { GeometryBuffers } from './resources/createGeometryBuffers';

export interface RenderItem {
  geometry: GeometryBuffers;
  nodeBindGroup: GPUBindGroup;
  material: Material;
}

export interface LightItem {
  node: SceneGraphNode;
  light: Light;
}

export interface FrameContext {
  canvasColorView: GPUTextureView;
  canvasResolveView?: GPUTextureView;
  canvasDepthView: GPUTextureView;
  cameraUniformBuffer: GPUBuffer;
  renderItems: readonly RenderItem[];
  lights: readonly LightItem[];
}
