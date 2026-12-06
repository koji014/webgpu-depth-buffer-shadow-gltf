import type { Geometry } from '../Geometry';

export const createPlane = (width: number, height: number): Geometry => {
  const x = width / 2;
  const y = height / 2;

  // biome-ignore format: _
  const position = new Float32Array([
    -x, -y, 0,   x, -y, 0,   x,  y, 0,  -x,  y, 0,
  ]);

  // biome-ignore format: _
  const normal = new Float32Array([
    0, 0, 1,   0, 0, 1,   0, 0, 1,   0, 0, 1,
  ]);

  // biome-ignore format: _
  const texCoord = new Float32Array([
    0, 1,   1, 1,   1, 0,   0, 0,
  ]);

  const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);

  return {
    attributes: {
      POSITION: position,
      NORMAL: normal,
      TEXCOORD: texCoord,
    },
    indices,
  };
};
