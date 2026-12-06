struct Light {
    viewProjectionMatrix: mat4x4f,
}

struct NodeUniforms {
    modelMatrix: mat4x4f,
}

@group(0) @binding(0) var<uniform> light: Light;
@group(1) @binding(0) var<uniform> node: NodeUniforms;

@vertex fn vs(@location(0) position: vec3f) -> @builtin(position) vec4f {
    return light.viewProjectionMatrix * node.modelMatrix * vec4f(position, 1);
}
