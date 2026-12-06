import type { Geometry } from '@core/scene/Geometry';

export interface GeometryBuffers {
  position: GPUBuffer;
  normal: GPUBuffer;
  texCoord: GPUBuffer;
  index: GPUBuffer;
  indexFormat: GPUIndexFormat;
  indexCount: number;
}

// writeBuffer に渡す data のサイズは 4 バイトアライメントにする必要がある
const alignTo4Bytes = (data: Float32Array | Uint16Array | Uint32Array) => {
  if (data.byteLength % 4 === 0) return data;

  // 要素数が奇数の Uint16Array のみ対象
  const padded = new Uint16Array(data.length + 1);
  padded.set(data);
  return padded;
};

const createBufferWithData = (
  device: GPUDevice,
  data: Float32Array | Uint16Array | Uint32Array,
  usage: GPUBufferUsageFlags,
) => {
  const aligned = alignTo4Bytes(data);

  const buffer = device.createBuffer({
    size: aligned.byteLength,
    usage: usage | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(buffer, 0, aligned);

  return buffer;
};

export const createGeometryBuffers = (device: GPUDevice, geometry: Geometry): GeometryBuffers => {
  const { attributes, indices } = geometry;

  return {
    position: createBufferWithData(device, attributes.POSITION, GPUBufferUsage.VERTEX),
    normal: createBufferWithData(device, attributes.NORMAL, GPUBufferUsage.VERTEX),
    texCoord: createBufferWithData(device, attributes.TEXCOORD, GPUBufferUsage.VERTEX),
    index: createBufferWithData(device, indices, GPUBufferUsage.INDEX),
    indexFormat: indices instanceof Uint32Array ? 'uint32' : 'uint16',
    indexCount: indices.length,
  };
};

export const destroyGeometryBuffers = (buffers: GeometryBuffers) => {
  buffers.position.destroy();
  buffers.normal.destroy();
  buffers.texCoord.destroy();
  buffers.index.destroy();
};
