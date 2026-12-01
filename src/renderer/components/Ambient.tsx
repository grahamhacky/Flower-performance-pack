import { useEffect, useRef } from 'react';

const RAMP = ' .·:-=+*#%@';
const PINK = ['#3a1840', '#6b2a6e', '#c24f8f', '#ff9ec4', '#ffe2ef'];
const SKY = ['#0f2a4a', '#1f5a8a', '#3fa0d0', '#8fd0ff', '#e5f5ff'];
const GLYPHS = ['✿', '❀', '·', '+', '*', '❋', '·', '+'];
const INK = ['255,158,196', '143,240,196', '143,208,255', '245,247,255'];

const BLOOM = `          .-~~~-.
       .-'  ✿✿   '-.
     .'   ✿    ✿    '.
    /   ✿   ✿✿   ✿    \\
   |  ✿   ✿  ✿   ✿   |
    \\   ✿   ✿✿   ✿   /
     '.   ✿    ✿    .'
       '-.  ✿✿  .-'
          '-...-'`;

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  glyph: string;
  color: string;
  alpha: number;
}

export function Ambient({ motion }: { motion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animate = motion && !reduceMotion;
    let width = 0;
    let height = 0;
    let cellW = 8;
    let cellH = 13;
    let cols = 0;
    let rows = 0;
    let motes: Mote[] = [];
    let raf = 0;
    let lastDraw = 0;
    const pointer = { x: 0.62, y: 0.28, tx: 0.62, ty: 0.28 };

    const build = () => {
      const bounds = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(bounds.width || window.innerWidth));
      height = Math.max(1, Math.round(bounds.height || window.innerHeight));
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);

      const fontSize = width < 1100 ? 12 : 15;
      context.font = `500 ${fontSize}px "JetBrains Mono", monospace`;
      cellW = Math.max(6.5, context.measureText('M').width);
      cellH = Math.round(fontSize * 1.22);
      cols = Math.ceil(width / cellW) + 1;
      rows = Math.ceil(height / cellH) + 1;

      const count = Math.min(42, Math.max(18, Math.round((width * height) / 54_000)));
      motes = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.45) * 0.16,
        vy: -(0.04 + Math.random() * 0.16),
        size: 8 + Math.random() * 10,
        glyph: GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
        color: INK[Math.floor(Math.random() * INK.length)],
        alpha: 0.14 + Math.random() * 0.2
      }));
    };

    const draw = (timestamp: number) => {
      const t = animate ? timestamp / 1000 : 4.2;
      context.clearRect(0, 0, width, height);
      context.textBaseline = 'top';
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;

      for (let y = 0; y < rows; y += 1) {
        const fy = y / rows;
        for (let x = 0; x < cols; x += 1) {
          const fx = x / cols;
          const v1 = Math.sin(fx * 5 + t * 0.3 + Math.sin(fy * 3 + t * 0.2) * 1.6) * 0.5 + 0.5;
          const b1 = Math.max(0, 1 - Math.abs(fy - (0.3 + v1 * 0.2)) * 10);
          const v2 = Math.sin(fx * 4 - t * 0.24 + 2 + Math.cos(fy * 2.7 - t * 0.14) * 1.4) * 0.5 + 0.5;
          const b2 = Math.max(0, 1 - Math.abs(fy - (0.56 + v2 * 0.17)) * 11);
          const near =
            Math.max(
              0,
              1 - Math.hypot(fx - pointer.x, ((fy - pointer.y) * height) / width) * 5.4
            ) * 0.3;
          const band = Math.max(b1, b2) + near;
          if (band < 0.3 || (((x + y) & 1) === 1 && band < 0.72)) continue;

          const k = Math.min(0.999, band);
          const level = Math.min(RAMP.length - 1, 1 + Math.floor(k * (RAMP.length - 1)));
          const palette = b1 >= b2 ? PINK : SKY;
          context.globalAlpha = 0.028 + k * 0.08;
          context.fillStyle = palette[Math.min(4, Math.floor(k * 5))];
          context.fillText(RAMP[level] || '@', x * cellW, y * cellH);
        }
      }

      for (const mote of motes) {
        context.globalAlpha = mote.alpha;
        context.fillStyle = `rgb(${mote.color})`;
        context.font = `500 ${mote.size}px "JetBrains Mono", monospace`;
        context.fillText(mote.glyph, mote.x, mote.y);
        if (!animate) continue;
        mote.x += mote.vx;
        mote.y += mote.vy;
        if (mote.y < -24) {
          mote.y = height + 18;
          mote.x = Math.random() * width;
        }
        if (mote.x < -24) mote.x = width + 18;
        if (mote.x > width + 24) mote.x = -18;
      }
      context.globalAlpha = 1;
    };

    const frame = (timestamp: number) => {
      if (!animate) return;
      if (timestamp - lastDraw < 50) {
        raf = requestAnimationFrame(frame);
        return;
      }
      lastDraw = timestamp;
      draw(timestamp);
      raf = requestAnimationFrame(frame);
    };

    const onResize = () => {
      build();
      if (!animate) draw(performance.now());
    };

    const onPointer = (event: PointerEvent) => {
      pointer.tx = event.clientX / Math.max(1, width);
      pointer.ty = event.clientY / Math.max(1, height);
    };

    build();
    draw(performance.now());
    if (animate) raf = requestAnimationFrame(frame);
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onPointer, { passive: true });
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(canvas);

    const onVisibility = () => {
      if (!animate) return;
      if (document.hidden) {
        cancelAnimationFrame(raf);
      } else {
        lastDraw = 0;
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [motion]);

  return (
    <div className={`ambient${motion ? '' : ' is-still'}`} aria-hidden="true">
      <div className="orb orb-rose" />
      <div className="orb orb-mint" />
      <div className="orb orb-sky" />
      <canvas ref={canvasRef} className="ambient-canvas" />
      <pre className="ambient-bloom">{BLOOM}</pre>
      <pre className="ambient-bloom ambient-bloom-low">{BLOOM}</pre>
      <div className="ambient-vignette" />
      <div className="grain" />
    </div>
  );
}
