import { useEffect, useRef } from 'react';

const GLYPHS = ['✿', '❀', '·', '+', '*', '❋', '·', '+'];
const COLORS = ['255,158,196', '143,240,196', '143,208,255', '245,247,255'];

interface Particle {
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
    let particles: Particle[] = [];
    let lastDraw = 0;
    let raf = 0;

    const build = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);

      const count = Math.min(44, Math.max(20, Math.round((width * height) / 46_000)));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.35) * 0.12,
        vy: -(0.05 + Math.random() * 0.18),
        size: 9 + Math.random() * 11,
        glyph: GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        alpha: 0.08 + Math.random() * 0.1
      }));
    };

    const draw = (timestamp: number) => {
      if (animate && timestamp - lastDraw < 33) {
        raf = requestAnimationFrame(draw);
        return;
      }
      lastDraw = timestamp;
      context.clearRect(0, 0, width, height);
      for (const particle of particles) {
        context.font = `${particle.size}px "JetBrains Mono", monospace`;
        context.fillStyle = `rgba(${particle.color}, ${particle.alpha})`;
        context.fillText(particle.glyph, particle.x, particle.y);
        if (animate) {
          particle.x += particle.vx;
          particle.y += particle.vy;
          if (particle.y < -24) {
            particle.y = height + 18;
            particle.x = Math.random() * width;
          }
          if (particle.x < -24) particle.x = width + 18;
          if (particle.x > width + 24) particle.x = -18;
        }
      }
      if (animate) raf = requestAnimationFrame(draw);
    };

    const onResize = () => {
      build();
      if (!animate) draw(performance.now());
    };

    build();
    draw(performance.now());
    window.addEventListener('resize', onResize);

    const onVisibility = () => {
      if (!animate) return;
      if (document.hidden) {
        cancelAnimationFrame(raf);
      } else {
        raf = requestAnimationFrame(draw);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [motion]);

  return (
    <div className="ambient" aria-hidden="true">
      <div className="orb orb-rose" />
      <div className="orb orb-mint" />
      <div className="orb orb-sky" />
      <canvas ref={canvasRef} className="ambient-canvas" />
      <div className="grain" />
    </div>
  );
}
