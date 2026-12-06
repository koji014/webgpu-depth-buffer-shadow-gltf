struct Camera {
    viewProjectionMatrix: mat4x4f,
}

struct NodeUniforms {
    modelMatrix: mat4x4f,
    normalMatrix: mat3x3f,
}

struct Material {
    color: vec4f,
}

struct Light {
    position: vec3f
}

struct ShadowLight {
    viewProjectionMatrix: mat4x4f,
}

@group(0) @binding(0) var<uniform> camera: Camera;
@group(0) @binding(1) var<uniform> light: Light;
@group(0) @binding(2) var<uniform> shadowLight: ShadowLight;
@group(0) @binding(3) var shadowTexture: texture_depth_2d;
@group(0) @binding(4) var shadowSampler: sampler_comparison;
@group(1) @binding(0) var<uniform> node: NodeUniforms;
@group(2) @binding(0) var<uniform> material: Material;
@group(2) @binding(1) var colorTexture: texture_2d<f32>;
@group(2) @binding(2) var colorSampler: sampler;

struct VertexInput {
    @location(0) position: vec3f,
    @location(1) normal: vec3f,
    @location(2) texCoord: vec2f,
}

struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) normal: vec3f,
    @location(1) worldPos: vec3f,
    @location(2) lightClip: vec4f,
    @location(3) texCoord: vec2f,
}

@vertex fn vs(input: VertexInput) -> VertexOutput {
    var output: VertexOutput;
    let worldPos = node.modelMatrix * vec4f(input.position, 1);
    output.position = camera.viewProjectionMatrix * worldPos;
    output.normal = node.normalMatrix * input.normal;
    output.worldPos = worldPos.xyz;
    output.lightClip = shadowLight.viewProjectionMatrix * worldPos;
    output.texCoord = input.texCoord;
    return output;
}

const SHADOW_BIAS = 0.0001;
const NO_SHADOW = 0.0;
const FULL_LIGHT = 1.0;

fn inShadow(lightClip: vec4f) -> f32 {
    let ndc = lightClip.xyz / lightClip.w;
    let shadowMapCoord = vec2f(ndc.x * 0.5 + 0.5, -ndc.y * 0.5 + 0.5);

    let shadowed = textureSampleCompare(shadowTexture, shadowSampler, shadowMapCoord, ndc.z - SHADOW_BIAS);

    let inLightFrustum = lightClip.w > 0
        && -1 <= ndc.x && ndc.x <= 1
        && -1 <= ndc.y && ndc.y <= 1
        && 0 <= ndc.z && ndc.z <= 1;
    return select(NO_SHADOW, shadowed, inLightFrustum);
}

@fragment fn fs(input: VertexOutput) -> @location(0) vec4f {
    let n = normalize(input.normal);
    let ambient = 0.58;

    let toLight = light.position - input.worldPos;
    let d = length(toLight);
    let l = normalize(toLight);
    let lambert = max(dot(l, n), 0);
    let attenuation = 1 / (1 + 0.01 * d * d);
    let diffuse = lambert * attenuation * (FULL_LIGHT - inShadow(input.lightClip));

    let base = material.color * textureSample(colorTexture, colorSampler, input.texCoord);
    let output = vec4f(base.rgb * (ambient + diffuse), base.a);

    return output;
}
