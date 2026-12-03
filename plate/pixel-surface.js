// MAX browser renderer. Original implementation of footprint-based texel filtering.
// Related public explanation: t3ssel8r, "Crafting a Better Shader for Pixel Art
// Upscaling" (https://www.youtube.com/watch?v=d6tp43wZqps).
const vertexShader = `
#include <clipping_planes_pars_vertex>
varying vec2 surfaceUV;
uniform vec2 sourceSize;
void main() {
  surfaceUV = uv;
  vec3 vertex = position;
#ifdef CUTOUT_GUARD
  // A tightly cropped sprite on a centered XY quad needs raster coverage
  // beyond its outermost texel, too. Expand the quad while preserving the
  // original artwork's positions and dimensions exactly.
  surfaceUV += (uv * 2.0 - 1.0) / sourceSize;
  vertex.xy *= 1.0 + 2.0 / sourceSize;
#endif
  vec4 mvPosition=modelViewMatrix * vec4(vertex, 1.0);
  gl_Position=projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
}`;

const fragmentShader = `
#include <clipping_planes_pars_fragment>
uniform sampler2D surfaceMap;
uniform vec2 sourceSize;
uniform vec2 atlasOrigin;
uniform vec2 inverseAtlasSize;
uniform float alphaCutoff;
varying vec2 surfaceUV;

void main() {
  #include <clipping_planes_fragment>
  vec2 texels = surfaceUV * sourceSize;
  vec2 uv = (atlasOrigin + texels) * inverseAtlasSize;
#if __VERSION__ >= 300 || defined(GL_OES_standard_derivatives)
  vec2 dx = dFdx(texels);
  vec2 dy = dFdy(texels);
  vec2 span = max(abs(dx) + abs(dy), vec2(0.0001));
  vec2 footprint = min(span, vec2(1.0));

  // Inside a magnified source texel its color is constant. Only a display
  // pixel straddling a texel boundary mixes the two neighboring colors.
  vec2 phase = fract(texels) - 0.5;
  vec2 edge = sign(phase) * max(abs(phase) - 0.5 * (1.0 - footprint), 0.0);
  vec2 covered = floor(texels) + 0.5 + edge / footprint;
#ifdef CUTOUT_GUARD
  covered = clamp(covered, vec2(0.5), sourceSize - 0.5);
#endif
  vec2 coveredUV = (atlasOrigin + covered) * inverseAtlasSize;
#if __VERSION__ >= 300 || defined(GL_EXT_shader_texture_lod)
  // Derivatives of the snapped coordinate vanish on plateaus. Select the mip
  // footprint with the original perspective-correct gradients at every angle.
  vec4 sampleColor = texture2DGradEXT(surfaceMap, coveredUV,
                                      dx * inverseAtlasSize, dy * inverseAtlasSize);
#else
  // WebGL 1 with derivatives but no explicit texture gradients. Both reads
  // stay outside divergent branches so implicit mip selection remains valid.
  vec4 magnified = texture2D(surfaceMap, coveredUV);
  vec4 minified = texture2D(surfaceMap, uv);
  float scale = max(length(dx), length(dy));
  vec4 sampleColor = mix(magnified, minified, smoothstep(0.75, 1.0, scale));
#endif
  #ifdef CUTOUT_GUARD
  vec2 boundary = clamp(texels / span + 0.5, 0.0, 1.0) *
                  clamp((sourceSize - texels) / span + 0.5, 0.0, 1.0);
  sampleColor *= boundary.x * boundary.y;
  #endif
#else
  vec4 sampleColor = texture2D(surfaceMap, uv);
  #ifdef CUTOUT_GUARD
  if (any(lessThan(texels, vec2(0.0))) || any(greaterThan(texels, sourceSize))) discard;
  #endif
#endif
  if (sampleColor.a <= alphaCutoff) discard;
  // The backing image and its mip levels store premultiplied color. The
  // material uses ONE, ONE_MINUS_SRC_ALPHA so edges are multiplied only once.
  gl_FragColor = sampleColor;
}`;

function powerOfTwo(value) {
  return 2 ** Math.ceil(Math.log2(value));
}

function paddedImage(image, width, height, atlasWidth, atlasHeight) {
  if (width === atlasWidth && height === atlasHeight) return image;
  const canvas = document.createElement('canvas');
  canvas.width = atlasWidth;
  canvas.height = atlasHeight;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0, width, height);
  // WebGL 1 requires power-of-two textures for mipmaps. Extend just the
  // outside texels, keeping every original texel at its original size.
  if (atlasWidth > width) {
    ctx.drawImage(image, width - 1, 0, 1, height, width, 0, atlasWidth - width, height);
  }
  if (atlasHeight > height) {
    ctx.drawImage(canvas, 0, height - 1, atlasWidth, 1, 0, height, atlasWidth, atlasHeight - height);
  }
  return canvas;
}

export function createPixelSurfaceMaterial(THREE, source, options = {}) {
  const target = options.renderTarget === true;
  const texture = target ? source : new THREE.Texture();
  const sourceSize = new THREE.Vector2(1, 1);
  const atlasOrigin = new THREE.Vector2();
  const inverseAtlasSize = new THREE.Vector2(1, 1);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  // Keep magnified texel centers exact. Some WebGL 1 implementations widen
  // the footprint even under magnification when anisotropic filtering is set.
  texture.anisotropy = 1;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  if (target) {
    const {width, height} = options;
    if (!(Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0))
      throw new RangeError('Render-target pixel surfaces require their source width and height.');
    sourceSize.set(width, height);
    inverseAtlasSize.set(1 / width, 1 / height);
    if (width !== powerOfTwo(width) || height !== powerOfTwo(height)) {
      texture.minFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
    }
  } else {
    texture.flipY = source.flipY;
    texture.premultiplyAlpha = true;
  }

  let lastImage;
  function synchronizeImage() {
    const image = source.image;
    if (target || !image || image === lastImage) return;
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) return;
    const atlasWidth = powerOfTwo(width);
    const atlasHeight = powerOfTwo(height);
    texture.image = paddedImage(image, width, height, atlasWidth, atlasHeight);
    sourceSize.set(width, height);
    inverseAtlasSize.set(1 / atlasWidth, 1 / atlasHeight);
    atlasOrigin.set(0, texture.flipY ? atlasHeight - height : 0);
    texture.needsUpdate = true;
    lastImage = image;
  }

  // TextureLoader can finish after the cabinet is on screen. Upload lazily
  // through the sampler uniform on the frame the original image becomes ready.
  const material = new THREE.ShaderMaterial({
    clipping:true,
    name: 'MAX pixel surface',
    defines: options.guardPixels ? {CUTOUT_GUARD:1} : {},
    uniforms: {
      surfaceMap: {get value() { synchronizeImage(); return texture; }},
      sourceSize: {get value() { synchronizeImage(); return sourceSize; }},
      atlasOrigin: {value: atlasOrigin},
      inverseAtlasSize: {value: inverseAtlasSize},
      alphaCutoff: {value: options.alphaCutoff ?? 0}
    },
    extensions: {derivatives: true, shaderTextureLOD: true},
    vertexShader,
    fragmentShader,
    transparent: true,
    premultipliedAlpha: true,
    depthTest: true,
    depthWrite: options.depthWrite ?? false,
    side: options.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    toneMapped: false
  });
  if (!target) material.addEventListener('dispose', () => texture.dispose());
  return material;
}
