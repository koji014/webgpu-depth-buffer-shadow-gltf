import type { EncodedImage } from './EncodedImage';
import type SceneGraphNode from './SceneGraphNode';

export const collectImages = (node: SceneGraphNode) => {
  const images = new Set<EncodedImage>();
  node.traverse(({ mesh }) => {
    for (const { material } of mesh?.primitives ?? []) {
      if (material.colorTexture) images.add(material.colorTexture);
    }
  });
  return [...images];
};
