
export function createInnerBloom(THREE, container, options = {}) {
  const {
    duration = 6.4,
    autoplay = true,
    reducedMotion = false,
    onComplete = () => {},
    palette = [
      '#791e3b',
      '#441024',
      '#a13750',
      '#59182e',
      '#8d2946'
    ]
  } = options;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true
  });

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio || 1, 2)
  );

  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  renderer.domElement.style.cssText =
    'display:block;width:100%;height:100%;pointer-events:none';

  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);

  const group = new THREE.Group();
  scene.add(group);

  // CINEMATIC LIGHTING

  scene.add(
    new THREE.HemisphereLight(0xfff0eb, 0x4b2031, 1.9)
  );

  function light(color, power, xyz) {
    const l = new THREE.DirectionalLight(color, power);
    l.position.set(...xyz);
    scene.add(l);
    return l;
  }

  light(0xffeadf, 3.8, [-4, 5, 4]);
  light(0xffc1cf, 1.3, [4, 1, -5]);
  light(0xe4c6c5, 0.8, [3, -2, 4]);
  light(0xffffff, 0.55, [0, 4, -3]);

  // SOFT FLOATING SHADOW

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;

  const ctx = shadowCanvas.getContext('2d');

  const gradient = ctx.createRadialGradient(
    64, 64, 3, 64, 64, 62
  );

  gradient.addColorStop(0, 'rgba(61,14,32,.26)');
  gradient.addColorStop(0.4, 'rgba(61,14,32,.13)');
  gradient.addColorStop(1, 'rgba(61,14,32,0)');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);

  const shadowMap = new THREE.CanvasTexture(shadowCanvas);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 2.4),
    new THREE.MeshBasicMaterial({
      map: shadowMap,
      transparent: true,
      opacity: 0.8,
      depthWrite: false
    })
  );

  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.85;
  scene.add(shadow);

  // SCULPTURAL GEOMETRY
  // Five individually designed, asymmetrical silk surfaces.
  // These are NOT petals or botanical geometry.

  const paths = [
    {
      p: [
        [-.65,-.65,.05], [-1.28,-.35,.33],
        [-1.52,.55,.44], [-.85,1.5,.25],
        [.38,1.5,-.35], [1.08,.72,-.44],
        [.68,.22,.02]
      ],
      w: 1.04, tw: 1.8, bias: .28, delay: 0
    },
    {
      p: [
        [-.14,-1.05,.05], [.74,-1.24,.42],
        [1.54,-.54,.48], [1.4,.4,.82],
        [.43,.94,.89], [-.34,.53,.73],
        [-.55,-.05,.12]
      ],
      w: 1.15, tw: -2.1, bias: 1.2, delay: .14
    },
    {
      p: [
        [.24,.12,-.32], [-.22,.93,-.9],
        [-.98,.65,-1.03], [-1.32,-.32,-.35],
        [-.68,-1.15,.42], [.25,-1.32,.76],
        [.81,-.77,.5]
      ],
      w: .94, tw: 2.4, bias: 2.2, delay: .3
    },
    {
      p: [
        [.38,-.55,-.15], [.72,-.95,-.76],
        [1.25,-.28,-1.03], [1.14,.88,-.73],
        [.24,1.69,-.27], [-.46,1.3,.28],
        [-.34,.66,.55]
      ],
      w: .83, tw: -2.6, bias: .34, delay: .43
    },
    {
      p: [
        [-.85,.11,-.03], [-.75,-.53,.81],
        [-.13,-.31,1.14], [.48,.18,1.19],
        [.24,.64,.78], [-.22,.35,.29],
        [-.07,-.12,-.03]
      ],
      w: .73, tw: 2.2, bias: 1.7, delay: .65
    }
  ];

  const U = 100;
  const V = 32;

  const clamp = (x, a = 0, b = 1) =>
    Math.max(a, Math.min(b, x));

  const ease = x => {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  };

  const mix = (a, b, t) => a + (b - a) * t;

  const axis = new THREE.Vector3(0, 0, 1);
  const tmp = new THREE.Vector3();

  const ribbons = paths.map((def, j) => {

    const curve = new THREE.CatmullRomCurve3(
      def.p.map(p => new THREE.Vector3(...p)),
      false,
      'centripetal'
    );

    const geo = new THREE.BufferGeometry();

    const pos = new Float32Array(
      (U + 1) * (V + 1) * 3
    );

    const colors = new Float32Array(pos.length);
    const indices = [];

    const base = new THREE.Color(
      palette[j % palette.length]
    );

    for (let i = 0; i <= U; i++) {
      for (let k = 0; k <= V; k++) {

        const u = i / U;
        const v = k / V;
        const idx = (i * (V + 1) + k) * 3;

        const shade =
          .78 +
          .23 * Math.sin(Math.PI * v) +
          .07 * Math.sin(u * 11 + v * 5 + j);

        colors[idx] = base.r * shade;
        colors[idx + 1] = base.g * shade;
        colors[idx + 2] = base.b * shade;

        if (i < U && k < V) {

          const a = i * (V + 1) + k;
          const b = a + V + 1;

          indices.push(
            a, b, a + 1,
            b, b + 1, a + 1
          );
        }
      }
    }

    geo.setIndex(indices);

    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(pos, 3)
        .setUsage(THREE.DynamicDrawUsage)
    );

    geo.setAttribute(
      'color',
      new THREE.BufferAttribute(colors, 3)
    );

    // BURGUNDY SATIN MATERIAL

    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: .39,
      metalness: .11,
      clearcoat: .23,
      clearcoatRoughness: .44,
      sheen: 1,
      sheenColor: new THREE.Color('#af5368'),
      sheenRoughness: .58,
      specularIntensity: .53
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;

    group.add(mesh);

    const frames = Array.from(
      { length: U + 1 },
      (_, i) => {

        const u = i / U;
        const c = curve.getPointAt(u);
        const t = curve.getTangentAt(u).normalize();

        let side = new THREE.Vector3()
          .crossVectors(t, axis)
          .normalize();

        if (side.lengthSq() < .001) {
          side = new THREE.Vector3()
            .crossVectors(t, new THREE.Vector3(0, 1, 0))
            .normalize();
        }

        const normal = new THREE.Vector3()
          .crossVectors(t, side)
          .normalize();

        return { c, t, side, normal };
      }
    );

    return { def, geo, mesh, frames, j };
  });

  // ORGANIC UNFOLDING ANIMATION
  // Deform actual mesh vertices rather than scaling the object.

  function deform(
    { def, geo, frames, j },
    progress,
    time
  ) {

    const p = ease(clamp(
      (progress - def.delay * .13) /
      (1 - def.delay * .13)
    ));

    const data = geo.attributes.position.array;

    for (let i = 0; i <= U; i++) {

      const u = i / U;
      const { c, side, normal } = frames[i];

      const unfurl = ease(clamp(p * 1.7 - u * .7));

      const radius = mix(.19, 1, unfurl);

      const curl =
        (1 - unfurl) *
        (1.55 + 1.9 * u) *
        (j % 2 ? -1 : 1);

      const cx =
        (c.x * Math.cos(curl) -
         c.z * Math.sin(curl)) * radius;

      const cz =
        (c.x * Math.sin(curl) +
         c.z * Math.cos(curl)) * radius;

      const cy = c.y * mix(.36, 1, unfurl);

      const theta =
        def.bias +
        def.tw * (u - .5) +
        (1 - unfurl) * 1.5 +
        .17 * Math.sin(u * 9 + j) +
        .035 * Math.sin(time * .75 + u * 5 + j);

      const cs = Math.cos(theta);
      const sn = Math.sin(theta);

      const sx = side.x * cs + normal.x * sn;
      const sy = side.y * cs + normal.y * sn;
      const sz = side.z * cs + normal.z * sn;

      const nx = normal.x * cs - side.x * sn;
      const ny = normal.y * cs - side.y * sn;
      const nz = normal.z * cs - side.z * sn;

      const width =
        def.w *
        (.14 + .86 * Math.pow(Math.sin(Math.PI * u), .6)) *
        mix(.18, 1, unfurl);

      for (let k = 0; k <= V; k++) {

        const v = 2 * k / V - 1;

        const edgeFold = width * (
          .19 * v * v +
          .09 * Math.sin(v * 4 + u * 8 + j) *
          Math.pow(Math.abs(v), 1.6)
        );

        const wave =
          .028 *
          Math.sin(time * .9 + u * 8 + v * 4 + j) *
          unfurl;

        const w =
          v * width * .5 *
          (1 + .07 * Math.sin(10 * u + j + v));

        const h = edgeFold + wave;

        tmp.set(
          cx + sx * w + nx * h,
          cy + sy * w + ny * h,
          cz + sz * w + nz * h
        );

        const idx = (i * (V + 1) + k) * 3;

        data[idx] = tmp.x;
        data[idx + 1] = tmp.y;
        data[idx + 2] = tmp.z;
      }
    }

    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  }

  // CINEMATIC CAMERA AND FLOATING MOVEMENT

  let raf = 0;
  let start = null;
  let done = false;
  let disposed = false;
  let playing = autoplay;

  const preferReduced =
    reducedMotion ||
    window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

  function paint(progress, time) {

    const t = preferReduced ? 0 : time;
    const p = preferReduced ? 1 : progress;

    ribbons.forEach(r => deform(r, p, t));

    group.rotation.set(
      -.13 + .045 * Math.sin(t * .25),
      -.38 + .58 * ease(p) + .065 * Math.sin(t * .23),
      -.11 + .035 * Math.sin(t * .3)
    );

    group.position.y =
      .12 + .055 * Math.sin(t * .8) * ease(p);

    shadow.material.opacity = .35 + .44 * ease(p);

    shadow.scale.setScalar(
      .52 + .3 * ease(p)
    );

    camera.position.set(
      0,
      .35,
      mix(9.7, 7.8, ease(p))
    );

    camera.lookAt(0, .1, 0);

    renderer.render(scene, camera);
  }

  let lastProgress = 0;

  function frame(now) {

    if (disposed) return;

    if (start === null) start = now;

    const t = (now - start) / 1000;

    lastProgress =
      preferReduced ? 1 : clamp(t / duration);

    paint(lastProgress, t);

    if (lastProgress >= 1 && !done) {
      done = true;
      onComplete();
    }

    if (!preferReduced && playing) {
      raf = requestAnimationFrame(frame);
    }
  }

  // RESPONSIVE SIZING

  function resize() {

    const w = container.clientWidth;
    const h = container.clientHeight;

    if (!w || !h) return;

    camera.aspect = w / h;

    camera.fov = Math.min(
      100,
      36 * Math.max(1, .95 / camera.aspect)
    );

    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);

    if (!playing || preferReduced) {
      paint(lastProgress, 0);
    }
  }

  const observer = new ResizeObserver(resize);
  observer.observe(container);

  resize();

  function replay() {
    cancelAnimationFrame(raf);
    start = null;
    done = false;
    playing = true;
    raf = requestAnimationFrame(frame);
  }

  function dispose() {

    disposed = true;
    playing = false;

    cancelAnimationFrame(raf);
    observer.disconnect();

    for (const { geo, mesh } of ribbons) {
      geo.dispose();
      mesh.material.dispose();
    }

    shadow.geometry.dispose();
    shadow.material.dispose();
    shadowMap.dispose();

    renderer.dispose();
    renderer.domElement.remove();
  }

  if (autoplay) {
    replay();
  } else {
    lastProgress = 1;
    paint(1, 0);
  }

  return {
    replay,
    dispose,
    scene,
    renderer,
    group
  };
}
