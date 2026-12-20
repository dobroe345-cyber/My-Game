import { useEffect, useRef, useState } from "react";
import {
  ArrowUpFromLine,
  Volume2,
  VolumeX,
  Settings2,
  Maximize,
  Minimize,
  X,
  RotateCcw,
  Mouse,
  Footprints,
} from "lucide-react";
import { start, type Controls } from "./engine";
function Runner() {
  return (
    <svg
      viewBox="0 0 32 32"
      width="31"
      height="31"
      stroke="currentColor"
      fill="none"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="21" cy="5" r="3" fill="currentColor" stroke="none" />
      <path d="M7 14l5-5 6 2 4 6 6-1M18 11l-5 8 7 3 1 7M13 19l-4 6H3" />
    </svg>
  );
}
export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null),
    controls = useRef<Controls>({
      x: 0,
      z: 0,
      jump: false,
      sprint: false,
      paused: false,
      sensitivity: 1,
      quality: 1.5,
      reset: false,
      wet: 0,
    }).current;
  const [fps, setFps] = useState(0),
    [settings, open] = useState(false),
    [run, sprint] = useState(false),
    [sound, mute] = useState(false),
    [full, expand] = useState(false),
    [stick, set] = useState([0, 0]),
    [quality, select] = useState(1.5),
    [error, fail] = useState(false),
    [ready, show] = useState(false);
  const audio = useRef<AudioContext | null>(null),
    compass = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    start(canvas.current!, controls, setFps, controller.signal, (angle) => {
      if (compass.current)
        compass.current.style.transform = `translateX(${-angle * 2.25}px)`;
    })
      .then(() => show(true))
      .catch((e) => {
        console.error(e);
        fail(true);
      });
    function change() {
      expand(!!document.fullscreenElement);
    }
    document.addEventListener("fullscreenchange", change);
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") open(false);
    };
    window.addEventListener("keydown", k);
    return () => {
      controller.abort();
      document.removeEventListener("fullscreenchange", change);
      window.removeEventListener("keydown", k);
      audio.current?.close();
    };
  }, [controls]);
  useEffect(() => {
    controls.paused = settings;
  }, [controls, settings]);
  function toggle() {
    if (!audio.current) {
      let ctx = (audio.current = new AudioContext()),
        src = ctx.createBufferSource(),
        buf = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate),
        data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++)
        data[i] = (Math.random() - 0.5) * 0.32;
      src.buffer = buf;
      src.loop = true;
      let filter = ctx.createBiquadFilter(),
        osc = ctx.createOscillator(),
        amp = ctx.createGain();
      filter.frequency.value = 690;
      osc.frequency.value = 0.146;
      amp.gain.value = 385;
      osc.connect(amp).connect(filter.frequency);
      osc.start();
      src.connect(filter).connect(ctx.destination);
      src.start();
    }
    if (sound) audio.current.suspend();
    else audio.current.resume();
    mute(!sound);
  }
  function drag(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect(),
      x = (e.clientX - r.left - r.width / 2) / (r.width * 0.32),
      z = (e.clientY - r.top - r.height / 2) / (r.height * 0.32),
      l = Math.max(1, Math.hypot(x, z));
    set([(controls.x = x / l), (controls.z = z / l)]);
  }
  return (
    <main>
      <canvas ref={canvas} />
      <div className="vignette" />
      <header>
        <div className="brand">
          <svg viewBox="0 0 54 38" fill="white">
            <path d="M0 35 20 3l7 11-4 6-3-5-12 20zm14 0L34 2l20 33H42l-8-14-4 6-2-3-7 11z" />
          </svg>
          ДИКИЙ БЕРЕГ
        </div>
        <div className="tools">
          {fps > 0 && (
            <span className="fps">
              <i />
              {fps} FPS
            </span>
          )}
          <button title="Звук" onClick={toggle}>
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button title="Настройки" onClick={() => open(true)}>
            <Settings2 />
          </button>
          <button
            title="На весь экран"
            onClick={async () => {
              if (document.fullscreenElement) await document.exitFullscreen();
              else if (document.documentElement.requestFullscreen)
                await document.documentElement
                  .requestFullscreen()
                  .catch(() => expand(!full));
              else expand(!full);
            }}
          >
            {full ? <Minimize /> : <Maximize />}
          </button>
        </div>
      </header>
      <div className="compass">
        <div ref={compass}>
          {Array.from({ length: 145 }, (_, i) => {
            let a = i - 72;
            return (
              <b key={i} style={{ left: a * 16.875 }}>
                {a % 6 === 0 ? (
                  ["С", "СВ", "В", "ЮВ", "Ю", "ЮЗ", "З", "СЗ"][(a / 6 + 16) % 8]
                ) : (
                  <em />
                )}
              </b>
            );
          })}
        </div>
      </div>
      <span className="target" />
      <div
        className="joystick"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={drag}
        onLostPointerCapture={() => set([(controls.x = 0), (controls.z = 0)])}
      >
        <div
          style={{
            transform: `translate(${stick[0] * 76}%,${stick[1] * 76}%)`,
          }}
        />
      </div>
      <div className="actions">
        <button
          title="Бег"
          className={run ? "on" : ""}
          onClick={() => sprint((controls.sprint = !run))}
        >
          {run ? <Footprints /> : <Runner />}
        </button>
        <button
          title="Прыжок"
          onPointerDown={() => (controls.jump = true)}
          onClick={(e) => {
            if (!e.detail) controls.jump = true;
          }}
        >
          <ArrowUpFromLine />
        </button>
      </div>
      {!full && (
        <div className="hint">
          {"WASD".split("").map((x) => (
            <kbd key={x}>{x}</kbd>
          ))}
          <span>Движение</span>
          <hr />
          <Mouse size={18} /> <span>Обзор</span>
          <hr />
          <kbd>Shift</kbd>
          <span>Бег</span>
          <hr />
          <kbd>Space</kbd>
          <span>Прыжок</span>
        </div>
      )}
      {!ready && (
        <div className="overlay">
          {error
            ? "Не удалось запустить 3D. Проверьте поддержку WebGL 2."
            : "Создание побережья…"}
        </div>
      )}
      {settings && (
        <div className="overlay" onClick={() => open(false)}>
          <section onClick={(e) => e.stopPropagation()}>
            <h2>
              Настройки
              <button onClick={() => open(false)} title="Закрыть">
                <X />
              </button>
            </h2>
            Качество графики
            <div className="row">
              {[0.8, 1.2, 1.5].map((q, i) => (
                <button
                  key={q}
                  className={quality === q ? "on" : ""}
                  onClick={() => select((controls.quality = q))}
                >
                  {["Низкое", "Среднее", "Высокое"][i]}
                </button>
              ))}
            </div>
            Чувствительность обзора
            <input
              aria-label="Чувствительность"
              type="range"
              min="0.3"
              max="2"
              step="0.1"
              defaultValue={controls.sensitivity}
              onChange={(e) => (controls.sensitivity = +e.target.value)}
            />
            <p>
              Ведите пальцем или мышью для обзора. Управляйте движением
              джойстиком или WASD. На глубине вы плывёте автоматически.
            </p>
            <button
              className="reset"
              onClick={() => {
                controls.reset = true;
                open(false);
              }}
            >
              <RotateCcw /> Вернуться на берег
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
