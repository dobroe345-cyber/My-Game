import * as T from "three";
import wasm from "./physics.wasm?url";
import { ground, blocks, build, texture } from "./world";
import { land, water, sky, vertex } from "./shaders";
export type Controls = {
  x: number;
  z: number;
  sprint: boolean;
  jump: boolean;
  paused: boolean;
  sensitivity: number;
  quality: number;
  reset: boolean;
  wet: number;
};
export async function start(
  canvas: HTMLCanvasElement,
  input: Controls,
  stats: (n: number) => void,
  signal: AbortSignal,
  heading: (angle: number) => void,
) {
  const { instance } = await WebAssembly.instantiate(
    await (await fetch(wasm)).arrayBuffer(),
  );
  if (signal.aborted) return;
  const api = instance.exports as unknown as {
    state: () => number;
    memory: WebAssembly.Memory;
    move: (...args: number[]) => void;
    wave: (x: number, z: number) => number;
    disturb: (x: number, z: number, s: number) => void;
  };
  const state = new Float32Array(api.memory.buffer, api.state(), 6);
  state[1] = ground(0, 0);
  const ripple = new T.DataTexture(
    new Uint8Array(api.memory.buffer, api.wave(0, 0), 160 * 160),
    160,
    160,
    T.RedFormat,
  );
  ripple.wrapS = ripple.wrapT = T.RepeatWrapping;
  ripple.magFilter = ripple.minFilter = T.LinearFilter;
  ripple.needsUpdate = true;
  const renderer = new T.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
    }),
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(65, 1, 0.06, 730),
    reflected = camera.clone();
  const depth = (s: number) =>
    new T.WebGLRenderTarget(s, s, { depthTexture: new T.DepthTexture(s, s) });
  const shade = depth(2048),
    topo = depth(2048),
    mirror = new T.WebGLRenderTarget(800, 500),
    tex = texture();
  const uniforms = {
    time: { value: 0 },
    reflection: { value: 0 },
    ripples: { value: ripple },
    mirror: { value: mirror.texture },
    shade: { value: shade.depthTexture },
    topo: { value: topo.depthTexture },
    sunVP: { value: new T.Matrix4() },
    mirrorVP: { value: new T.Matrix4() },
    tex: { value: tex },
  };
  function shader(fragmentShader: string) {
    return new T.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader,
      uniforms,
      side: T.DoubleSide,
    });
  }
  const stone = shader(land);
  build(scene, stone);
  const shadowCam = new T.OrthographicCamera(-53, 53, 53, -53, 0.1, 200);
  shadowCam.position.set(-63.2, 75, 1.6);
  shadowCam.lookAt(0, 4, -30);
  shadowCam.updateMatrixWorld();
  uniforms.sunVP.value.multiplyMatrices(
    shadowCam.projectionMatrix,
    shadowCam.matrixWorldInverse,
  );
  const overhead = new T.OrthographicCamera(-72, 72, 72, -72, 0.1, 120);
  overhead.position.set(0, 80, -40);
  overhead.up.set(0, 0, -1);
  overhead.lookAt(0, 0, -40);
  const basic = new T.MeshBasicMaterial({ side: T.DoubleSide });
  scene.overrideMaterial = basic;
  renderer.setRenderTarget(shade);
  renderer.render(scene, shadowCam);
  renderer.setRenderTarget(topo);
  renderer.render(scene, overhead);
  scene.overrideMaterial = null;
  renderer.setRenderTarget(null);
  const dome = new T.Mesh(new T.SphereGeometry(540, 32, 18), shader(sky));
  dome.material.side = T.BackSide;
  scene.add(dome);
  // Cache opaque color and depth when the viewer is still. Animated water and spray stay live.
  const still = depth(1),
    dynamic = new T.Scene();
  const blit = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: {
        base: { value: still.texture },
        zBuffer: { value: still.depthTexture },
      },
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 v;uniform sampler2D base;uniform highp sampler2D zBuffer;void main(){gl_FragColor=texture2D(base,v);gl_FragDepth=texture2D(zBuffer,v).x;}`,
    }),
  );
  blit.frustumCulled = false;
  dynamic.add(blit);
  const sea = new T.Mesh(
    new T.PlaneGeometry(148, 148, 220, 220)
      .rotateX(-Math.PI / 2)
      .translate(0, 0, -40),
    shader(water),
  );
  sea.material.vertexShader = `uniform float time;uniform sampler2D ripples;
 varying vec3 p,n,id;void main(){p=position;vec2 a=p.xz;
 p.y+=.034*sin(dot(a,vec2(1.6,2.3))+time*1.7)+.019*sin(a.x*2.8-a.y*1.7+time*2.1)+.112*(texture2D(ripples,a/16.).r-.502);
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
  sea.material.transparent = true;
  sea.material.depthWrite = false;
  sea.material.side = T.FrontSide;
  dynamic.add(sea);
  const drops = new Float32Array(300).fill(-10),
    vel = new Float32Array(300),
    particles = new T.BufferGeometry();
  particles.setAttribute("position", new T.BufferAttribute(drops, 3));
  const spray = new T.Points(
    particles,
    new T.PointsMaterial({
      size: 0.025,
      color: 0xdbffff,
      transparent: true,
      opacity: 0.72,
    }),
  );
  spray.frustumCulled = false;
  spray.renderOrder = 2;
  dynamic.add(spray);
  let yaw = 0,
    pitch = -0.085,
    pointer = -1,
    lx = 0,
    ly = 0;
  const keys = new Set<string>();
  window.addEventListener(
    "keydown",
    (e) => {
      keys.add(e.code);
      if (e.code === "Space" && !e.repeat) input.jump = true;
    },
    { signal },
  );
  window.addEventListener("keyup", (e) => keys.delete(e.code), { signal });
  window.addEventListener("blur", () => keys.clear(), { signal });
  canvas.onpointerdown = (e) => {
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    lx = e.clientX;
    ly = e.clientY;
  };
  canvas.onpointermove = (e) => {
    if (e.pointerId !== pointer) return;
    const speed = 0.0038 * input.sensitivity;
    yaw -= (e.clientX - lx) * speed;
    pitch = T.MathUtils.clamp(pitch - (e.clientY - ly) * speed, -1.4, 1.32);
    lx = e.clientX;
    ly = e.clientY;
  };
  canvas.onlostpointercapture = () => (pointer = -1);
  let cache = "",
    ratio = 1,
    lastQuality = 0,
    frames = 0,
    lastFPS = performance.now(),
    prev = lastFPS,
    t = 0,
    acc = 0,
    step = 0,
    drop = 0,
    frame = 0,
    eye = state[1] + 1.65;
  function resize() {
    cache = "";
    lastQuality = input.quality;
    ratio = Math.min(
      devicePixelRatio,
      input.quality,
      Math.sqrt(2400000 / (innerWidth * innerHeight)),
    );
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 80 : 65;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    mirror.setSize(
      Math.ceil(innerWidth * ratio * 0.47),
      Math.ceil(innerHeight * ratio * 0.47),
    );
  }
  window.addEventListener("resize", resize, { signal });
  resize();
  function floor(x: number, z: number) {
    let y = ground(x, z);
    for (const [a, b, w, h, d, r] of blocks) {
      if (Math.abs(a - x) > w + d || Math.abs(b - z) > w + d) continue;
      let u = ((x - a) * Math.cos(r) + (z - b) * Math.sin(r)) / w,
        v = ((z - b) * Math.cos(r) - (x - a) * Math.sin(r)) / d;
      if (u ** 4 + v ** 4 < 1.05) y = Math.max(y, h);
    }
    return y;
  }
  const key = (a: string, b: string) => +(keys.has(a) || keys.has(b));
  const gl = renderer.getContext() as WebGL2RenderingContext;
  let fence: WebGLSync | null = null;
  function tick(now: number) {
    if (signal.aborted) return;
    frame = requestAnimationFrame(tick);
    if (fence) {
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(fence);
      fence = null;
    }
    let dt = Math.min(0.055, (now - prev) * 0.001);
    prev = now;
    if (input.paused) return;
    if (input.reset) {
      state.fill(0);
      eye = 1.65 + (state[1] = ground(0, 0));
      pitch = -0.085;
      yaw = 0;
      input.reset = false;
    }
    if (lastQuality !== input.quality) resize();
    t += dt;
    acc += dt;
    uniforms.time.value = t;
    heading(((-yaw * 180) / Math.PI) % 360);
    const u = input.x + key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft"),
      v = input.z + key("KeyS", "ArrowDown") - key("KeyW", "ArrowUp"),
      len = Math.max(1, Math.hypot(u, v)),
      dx = (u * Math.cos(yaw) + v * Math.sin(yaw)) / len,
      dz = (v * Math.cos(yaw) - u * Math.sin(yaw)) / len,
      run = +(keys.has("ShiftLeft") || keys.has("ShiftRight") || input.sprint);
    const [ox, oy, oz] = state;
    api.move(dt, dx, dz, floor(ox, oz), run, +input.jump);
    input.jump = false;
    if (floor(state[0], state[2]) > oy + 0.56) {
      if (floor(ox, state[2]) <= oy + 0.56) state[0] = ox;
      else if (floor(state[0], oz) <= oy + 0.56) state[2] = oz;
      else {
        state[0] = ox;
        state[2] = oz;
      }
    }
    let [x, y, z, , wet, impact] = state;
    const moving = Math.hypot(x - ox, z - oz) > 0.001;
    input.wet = y <= 0 && moving ? wet : 0;
    step -= dt;
    if (y <= 0.01 && ((moving && step <= 0) || impact > 1)) {
      step = 0.24 - 0.1 * run;
      const px = x + dx * 0.68,
        pz = z + dz * 0.68;
      api.disturb(px, pz, impact > 1 ? 0.66 : 0.22 + 0.11 * run);
      for (let i = 0; i < (impact > 1 ? 72 : 15 + run * 14); i++) {
        drop = (drop + 3) % 300;
        let a = Math.random() * 6.28,
          r = 0.8 + Math.random() * 1.9;
        drops.set([px + Math.sin(a) * 0.35, 0, pz + Math.cos(a) * 0.35], drop);
        vel.set(
          [
            Math.sin(a) * r,
            Math.random() * (impact > 1 ? 4 : 2.5),
            Math.cos(a) * r,
          ],
          drop,
        );
      }
    }
    while (acc > 1 / 45) {
      api.wave(x, z);
      acc -= 1 / 45;
      ripple.needsUpdate = true;
    }
    for (let i = 0; i < 300; i += 3)
      if (drops[i + 1] > -0.2) {
        vel[i + 1] -= 9 * dt;
        for (let j = i; j < i + 3; j++) drops[j] += vel[j] * dt;
      }
    particles.attributes.position.needsUpdate = true;
    eye += (y + 1.65 - eye) * (1 - Math.exp(-dt * 18));
    camera.position.set(
      x,
      eye +
        (moving ? 0.034 * Math.sin(t * (10 + run * 4)) : 0) +
        wet * 0.045 * Math.sin(t * 2.3),
      z,
    );
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    const view = [
      x,
      camera.position.y,
      z,
      pitch,
      yaw,
      Math.floor(t / 6),
    ].join();
    if (view !== cache) {
      cache = view;
      reflected.copy(camera);
      reflected.position.y *= -1;
      reflected.rotation.set(-pitch, yaw, 0, "YXZ");
      reflected.updateMatrixWorld();
      uniforms.mirrorVP.value.multiplyMatrices(
        reflected.projectionMatrix,
        reflected.matrixWorldInverse,
      );
      uniforms.reflection.value = 1;
      renderer.setRenderTarget(mirror);
      renderer.render(scene, reflected);
      uniforms.reflection.value = 0;
      still.setSize(canvas.width, canvas.height);
      renderer.setRenderTarget(still);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
    }
    renderer.render(dynamic, camera);
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    frames++;
    if (now - lastFPS > 1100) {
      let fps = Math.round((frames * 1000) / (now - lastFPS));
      stats(fps);
      if (t > 0.15 && fps < 29 && ratio > 0.62) {
        cache = "";
        ratio *= 0.85;
        renderer.setPixelRatio(ratio);
        mirror.setSize(
          Math.ceil(innerWidth * ratio * 0.45),
          Math.ceil(innerHeight * ratio * 0.45),
        );
      }
      frames = 0;
      lastFPS = now;
    }
  }
  tick(performance.now());
  signal.addEventListener("abort", () => {
    cancelAnimationFrame(frame);
    if (fence) gl.deleteSync(fence);
    scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    for (const o of [
      basic,
      shade,
      topo,
      mirror,
      tex,
      ripple,
      still,
      blit.geometry,
      blit.material,
      sea.geometry,
      sea.material,
      particles,
      spray.material,
      renderer,
    ])
      o.dispose();
  });
}
