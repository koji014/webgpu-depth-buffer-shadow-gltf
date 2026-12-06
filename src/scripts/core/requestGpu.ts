export const requestGpu = async () => {
  if (!('gpu' in navigator)) {
    throw new Error('このブラウザは WebGPU に対応していません');
  }

  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) {
    throw new Error('GPU アダプタを取得できませんでした');
  }

  return adapter.requestDevice();
};
