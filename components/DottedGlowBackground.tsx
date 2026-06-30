/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useEffect, useRef } from 'react';

type DottedGlowBackgroundProps = {
  className?: string;
  gap?: number;
  radius?: number;
  opacity?: number;
  speedScale?: number;
};

const NEON_COLORS = [
    '#00ffff', // Cyan
    '#ff00ff', // Magenta
    '#39ff14', // Neon Green
    '#fff01f', // Yellow
    '#0099ff', // Electric Blue
    '#ffffff'  // White
];

export default function DottedGlowBackground({
  className,
  gap = 40,
  radius = 2.0,
  opacity = 0.8,
  speedScale = 0.3,
}: DottedGlowBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = canvasRef.current;
    const container = containerRef.current;
    if (!el || !container) return;

    const ctx = el.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let stopped = false;

    const dpr = Math.max(1, window.devicePixelRatio || 1);

    const resize = () => {
      const { width, height } = container.getBoundingClientRect();
      el.width = Math.max(1, Math.floor(width * dpr));
      el.height = Math.max(1, Math.floor(height * dpr));
      el.style.width = `${width}px`;
      el.style.height = `${height}px`;
      ctx.scale(dpr, dpr);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(container);
    setTimeout(resize, 0);

    let mouseX = 0;
    let mouseY = 0;
    let targetMouseX = 0;
    let targetMouseY = 0;

    const handleMouseMove = (e: MouseEvent) => {
      targetMouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetMouseY = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    window.addEventListener('mousemove', handleMouseMove);

    // Initialize stars with varied depth
    let stars: { 
        x: number; 
        y: number; 
        depth: number; 
        phase: number; 
        speed: number; 
        color: string;
        size: number;
    }[] = [];

    const regenStars = () => {
      stars = [];
      const { width, height } = container.getBoundingClientRect();
      const density = (width * height) / (gap * gap);
      const starCount = Math.floor(density * 1.5);

      for (let i = 0; i < starCount; i++) {
        stars.push({
          x: Math.random() * width,
          y: Math.random() * height,
          depth: Math.random() * 0.8 + 0.2, // 0.2 to 1.0 depth factor
          phase: Math.random() * Math.PI * 2,
          speed: 0.5 + Math.random() * 1.5,
          color: NEON_COLORS[Math.floor(Math.random() * NEON_COLORS.length)],
          size: Math.random() * radius + 1
        });
      }
    };

    regenStars();
    window.addEventListener("resize", regenStars);

    const draw = (now: number) => {
      if (stopped) return;
      const { width, height } = container.getBoundingClientRect();
      ctx.clearRect(0, 0, width, height);

      mouseX += (targetMouseX - mouseX) * 0.05;
      mouseY += (targetMouseY - mouseY) * 0.05;

      const time = (now / 1000) * speedScale;

      stars.forEach((s) => {
        // Twinkling animation
        const twinkle = Math.sin(time * s.speed + s.phase) * 0.5 + 0.5;
        
        // Deep Parallax Drift
        const offsetX = mouseX * 100 * s.depth;
        const offsetY = mouseY * 100 * s.depth;
        
        let drawX = (s.x + offsetX) % width;
        let drawY = (s.y + offsetY) % height;
        if (drawX < 0) drawX += width;
        if (drawY < 0) drawY += height;

        ctx.beginPath();
        const currentRadius = s.size * (0.8 + twinkle * 0.4);
        ctx.arc(drawX, drawY, currentRadius, 0, Math.PI * 2);
        
        // Glow effect
        ctx.shadowBlur = 10 * twinkle;
        ctx.shadowColor = s.color;
        ctx.fillStyle = s.color;
        ctx.globalAlpha = opacity * (0.3 + twinkle * 0.7) * s.depth;
        
        ctx.fill();
        
        // Star crossflare
        if (twinkle > 0.9 && s.depth > 0.7) {
            ctx.beginPath();
            ctx.lineWidth = 1;
            ctx.strokeStyle = s.color;
            ctx.globalAlpha = (twinkle - 0.9) * 5;
            const flare = s.size * 3;
            ctx.moveTo(drawX - flare, drawY);
            ctx.lineTo(drawX + flare, drawY);
            ctx.moveTo(drawX, drawY - flare);
            ctx.lineTo(drawX, drawY + flare);
            ctx.stroke();
        }
      });

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", regenStars);
      window.removeEventListener("mousemove", handleMouseMove);
      ro.disconnect();
    };
  }, [gap, radius, opacity, speedScale]);

  return (
    <div ref={containerRef} className={className} style={{ position: "absolute", inset: 0, zIndex: 0, overflow: 'hidden', background: '#09090b' }}>
      <canvas ref={canvasRef} style={{ display: "block" }} />
    </div>
  );
}