import type { EncodedImage } from '@core/scene/EncodedImage';
import { createTextureFromSource } from 'webgpu-utils';

const createTexture = async (device: GPUDevice, image: EncodedImage) => {
  const bitmap = await createImageBitmap(new Blob([image.data], { type: image.mimeType }));
  const texture = createTextureFromSource(device, bitmap, { mips: true });
  bitmap.close();
  return texture;
};

export const createTextures = async (device: GPUDevice, images: EncodedImage[]) => {
  const textures = new Map<EncodedImage, GPUTexture>();
  await Promise.all(
    images.map(async (image) => {
      textures.set(image, await createTexture(device, image));
    }),
  );
  return textures;
};

export const destroyTextures = (textures: Map<EncodedImage, GPUTexture>) => {
  for (const texture of textures.values()) {
    texture.destroy();
  }
};
