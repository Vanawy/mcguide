import * as THREE from "three";

/** Context is resolved to the nearest textured surface in its own depth pass,
 * then faded once. Ordinary transparent materials would accumulate the colors
 * of every excluded layer, making a deep build opaque even at low opacity. */
export function createSliceCompositor(renderer: THREE.WebGLRenderer) {
  const displayMaterials = new WeakSet<THREE.Material>();
  const depthMaterials = new Map<THREE.Material, THREE.Material>();

  function retainedDepth(scene: THREE.Scene, camera: THREE.Camera) {
    const used = new Set<THREE.Material>();
    const swaps: {
      mesh: THREE.Mesh;
      material: THREE.Material | THREE.Material[];
    }[] = [];
    const lines: THREE.Line[] = [];
    const background = scene.background;
    const autoClear = renderer.autoClear;
    const depth = (source: THREE.Material) => {
      used.add(source);
      let copy = depthMaterials.get(source);
      if (!copy) {
        copy = nearestSurfaceMaterial(source);
        copy.colorWrite = false;
        depthMaterials.set(source, copy);
      }
      return copy;
    };
    // Water/glass normally blend without writing depth. Refresh depth alone
    // using their nearest visible surfaces, retaining the already-rendered RGB.
    // Keep shader/atlas alpha tests so cutout holes remain holes.
    try {
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          swaps.push({ mesh: object, material: object.material });
          object.material = Array.isArray(object.material)
            ? object.material.map(depth)
            : depth(object.material);
        } else if (object instanceof THREE.Line && object.visible) {
          lines.push(object);
          object.visible = false;
        }
      });
      scene.background = null;
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(scene, camera);
    } finally {
      for (const { mesh, material } of swaps) mesh.material = material;
      for (const line of lines) line.visible = true;
      scene.background = background;
      renderer.autoClear = autoClear;
      // Replaced scenes must not keep old GPU materials alive during dragging.
      for (const [source, copy] of depthMaterials)
        if (!used.has(source)) {
          copy.dispose();
          depthMaterials.delete(source);
        }
    }
  }
  function displayColors(scene: THREE.Scene) {
    scene.traverse((object) => {
      if (!(
        object instanceof THREE.Mesh ||
        object instanceof THREE.Line ||
        object instanceof THREE.Sprite
      ))
        return;
      const materials: THREE.Material[] = Array.isArray(object.material)
        ? object.material
        : [object.material];
      for (const material of materials) {
        if (displayMaterials.has(material)) continue;
        displayMaterials.add(material);
        // block-model-renderer 3.3's item/portal shaders output display RGB
        // directly, without Three's colorspace chunk. Match that contract for
        // ordinary Three materials (grid/checkers) in the offscreen pass too.
        const compile = material.onBeforeCompile;
        const key = material.customProgramCacheKey.bind(material);
        material.onBeforeCompile = (shader, renderer) => {
          compile.call(material, shader, renderer);
          shader.fragmentShader = shader.fragmentShader.replaceAll(
            "#include <colorspace_fragment>",
            "gl_FragColor = sRGBTransferOETF( gl_FragColor );",
          );
        };
        material.customProgramCacheKey = () => `${key()}:mcguide-display-rgb`;
        material.needsUpdate = true;
      }
    });
  }
  function target() {
    return new THREE.WebGLRenderTarget(1, 1, {
      samples: renderer.getContext().getContextAttributes()?.antialias
        ? Math.min(4, renderer.capabilities.maxSamples)
        : 0,
      depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
  }
  const kept = target(),
    outside = target();
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      keptColor: { value: kept.texture },
      keptDepth: { value: kept.depthTexture },
      outsideColor: { value: outside.texture },
      outsideDepth: { value: outside.depthTexture },
      opacity: { value: 0 },
    },
    vertexShader: `varying vec2 uvScreen;
      void main() { uvScreen = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D keptColor, keptDepth, outsideColor, outsideDepth;
      uniform float opacity; varying vec2 uvScreen;
      void main() {
        vec4 base = texture2D(keptColor, uvScreen);
        float front = texture2D(outsideDepth, uvScreen).r;
        float back = texture2D(keptDepth, uvScreen).r;
        float fade = front < 1.0 && front < back ? opacity : 0.0;
        gl_FragColor = vec4(mix(base.rgb, texture2D(outsideColor, uvScreen).rgb, fade), 1.0);
        // Both targets contain display RGB, including the renderer's native
        // atlas shaders. Another output conversion would brighten kept blocks.
      }`,
  });
  const geometry = new THREE.PlaneGeometry(2, 2);
  const screen = new THREE.Scene();
  screen.add(new THREE.Mesh(geometry, material));
  const screenCamera = new THREE.Camera();
  const size = new THREE.Vector2();
  return {
    render(
      scene: THREE.Scene,
      context: THREE.Scene,
      overlays: THREE.Scene,
      camera: THREE.Camera,
      opacity: number,
    ) {
      if (opacity > 0 && context.children.length) {
        displayColors(scene);
        displayColors(context);
        renderer.getDrawingBufferSize(size);
        if (kept.width !== size.x || kept.height !== size.y) {
          kept.setSize(size.x, size.y);
          outside.setSize(size.x, size.y);
        }
        renderer.setRenderTarget(kept);
        const background = scene.background;
        if (background instanceof THREE.Color)
          scene.background = background.clone().convertLinearToSRGB();
        try {
          renderer.render(scene, camera);
        } finally {
          scene.background = background;
        }
        retainedDepth(scene, camera);
        renderer.setRenderTarget(outside);
        renderer.setClearColor(0, 0);
        renderer.clear();
        renderer.render(context, camera);
        renderer.setRenderTarget(null);
        material.uniforms.opacity.value = opacity;
        renderer.render(screen, screenCamera);
      } else {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
      }
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(overlays, camera);
      renderer.autoClear = autoClear;
    },
    dispose() {
      for (const copy of depthMaterials.values()) copy.dispose();
      depthMaterials.clear();
      kept.dispose();
      outside.dispose();
      material.dispose();
      geometry.dispose();
    },
  };
}

function nearestSurfaceMaterial(source: THREE.Material) {
  const material = source.clone();
  material.onBeforeCompile = source.onBeforeCompile;
  material.customProgramCacheKey = source.customProgramCacheKey;
  if (
    material instanceof THREE.ShaderMaterial &&
    source instanceof THREE.ShaderMaterial
  )
    material.uniforms = source.uniforms;
  material.transparent = false;
  material.blending = THREE.NoBlending;
  material.depthWrite = true;
  material.depthTest = true;
  material.opacity = 1;
  material.alphaTest = Math.max(source.alphaTest, 0.01);
  material.needsUpdate = true;
  return material;
}

/** Retain atlas maps and special shaders. Disabling blending plus depth writes
 * resolves a single context surface even for glass/water; alpha-test still
 * preserves holes in cutout textures. The caller must release these clones. */
export function nearestContextSurface(group: THREE.Group) {
  const clones = new Map<THREE.Material, THREE.Material>();
  group.traverse((object) => {
    if (!(
      object instanceof THREE.Mesh ||
      object instanceof THREE.Line ||
      object instanceof THREE.Sprite
    ))
      return;
    const clone = (source: THREE.Material) => {
      let material = clones.get(source);
      if (!material) {
        material = nearestSurfaceMaterial(source);
        clones.set(source, material);
      }
      return material;
    };
    object.material = Array.isArray(object.material)
      ? object.material.map(clone)
      : clone(object.material);
  });
  return () => {
    for (const material of clones.values()) material.dispose();
  };
}
