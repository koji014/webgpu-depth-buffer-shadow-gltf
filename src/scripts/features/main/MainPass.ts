import type { SampleCount } from '@core/renderer/CanvasTarget';
import type { SharedBindGroupLayouts } from '@core/renderer/createSharedBindGroupLayouts';
import type { FrameContext } from '@core/renderer/FrameContext';
import type { Pass } from '@core/renderer/Pass';
import type { EncodedImage } from '@core/scene/EncodedImage';
import type { Material } from '@core/scene/Material';
import { mat4, type Vec3, vec3 } from 'wgpu-matrix';
import shader from './main.wgsl?raw';

interface Shadow {
  shadowMapView: GPUTextureView;
  lightUniformBuffer: GPUBuffer;
}

interface MaterialUniform {
  buffer: GPUBuffer;
  bindGroup: GPUBindGroup;
}

export default class MainPass implements Pass {
  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  // pass
  private readonly passLayout: GPUBindGroupLayout;
  private passBindGroup: GPUBindGroup | null = null;
  // material
  private readonly materialLayout: GPUBindGroupLayout;
  private readonly materialUniforms = new Map<Material, MaterialUniform>();
  private readonly colorSampler: GPUSampler;
  // texture
  private readonly textures: ReadonlyMap<EncodedImage, GPUTexture>;
  private readonly whiteTexture: GPUTexture;
  // light
  private readonly lightUniformBuffer: GPUBuffer;
  // shadow
  private readonly shadow: Shadow;
  private readonly shadowSampler: GPUSampler;
  // reused per frame
  private readonly lightPosition: Vec3 = vec3.create();

