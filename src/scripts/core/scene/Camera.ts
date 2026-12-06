export interface PerspectiveCamera {
  type: 'perspective';
  fovy: number;
  near: number;
  far: number;
}

export type Camera = PerspectiveCamera;
