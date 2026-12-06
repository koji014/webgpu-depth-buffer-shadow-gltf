import type { Geometry } from './Geometry';
import type { Material } from './Material';

export interface Primitive {
  geometry: Geometry;
  material: Material;
}

export interface Mesh {
  primitives: Primitive[];
}
