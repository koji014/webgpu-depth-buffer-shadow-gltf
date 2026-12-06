import type { Geometry } from '../Geometry';

const FACE_COUNT = 6;

export const createBox = (width: number, height: number, depth: number): Geometry => {
  const x = width / 2;
  const y = height / 2;
  const z = depth / 2;

  // biome-ignore format: _
  const position = new Float32Array([
    // +Z: 手前
    -x, -y,  z,   x, -y,  z,   x,  y,  z,  -x,  y,  z,
    // -Z: 奥
     x, -y, -z,  -x, -y, -z,  -x,  y, -z,   x,  y, -z,
    // +X: 右
     x, -y,  z,   x, -y, -z,   x,  y, -z,   x,  y,  z,
    // -X: 左
    -x, -y, -z,  -x, -y,  z,  -x,  y,  z,  -x,  y, -z,
    // +Y: 上
    -x,  y,  z,   x,  y,  z,   x,  y, -z,  -x,  y, -z,
    // -Y: 下
    -x, -y, -z,   x, -y, -z,   x, -y,  z,  -x, -y,  z,
  ]);

  // biome-ignore format: _
  const normal = new Float32Array([
    // +Z: 手前
     0,  0,  1,   0,  0,  1,   0,  0,  1,   0,  0,  1,
    // -Z: 奥
     0,  0, -1,   0,  0, -1,   0,  0, -1,   0,  0, -1,
    // +X: 右
     1,  0,  0,   1,  0,  0,   1,  0,  0,   1,  0,  0,
    // -X: 左
    -1,  0,  0,  -1,  0,  0,  -1,  0,  0,  -1,  0,  0,
    // +Y: 上
     0,  1,  0,   0,  1,  0,   0,  1,  0,   0,  1,  0,
    // -Y: 下
     0, -1,  0,   0, -1,  0,   0, -1,  0,   0, -1,  0,
  ]);

  const texCoord = new Float32Array(FACE_COUNT * 8);
  for (let face = 0; face < FACE_COUNT; face++) {
    texCoord.set([0, 1, 1, 1, 1, 0, 0, 0], face * 8);
  }

  const indices = new Uint16Array(FACE_COUNT * 6);
  for (let face = 0; face < FACE_COUNT; face++) {
    const base = face * 4;
    indices.set([base, base + 1, base + 2, base, base + 2, base + 3], face * 6);
  }

  return {
    attributes: {
      POSITION: position,
      NORMAL: normal,
      TEXCOORD: texCoord,
    },
    indices,
  };
};
