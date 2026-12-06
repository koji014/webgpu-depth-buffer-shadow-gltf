import type { EncodedImage } from '@core/scene/EncodedImage';
import type { Geometry } from '@core/scene/Geometry';
import type { Material } from '@core/scene/Material';
import type { Mesh } from '@core/scene/Mesh';
import SceneGraphNode from '@core/scene/SceneGraphNode';
import {
  type Accessor as GltfAccessor,
  type Material as GltfMaterial,
  type Mesh as GltfMesh,
  type Node as GltfNode,
  Primitive as GltfPrimitive,
  type Texture as GltfTexture,
  getBounds,
  WebIO,
} from '@gltf-transform/core';
import {
  KHRDracoMeshCompression,
  KHRMaterialsPBRSpecularGlossiness,
  type PBRSpecularGlossiness,
} from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import dracoWasmUrl from 'draco3dgltf/draco_decoder_gltf.wasm?url';

const FALLBACK_COLOR: Material['color'] = [1, 0, 0, 1];
const TEXTURED_COLOR: Material['color'] = [1, 1, 1, 1];

export interface Bounds {
  min: [number, number, number];
  max: [number, number, number];
}

export interface GltfModel {
  root: SceneGraphNode;
  bounds: Bounds;
}

const readFloat32 = (accessor: GltfAccessor, semantic: string) => {
  const array = accessor.getArray();
  if (!(array instanceof Float32Array)) {
    throw new Error(`${semantic} が float ではありません`);
  }
  return array;
};

const readIndices = (accessor: GltfAccessor) => {
  const array = accessor.getArray();
  if (array instanceof Uint8Array) return Uint16Array.from(array); // GPUIndexFormat は uint16 / uint32 のみ
  if (array instanceof Uint16Array || array instanceof Uint32Array) return array;
  throw new Error('インデックスの型が未対応です');
};

const resolveColorTexture = (material: GltfMaterial | null) => {
  if (!material) return null;

  const base = material.getBaseColorTexture();
  if (base) {
    const texCoordIndex = material.getBaseColorTextureInfo()?.getTexCoord() ?? 0;
    return { texture: base, texCoordIndex };
  }
  const specularGlossiness = material.getExtension<PBRSpecularGlossiness>(
    KHRMaterialsPBRSpecularGlossiness.EXTENSION_NAME,
  );
  const diffuse = specularGlossiness?.getDiffuseTexture();
  if (diffuse) {
    const texCoordIndex = specularGlossiness?.getDiffuseTextureInfo()?.getTexCoord() ?? 0;
    return { texture: diffuse, texCoordIndex };
  }
  return null;
};

export const loadGltf = async (url: string): Promise<GltfModel> => {
  const io = new WebIO()
    .registerExtensions([KHRMaterialsPBRSpecularGlossiness, KHRDracoMeshCompression])
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule({ locateFile: () => dracoWasmUrl }),
    });
  const doc = await io.read(url);

  const gltfRoot = doc.getRoot();
  const scene = gltfRoot.getDefaultScene() ?? gltfRoot.listScenes()[0];
  if (!scene) {
    return {
      root: new SceneGraphNode('glbRoot'),
      bounds: { min: [0, 0, 0], max: [0, 0, 0] },
    };
  }

  const images = new Map<GltfTexture, EncodedImage>();
  const convertTexture = (gltfTexture: GltfTexture) => {
    let image = images.get(gltfTexture);
    if (!image) {
      const data = gltfTexture.getImage();
      if (!data) return undefined;
      image = { data, mimeType: gltfTexture.getMimeType() };
      images.set(gltfTexture, image);
    }
    return image;
  };

  const materials = new Map<GltfMaterial | null, { material: Material; texCoordIndex: number }>();
  const convertMaterial = (gltfMaterial: GltfMaterial | null) => {
    let entry = materials.get(gltfMaterial);
    if (!entry) {
      const color = resolveColorTexture(gltfMaterial);
      const colorTexture = color ? convertTexture(color.texture) : undefined;
      const material: Material = colorTexture
        ? { color: TEXTURED_COLOR, colorTexture }
        : { color: FALLBACK_COLOR };
      entry = { material, texCoordIndex: color?.texCoordIndex ?? 0 };
      materials.set(gltfMaterial, entry);
    }
    return entry;
  };

  const meshes = new Map<GltfMesh, Mesh>();
  const convertMesh = (gltfMesh: GltfMesh) => {
    let mesh = meshes.get(gltfMesh);
    if (!mesh) {
      mesh = { primitives: [] };
      for (const prim of gltfMesh.listPrimitives()) {
        if (prim.getMode() !== GltfPrimitive.Mode.TRIANGLES) continue;

        const positionAccessor = prim.getAttribute('POSITION');
        const indexAccessor = prim.getIndices();
        if (!positionAccessor || !indexAccessor) continue;
        const position = readFloat32(positionAccessor, 'POSITION');
        const index = readIndices(indexAccessor);

        const normalAccessor = prim.getAttribute('NORMAL');
        const normal = normalAccessor
          ? readFloat32(normalAccessor, 'NORMAL')
          : new Float32Array(position.length);

        const gltfMaterial = prim.getMaterial();
        const { material, texCoordIndex } = convertMaterial(gltfMaterial);
        const texCoordAccessor = prim.getAttribute(`TEXCOORD_${texCoordIndex}`);
        const texCoord = texCoordAccessor
          ? readFloat32(texCoordAccessor, `TEXCOORD_${texCoordIndex}`)
          : new Float32Array((position.length / 3) * 2);

        const geometry: Geometry = {
          attributes: { POSITION: position, NORMAL: normal, TEXCOORD: texCoord },
          indices: index,
        };
        mesh.primitives.push({ geometry, material });
      }
      meshes.set(gltfMesh, mesh);
    }
    return mesh;
  };

  const buildNode = (gltfNode: GltfNode) => {
    const node = new SceneGraphNode(gltfNode.getName() || 'node');
    node.setPosition(gltfNode.getTranslation());
    node.setRotation(gltfNode.getRotation());
    node.setScale(gltfNode.getScale());

    const gltfMesh = gltfNode.getMesh();
    if (gltfMesh) {
      node.mesh = convertMesh(gltfMesh);
    }

    for (const child of gltfNode.listChildren()) {
      node.add(buildNode(child));
    }
    return node;
  };

  const root = new SceneGraphNode('glbRoot');
  for (const gltfNode of scene.listChildren()) {
    root.add(buildNode(gltfNode));
  }

  return { root, bounds: getBounds(scene) };
};
