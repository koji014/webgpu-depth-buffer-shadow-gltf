import type { EncodedImage } from './EncodedImage';

export interface Material {
  color: [number, number, number, number];
  colorTexture?: EncodedImage;
}
