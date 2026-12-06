import type { Geometry } from '@core/scene/Geometry';
import type Scene from '@core/scene/Scene';
import type SceneGraphNode from '@core/scene/SceneGraphNode';
import { type Mat3, type Mat4, mat3, mat4 } from 'wgpu-matrix';
import type CanvasTarget from './CanvasTarget';
import type { SharedBindGroupLayouts } from './createSharedBindGroupLayouts';
import type { FrameContext, LightItem, RenderItem } from './FrameContext';
import type { Pass } from './Pass';
import {
  createGeometryBuffers,
  destroyGeometryBuffers,
  type GeometryBuffers,
} from './resources/createGeometryBuffers';

interface NodeUniform {
  buffer: GPUBuffer;
  bindGroup: GPUBindGroup;
}

export default class Renderer {
  private readonly device: GPUDevice;
  private readonly target: CanvasTarget;
  private readonly layouts: SharedBindGroupLayouts;
  private readonly passes: Pass[];
  private readonly cameraUniformBuffer: GPUBuffer;
  private readonly cameraViewMatrix: Mat4 = mat4.create();
  private readonly cameraProjectionMatrix: Mat4 = mat4.create();
  private readonly cameraViewProjectionMatrix: Mat4 = mat4.create();
  private readonly normalMatrix: Mat3 = mat3.create();
  private readonly geometryBuffers = new Map<Geometry, GeometryBuffers>();
  private readonly nodeUniforms = new Map<SceneGraphNode, NodeUniform>();

  constructor(
    device: GPUDevice,
    target: CanvasTarget,
    layouts: SharedBindGroupLayouts,
    passes: Pass[],
  ) {
    this.device = device;
    this.target = target;
    this.layouts = layouts;
    this.passes = passes;

    // viewProjectionMatrix: mat4x4f
    this.cameraUniformBuffer = device.createBuffer({
      label: 'camera',
      size: 4 * 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
  }

  render(scene: Scene, cameraNode: SceneGraphNode) {
    const { camera } = cameraNode;
    if (!camera) {
      throw new Error('cameraNode にカメラが設定されていません');
    }

    scene.updateWorldMatrices();

    mat4.inverse(cameraNode.worldMatrix, this.cameraViewMatrix);
    mat4.perspective(
      camera.fovy,
      this.target.width / this.target.height,
      camera.near,
      camera.far,
      this.cameraProjectionMatrix,
    );
    mat4.multiply(
      this.cameraProjectionMatrix,
      this.cameraViewMatrix,
      this.cameraViewProjectionMatrix,
    );
    this.device.queue.writeBuffer(this.cameraUniformBuffer, 0, this.cameraViewProjectionMatrix);

    const { renderItems, lights } = this.prepareSceneItems(scene);

    const encoder = this.device.createCommandEncoder();

    const { canvasColorView, canvasResolveView, canvasDepthView } =
      this.target.getCurrentTextureViews();
    const frameContext: FrameContext = {
      canvasColorView,
      canvasResolveView,
      canvasDepthView,
      cameraUniformBuffer: this.cameraUniformBuffer,
      renderItems,
      lights,
    };

    for (const pass of this.passes) {
      pass.execute(encoder, frameContext);
    }

    const commandBuffer = encoder.finish();
    this.device.queue.submit([commandBuffer]);
  }

  dispose() {
    this.cameraUniformBuffer.destroy();
    for (const buffers of this.geometryBuffers.values()) {
      destroyGeometryBuffers(buffers);
    }
    for (const uniform of this.nodeUniforms.values()) {
      uniform.buffer.destroy();
    }
  }

  private prepareSceneItems(scene: Scene) {
    const renderItems: RenderItem[] = [];
    const lights: LightItem[] = [];

    scene.traverse((node) => {
      const { mesh, light } = node;
      if (light) lights.push({ node, light });
      if (!mesh) return;

      const nodeUniform = this.getNodeUniform(node);

      const nm = this.normalMatrix;
      mat3.transpose(mat3.inverse(mat3.fromMat4(node.worldMatrix, nm), nm), nm); // mat3x4f

      this.device.queue.writeBuffer(nodeUniform.buffer, 0, node.worldMatrix);
      this.device.queue.writeBuffer(nodeUniform.buffer, 4 * 16, this.normalMatrix);

      for (const { geometry, material } of mesh.primitives) {
        renderItems.push({
          geometry: this.getGeometryBuffers(geometry),
          nodeBindGroup: nodeUniform.bindGroup,
          material,
        });
      }
    });

    return { renderItems, lights };
  }

  private getGeometryBuffers(geometry: Geometry) {
    let buffers = this.geometryBuffers.get(geometry);
    if (!buffers) {
      buffers = createGeometryBuffers(this.device, geometry);
      this.geometryBuffers.set(geometry, buffers);
    }
    return buffers;
  }

  private getNodeUniform(node: SceneGraphNode) {
    let uniform = this.nodeUniforms.get(node);
    if (!uniform) {
      const label = node.name ?? 'node';
      // modelMatrix: mat4x4f + normalMatrix: mat3x3f（size: 48 bytes / alignment: 16）
      const buffer = this.device.createBuffer({
        label,
        size: 4 * 16 + 4 * 12,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      const bindGroup = this.device.createBindGroup({
        label,
        layout: this.layouts.node,
        entries: [
          {
            binding: 0,
            resource: { buffer },
          },
        ],
      });
      uniform = { buffer, bindGroup };
      this.nodeUniforms.set(node, uniform);
    }
    return uniform;
  }
}
