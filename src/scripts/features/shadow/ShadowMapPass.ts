import type { SharedBindGroupLayouts } from '@core/renderer/createSharedBindGroupLayouts';
import type { FrameContext } from '@core/renderer/FrameContext';
import type { Pass } from '@core/renderer/Pass';
import { type Mat4, mat4 } from 'wgpu-matrix';
import shader from './shadow.wgsl?raw';

const SHADOW_MAP_SIZE = 2048;
const NEAR = 0.1;
const FAR = 150;

export default class ShadowMapPass implements Pass {
  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  // shadow map
  private readonly shadowMap: GPUTexture;
  readonly shadowMapView: GPUTextureView;
  // pass
  private readonly passBindGroup: GPUBindGroup;
  // light
  readonly lightUniformBuffer: GPUBuffer;
  // reused per frame
  private readonly lightViewMatrix: Mat4 = mat4.create();
  private readonly lightProjectionMatrix: Mat4 = mat4.create();
  private readonly lightViewProjectionMatrix: Mat4 = mat4.create();

  constructor(device: GPUDevice, layouts: SharedBindGroupLayouts) {
    this.device = device;

    this.shadowMap = device.createTexture({
      label: 'shadow map',
      size: [SHADOW_MAP_SIZE, SHADOW_MAP_SIZE],
      format: 'depth32float',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    this.shadowMapView = this.shadowMap.createView();

    const passLayout = device.createBindGroupLayout({
      label: 'pass',
      entries: [
        {
          // light
          binding: 0,
          visibility: GPUShaderStage.VERTEX,
          buffer: {
            type: 'uniform',
          },
        },
      ],
    });

    // viewProjectionMatrix: mat4x4f
    this.lightUniformBuffer = device.createBuffer({
      label: 'light',
      size: 4 * 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    this.passBindGroup = device.createBindGroup({
      label: 'pass',
      layout: passLayout,
      entries: [
        {
          binding: 0,
          resource: { buffer: this.lightUniformBuffer },
        },
      ],
    });

    const module = device.createShaderModule({ code: shader });

    const layout = device.createPipelineLayout({
      bindGroupLayouts: [passLayout, layouts.node],
    });

    this.pipeline = device.createRenderPipeline({
      layout,
      vertex: {
        module,
        entryPoint: 'vs',
        buffers: [
          {
            arrayStride: 3 * 4, // position
            attributes: [
              {
                shaderLocation: 0,
                offset: 0,
                format: 'float32x3',
              },
            ],
          },
        ],
      },
      depthStencil: {
        depthWriteEnabled: true,
        depthCompare: 'less',
        format: this.shadowMap.format,
      },
      primitive: {
        cullMode: 'back',
      },
    });
  }

  execute(encoder: GPUCommandEncoder, frameContext: FrameContext) {
    const { renderItems, lights } = frameContext;

    if (lights.length !== 1) {
      throw new Error(`ライトが 1 個ではありません（${lights.length} 個）`);
    }
    const [{ node: lightNode, light }] = lights;

    mat4.inverse(lightNode.worldMatrix, this.lightViewMatrix);
    mat4.perspective(light.fovy, 1, NEAR, FAR, this.lightProjectionMatrix);
    mat4.multiply(this.lightProjectionMatrix, this.lightViewMatrix, this.lightViewProjectionMatrix);
    this.device.queue.writeBuffer(this.lightUniformBuffer, 0, this.lightViewProjectionMatrix);

    const renderPassDescriptor: GPURenderPassDescriptor = {
      colorAttachments: [],
      depthStencilAttachment: {
        view: this.shadowMapView,
        depthClearValue: 1.0,
        depthLoadOp: 'clear',
        depthStoreOp: 'store',
      },
    };

    const pass = encoder.beginRenderPass(renderPassDescriptor);

    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.passBindGroup);

    for (const { geometry, nodeBindGroup } of renderItems) {
      const { position, index, indexFormat, indexCount } = geometry;

      pass.setBindGroup(1, nodeBindGroup);
      pass.setVertexBuffer(0, position);
      pass.setIndexBuffer(index, indexFormat);
      pass.drawIndexed(indexCount);
    }

    pass.end();
  }

  dispose() {
    this.shadowMap.destroy();
    this.lightUniformBuffer.destroy();
  }
}
