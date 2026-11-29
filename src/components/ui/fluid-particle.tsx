"use client";

import React from "react";

type Particle = {
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
};

type Ripple = {
  x: number;
  y: number;
  radius: number;
  opacity: number;
};

export default function FluidParticles() {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [isPaused, setIsPaused] = React.useState(false);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let particles: Particle[] = [];
    let ripples: Ripple[] = [];
    let width = 0;
    let height = 0;
    let frameId: number | null = null;
    let reduced = reducedMotion.matches;
    let pointerActive = false;
    let pointerX = 0;
    let pointerY = 0;
    let lastDraw = 0;

    const stopLoop = () => {
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
        frameId = null;
      }
    };

    const createParticles = () => {
      const desiredCount = width < 620 ? 150 : width < 840 ? 280 : 500;
      const count = Math.min(desiredCount, 500);
      particles = Array.from({ length: count }, () => {
        const baseX = Math.random() * width;
        const baseY = Math.random() * height;
        return {
          baseX,
          baseY,
          x: baseX,
          y: baseY,
          vx: 0,
          vy: 0,
          radius: 0.7 + Math.random() * 1.35,
          phase: Math.random() * Math.PI * 2,
        };
      });
    };

    const resize = () => {
      const nextWidth = Math.max(1, document.documentElement.clientWidth);
      const nextHeight = Math.max(1, window.innerHeight);
      if (nextWidth === width && nextHeight === height) return;

      width = nextWidth;
      height = nextHeight;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      createParticles();
      lastDraw = 0;
      draw();
    };

    const drawRipple = (ripple: Ripple) => {
      context.beginPath();
      context.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
      context.strokeStyle = `rgba(112, 215, 168, ${ripple.opacity * 0.55})`;
      context.lineWidth = 1.2;
      context.stroke();
    };

    const draw = (time = 0) => {
      context.clearRect(0, 0, width, height);

      for (const particle of particles) {
        if (reduced) {
          particle.x = particle.baseX;
          particle.y = particle.baseY;
        } else {
          const driftX = Math.sin(time * 0.00012 + particle.phase) * 4;
          const driftY = Math.cos(time * 0.0001 + particle.phase) * 3;
          const springX = particle.baseX + driftX - particle.x;
          const springY = particle.baseY + driftY - particle.y;

          particle.vx = (particle.vx + springX * 0.018) * 0.91;
          particle.vy = (particle.vy + springY * 0.018) * 0.91;

          if (pointerActive) {
            const dx = particle.x - pointerX;
            const dy = particle.y - pointerY;
            const distanceSquared = dx * dx + dy * dy;
            if (distanceSquared > 0.01 && distanceSquared < 10_000) {
              const distance = Math.sqrt(distanceSquared);
              const strength = (1 - distance / 100) * 1.25;
              particle.vx += (dx / distance) * strength;
              particle.vy += (dy / distance) * strength;
            }
          }

          particle.x += particle.vx;
          particle.y += particle.vy;
        }

        const dx = pointerActive ? particle.x - pointerX : 0;
        const dy = pointerActive ? particle.y - pointerY : 0;
        const nearby = pointerActive && dx * dx + dy * dy < 5_800;

        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fillStyle = nearby
          ? "rgba(112, 215, 168, 0.72)"
          : "rgba(129, 180, 158, 0.22)";
        context.fill();
      }

      if (!reduced) {
        ripples = ripples.filter((ripple) => ripple.opacity > 0.02);
        for (const ripple of ripples) {
          drawRipple(ripple);
          ripple.radius += 1.8;
          ripple.opacity *= 0.96;
        }
      }
    };

    const animate = (time: number) => {
      frameId = null;
      if (document.hidden || reduced || isPaused) return;
      const hasPointer = pointerActive || ripples.length > 0;
      const frameInterval = hasPointer ? 1000 / 45 : 1000 / 24;
      if (time - lastDraw >= frameInterval) {
        draw(time);
        lastDraw = time;
      }
      frameId = requestAnimationFrame(animate);
    };

    const startLoop = () => {
      if (reduced || document.hidden || isPaused || frameId !== null) return;
      frameId = requestAnimationFrame(animate);
    };

    const stopOrResume = () => {
      if (document.hidden || reduced || isPaused) {
        stopLoop();
        if (reduced) draw();
      } else {
        startLoop();
      }
    };

    const updatePointer = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      pointerActive =
        pointerX >= 0 &&
        pointerX <= width &&
        pointerY >= 0 &&
        pointerY <= height;
    };

    const handlePointerMove = (event: PointerEvent) => updatePointer(event);

    const handlePointerLeave = () => {
      pointerActive = false;
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      if (
        event.target instanceof Element &&
        event.target.closest(
          "a, button, input, textarea, select, form, [role='button'], [contenteditable='true']",
        )
      ) {
        return;
      }
      updatePointer(event);
      if (!pointerActive) return;
      ripples.push({ x: pointerX, y: pointerY, radius: 5, opacity: 1 });
      if (ripples.length > 3) ripples.shift();
      startLoop();
    };

    const handleReducedMotion = (event: MediaQueryListEvent) => {
      reduced = event.matches;
      ripples = [];
      stopOrResume();
    };

    const handleVisibility = () => stopOrResume();

    const handleResize = () => resize();
    window.addEventListener("resize", handleResize, { passive: true });
    resize();
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerleave", handlePointerLeave);
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);
    reducedMotion.addEventListener("change", handleReducedMotion);
    stopOrResume();

    return () => {
      stopLoop();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerleave", handlePointerLeave);
      window.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("visibilitychange", handleVisibility);
      reducedMotion.removeEventListener("change", handleReducedMotion);
      particles = [];
      ripples = [];
    };
  }, [isPaused]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="fluid-particles-canvas"
        aria-hidden="true"
        tabIndex={-1}
      />
      <button
        className="fluid-particles-control"
        type="button"
        aria-pressed={isPaused}
        onClick={() => setIsPaused((paused) => !paused)}
      >
        {isPaused ? "Resume background motion" : "Pause background motion"}
      </button>
    </>
  );
}
