import {
  type Mat4,
  mat4,
  type Quat,
  type QuatArg,
  quat,
  type Vec3,
  type Vec3Arg,
  vec3,
} from 'wgpu-matrix';
import type { Camera } from './Camera';
import type { Light } from './Light';
import type { Mesh } from './Mesh';

const rotationMatrix = mat4.create();

export default class SceneGraphNode {
  private position: Vec3 = vec3.create(0, 0, 0);
  private rotation: Quat = quat.identity();
  private scale: Vec3 = vec3.create(1, 1, 1);
  readonly localMatrix: Mat4 = mat4.identity();
  readonly worldMatrix: Mat4 = mat4.identity();
  private localDirty: boolean = true;
  private worldDirty: boolean = true;
  private _parent: SceneGraphNode | null = null;
  private readonly _children: SceneGraphNode[] = [];
  name?: string;
  camera?: Camera;
  mesh?: Mesh;
  light?: Light;

  constructor(name?: string) {
    this.name = name;
  }

  get parent() {
    return this._parent;
  }

  get children(): readonly SceneGraphNode[] {
    return this._children;
  }

  setPosition(v: Vec3Arg) {
    vec3.copy(v, this.position);
    this.localDirty = true;
    this.worldDirty = true;
  }

  setRotation(q: QuatArg) {
    quat.copy(q, this.rotation);
    this.localDirty = true;
    this.worldDirty = true;
  }

  setScale(v: Vec3Arg) {
    vec3.copy(v, this.scale);
    this.localDirty = true;
    this.worldDirty = true;
  }

  add(child: SceneGraphNode) {
    if (child._parent === this) return;

    let node: SceneGraphNode | null = this;
    while (node !== null) {
      if (node === child) throw new Error('自分自身または祖先のノードは子として追加できません');
      node = node._parent;
    }

    child._parent?.remove(child);
    child._parent = this;
    this._children.push(child);
    child.worldDirty = true;
  }

  remove(child: SceneGraphNode) {
    if (child._parent !== this) return;
    const index = this._children.indexOf(child);
    if (index >= 0) this._children.splice(index, 1);
    child._parent = null;
    child.worldDirty = true;
  }

  traverse(callback: (node: SceneGraphNode) => void) {
    callback(this);
    for (const child of this._children) {
      child.traverse(callback);
    }
  }

  private updateLocalMatrix() {
    mat4.translation(this.position, this.localMatrix); // T
    mat4.multiply(this.localMatrix, mat4.fromQuat(this.rotation, rotationMatrix), this.localMatrix);
    mat4.scale(this.localMatrix, this.scale, this.localMatrix);
  }

  updateWorldMatrix(parentWorldMatrix: Mat4 | null, parentWorldChanged: boolean) {
    if (this.localDirty) {
      this.updateLocalMatrix();
      this.localDirty = false;
    }

    const changed = this.worldDirty || parentWorldChanged;
    if (changed) {
      if (parentWorldMatrix) {
        mat4.multiply(parentWorldMatrix, this.localMatrix, this.worldMatrix);
      } else {
        mat4.copy(this.localMatrix, this.worldMatrix);
      }
      this.worldDirty = false;
    }

    for (const child of this._children) {
      child.updateWorldMatrix(this.worldMatrix, changed);
    }
  }
}
