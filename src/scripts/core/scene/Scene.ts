import SceneGraphNode from './SceneGraphNode';

export default class Scene {
  readonly root = new SceneGraphNode('root');

  add(node: SceneGraphNode) {
    this.root.add(node);
  }

  remove(node: SceneGraphNode) {
    this.root.remove(node);
  }

  traverse(callback: (node: SceneGraphNode) => void) {
    this.root.traverse(callback);
  }

  updateWorldMatrices() {
    this.root.updateWorldMatrix(null, false);
  }
}
