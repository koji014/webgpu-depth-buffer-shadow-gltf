export interface SharedBindGroupLayouts {
  node: GPUBindGroupLayout;
}

export const createSharedBindGroupLayouts = (device: GPUDevice): SharedBindGroupLayouts => {
  const node = device.createBindGroupLayout({
    label: 'node',
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.VERTEX,
        buffer: {
          type: 'uniform',
        },
      },
    ],
  });

  return {
    node,
  };
};
