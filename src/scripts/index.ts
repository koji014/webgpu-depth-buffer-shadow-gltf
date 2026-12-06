import AnimationLoop from '@core/AnimationLoop';
import { loadGltf } from '@core/loaders/gltf/loadGltf';
import CanvasTarget, { type SampleCount } from '@core/renderer/CanvasTarget';
import { createSharedBindGroupLayouts } from '@core/renderer/createSharedBindGroupLayouts';
import Renderer from '@core/renderer/Renderer';
import { createTextures, destroyTextures } from '@core/renderer/resources/createTextures';
import { requestGpu } from '@core/requestGpu';
import { collectImages } from '@core/scene/collectImages';
import { createPlane } from '@core/scene/geometry/plane';
import Scene from '@core/scene/Scene';
import SceneGraphNode from '@core/scene/SceneGraphNode';
import MainPass from '@features/main/MainPass';
import ShadowMapPass from '@features/shadow/ShadowMapPass';
import { mat4, quat, vec3 } from 'wgpu-matrix';
import eagleUrl from '../models/golden_eagle_draco.glb?url';
import { showFallback } from './fallback';

const MODEL_TARGET_SIZE = 6;
const FLOOR_Y = -2;
const MSAA_SAMPLE_COUNT: SampleCount = 4;

const canvas = document.querySelector<HTMLCanvasElement>('#webgpu-canvas');
if (!canvas) {
  throw new Error('canvas 要素が見つかりません');
}

let device: GPUDevice;
try {
  device = await requestGpu();
} catch (error) {
  showFallback('unsupported');
  throw error;
}

const canvasTarget = new CanvasTarget(canvas, device, MSAA_SAMPLE_COUNT);
const layouts = createSharedBindGroupLayouts(device);

const scene = new Scene();

const cameraNode = new SceneGraphNode('camera');
cameraNode.camera = {
  type: 'perspective',
  fovy: (45 * Math.PI) / 180,
  near: 0.1,
  far: 100,
};
const cameraEye = [-5.0, 6.39, 12.62];
const cameraTarget = [0, 0, 0];
const cameraUp = [0, 1, 0];
const cameraAim = mat4.cameraAim(cameraEye, cameraTarget, cameraUp);
cameraNode.setPosition(cameraEye);
cameraNode.setRotation(quat.fromMat(cameraAim));
scene.add(cameraNode);

const lightNode = new SceneGraphNode('light');
lightNode.light = {
  type: 'spot',
  fovy: (60 * Math.PI) / 180,
};
const lightEye = vec3.mulScalar(vec3.normalize([-0.3, 0.5, 0.2]), 10);
const lightTarget = [0, 0, 0];
const lightUp = [0, 1, 0];
const lightAim = mat4.cameraAim(lightEye, lightTarget, lightUp);
lightNode.setPosition(lightEye);
lightNode.setRotation(quat.fromMat(lightAim));
scene.add(lightNode);

const floorNode = new SceneGraphNode('floor');
floorNode.mesh = {
  primitives: [{ geometry: createPlane(40, 40), material: { color: [1, 1, 1, 1] } }],
};
floorNode.setPosition([0, FLOOR_Y, 0]);
floorNode.setRotation(quat.fromAxisAngle([1, 0, 0], -Math.PI / 2));
scene.add(floorNode);

const { root, bounds } = await loadGltf(eagleUrl);

const { min, max } = bounds;
const center = vec3.midpoint(min, max);
const sizeVec = vec3.sub(max, min);
const maxDim = Math.max(...sizeVec) || 1.0;
const scale = MODEL_TARGET_SIZE / maxDim;
const liftY = FLOOR_Y + (sizeVec[1] * scale) / 2;

root.setPosition(vec3.negate(center)); // 原点へ移動

const modelNode = new SceneGraphNode('model');
modelNode.setPosition([0, liftY, 0]);
modelNode.setScale([scale, scale, scale]);
modelNode.add(root);
scene.add(modelNode);

const textures = await createTextures(device, collectImages(scene.root));

const shadowPass = new ShadowMapPass(device, layouts);

const mainPass = new MainPass(
  device,
  canvasTarget.colorFormat,
  canvasTarget.depthFormat,
  canvasTarget.sampleCount,
  layouts,
  {
    shadowMapView: shadowPass.shadowMapView,
    lightUniformBuffer: shadowPass.lightUniformBuffer,
  },
  textures,
);

const renderer = new Renderer(device, canvasTarget, layouts, [shadowPass, mainPass]);

canvasTarget.onResize = () => renderer.render(scene, cameraNode);

const animationLoop = new AnimationLoop(() => renderer.render(scene, cameraNode));

animationLoop.start();

const dispose = () => {
  animationLoop.stop();
  renderer.dispose();
  mainPass.dispose();
  shadowPass.dispose();
  destroyTextures(textures);
  canvasTarget.dispose();
  device.destroy();
};

device.lost.then((info) => {
  if (info.reason === 'destroyed') return;

  console.error('GPU デバイスがロストしました:', info.message);
  dispose();
  showFallback('lost');
});