  constructor(
    device: GPUDevice,
    canvasColorFormat: GPUTextureFormat,
    canvasDepthFormat: GPUTextureFormat,
    canvasSampleCount: SampleCount,
    layouts: SharedBindGroupLayouts,
    shadow: Shadow,
    textures: ReadonlyMap<EncodedImage, GPUTexture>,
  ) {
    this.device = device;
    this.shadow = shadow;
    this.textures = textures;

    this.passLayout = device.createBindGroupLayout({
      label: 'pass',
      entries: [
        {
          // camera
          binding: 0,
          visibility: GPUShaderStage.VERTEX,
          buffer: {
            type: 'uniform',
          },
        },
        {
          // light
          binding: 1,
          visibility: GPUShaderStage.FRAGMENT,
          buffer: {
            type: 'uniform',
          },
        },
        {
          // shadowLight
          binding: 2,
          visibility: GPUShaderStage.VERTEX,
          buffer: {
            type: 'uniform',
          },
        },
        {
          // shadowTexture
          binding: 3,
          visibility: GPUShaderStage.FRAGMENT,
          texture: {
            sampleType: 'depth',
          },
        },
        {
          // shadowSampler
          binding: 4,
          visibility: GPUShaderStage.FRAGMENT,
          sampler: {
            type: 'comparison',
          },
        },
      ],
    });

    this.materialLayout = device.createBindGroupLayout({
      label: 'material',
      entries: [
        {
          // material
          binding: 0,
          visibility: GPUShaderStage.FRAGMENT,
          buffer: {
            type: 'uniform',
          },
        },
        {
          // colorTexture
          binding: 1,
          visibility: GPUShaderStage.FRAGMENT,
          texture: {},
        },
        {
          // colorSampler
          binding: 2,
          visibility: GPUShaderStage.FRAGMENT,
          sampler: {},
        },
      ],
    });

    // position: vec3f（size: 16 bytes）
    this.lightUniformBuffer = device.createBuffer({
      label: 'light',
      size: 4 * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    this.shadowSampler = device.createSampler({
      compare: 'greater',
      magFilter: 'linear',
      minFilter: 'linear',
    });

    this.colorSampler = device.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'linear',
    });

    this.whiteTexture = device.createTexture({
      label: 'white',
      size: [1, 1],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });

    device.queue.writeTexture(
      { texture: this.whiteTexture },
      new Uint8Array([255, 255, 255, 255]),
      { bytesPerRow: 4 },
      [1, 1],
    );

    const module = device.createShaderModule({ code: shader });

    const layout = device.createPipelineLayout({
      bindGroupLayouts: [this.passLayout, layouts.node, this.materialLayout],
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
          {
            arrayStride: 3 * 4, // normal
            attributes: [
              {
                shaderLocation: 1,
                offset: 0,
                format: 'float32x3',
              },
            ],
          },
          {
            arrayStride: 2 * 4, // texCoord
            attributes: [
              {
                shaderLocation: 2,
                offset: 0,
                format: 'float32x2',
              },
            ],
          },
        ],
      },
      fragment: {
        module,
        entryPoint: 'fs',
        targets: [{ format: canvasColorFormat }],
      },
      depthStencil: {
        depthWriteEnabled: true,
        depthCompare: 'less',
        format: canvasDepthFormat,
      },
      primitive: {
        cullMode: 'back',
      },
      multisample: {
        count: canvasSampleCount,
      },
    });
  }

  execute(encoder: GPUCommandEncoder, frameContext: FrameContext) {
    const {
      canvasColorView,
      canvasResolveView,
      canvasDepthView,
      cameraUniformBuffer,
      renderItems,
      lights,
    } = frameContext;

    if (lights.length !== 1) {
      throw new Error(`ライトが 1 個ではありません（${lights.length} 個）`);
    }
    const [{ node: lightNode }] = lights;

    mat4.getTranslation(lightNode.worldMatrix, this.lightPosition);
    this.device.queue.writeBuffer(this.lightUniformBuffer, 0, this.lightPosition);

    const renderPassDescriptor: GPURenderPassDescriptor = {
      colorAttachments: [
        {
          view: canvasColorView,
          resolveTarget: canvasResolveView,
          clearValue: [0, 0, 0, 1],
          loadOp: 'clear',
          // MSAA： resolveTarget に書き出したら中身は不要 / without MSAA ：canvas に描いた中身を残す
          storeOp: canvasResolveView ? 'discard' : 'store',
        },
      ],
      depthStencilAttachment: {
        view: canvasDepthView,
        depthClearValue: 1.0,
        depthLoadOp: 'clear',
        depthStoreOp: 'discard', // 深度はパスが終わったら不要
      },
    };

    const pass = encoder.beginRenderPass(renderPassDescriptor);

    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.getPassBindGroup(cameraUniformBuffer));

    for (const { geometry, nodeBindGroup, material } of renderItems) {
      const { position, normal, texCoord, index, indexFormat, indexCount } = geometry;

      pass.setBindGroup(1, nodeBindGroup);
      pass.setBindGroup(2, this.getMaterialBindGroup(material));
      pass.setVertexBuffer(0, position);
      pass.setVertexBuffer(1, normal);
      pass.setVertexBuffer(2, texCoord);
      pass.setIndexBuffer(index, indexFormat);
      pass.drawIndexed(indexCount);
    }

    pass.end();
  }

  dispose() {
    for (const uniform of this.materialUniforms.values()) {
      uniform.buffer.destroy();
    }
    this.whiteTexture.destroy();
    this.lightUniformBuffer.destroy();
  }

  private getPassBindGroup(cameraUniformBuffer: GPUBuffer) {
    if (!this.passBindGroup) {
      this.passBindGroup = this.device.createBindGroup({
        label: 'pass',
        layout: this.passLayout,
        entries: [
          {
            binding: 0,
            resource: { buffer: cameraUniformBuffer },
          },
          {
            binding: 1,
            resource: { buffer: this.lightUniformBuffer },
          },
          {
            binding: 2,
            resource: { buffer: this.shadow.lightUniformBuffer },
          },
          {
            binding: 3,
            resource: this.shadow.shadowMapView,
          },
          {
            binding: 4,
            resource: this.shadowSampler,
          },
        ],
      });
    }
    return this.passBindGroup;
  }

  private getMaterialBindGroup(material: Material) {
    let uniform = this.materialUniforms.get(material);
    if (!uniform) {
      // color: vec4f
      const buffer = this.device.createBuffer({
        label: 'material',
        size: 4 * 4,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      this.device.queue.writeBuffer(buffer, 0, new Float32Array(material.color));
      const bindGroup = this.device.createBindGroup({
        label: 'material',
        layout: this.materialLayout,
        entries: [
          {
            binding: 0,
            resource: { buffer },
          },
          {
            binding: 1,
            resource: this.getColorTexture(material).createView(),
          },
          {
            binding: 2,
            resource: this.colorSampler,
          },
        ],
      });
      uniform = { buffer, bindGroup };
      this.materialUniforms.set(material, uniform);
    }
    return uniform.bindGroup;
  }

  private getColorTexture(material: Material) {
    const { colorTexture } = material;
    if (!colorTexture) return this.whiteTexture;

    const texture = this.textures.get(colorTexture);
    if (!texture) {
      throw new Error('テクスチャが読み込まれていません');
    }
    return texture;
  }
}
