export interface Geometry {
  attributes: {
    POSITION: Float32Array;
    NORMAL: Float32Array;
    TEXCOORD: Float32Array;
  };
  indices: Uint16Array | Uint32Array;
}
