"use client";

import { useEffect, useRef } from "react";

const COUNT_DESKTOP = 5200;
const TAU = Math.PI * 2;

type Blob = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

const BLOBS: Blob[] = [
  [0.22, 0.4, 650, 42, 0.0006, 95, 68, 1, 0.00008, 0.00007, 0, 1.2],
  [0.8, 0.28, 600, 215, 0.0004, 30, 92, 1, 0.00006, 0.00008, 1.8, 0.5],
  [0.35, 0.85, 680, 285, 0.0028, 88, 76, 0.95, 0.00007, 0.00009, 2.5, 2.8],
  [0.72, 0.72, 620, 188, 0.0022, 90, 74, 0.95, 0.00009, 0.00006, 3.2, 1.6],
  [0.5, 0.18, 560, 340, 0.0018, 85, 78, 0.9, 0.00007, 0.00008, 1.1, 2.2],
];

export function StardustField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const main = canvasRef.current;
    if (!main) return;
    const mainCtx = main.getContext("2d");
    if (!mainCtx) return;

    const dustCanvas = document.createElement("canvas");
    const colorCanvas = document.createElement("canvas");
    const dustCtx = dustCanvas.getContext("2d");
    const colorCtx = colorCanvas.getContext("2d");
    if (!dustCtx || !colorCtx) return;

    const area = window.innerWidth * window.innerHeight;
    const count = Math.max(1800, Math.min(COUNT_DESKTOP, Math.round(5200 * (area / (1440 * 900)))));

    let width = 0;
    let height = 0;
    const mouse = { x: -9999, y: -9999 };
    const px = new Float32Array(count);
    const py = new Float32Array(count);
    const pvx = new Float32Array(count);
    const pvy = new Float32Array(count);
    const pr = new Float32Array(count);
    const pf1 = new Float32Array(count);
    const pf2 = new Float32Array(count);
    const pp1 = new Float32Array(count);
    const pp2 = new Float32Array(count);
    const pam = new Float32Array(count);

    const seed = () => {
      for (let i = 0; i < count; i++) {
        px[i] = Math.random() * width;
        py[i] = Math.random() * height;
        const angle = Math.random() * TAU;
        const speed = Math.random() * 0.22 + 0.03;
        pvx[i] = Math.cos(angle) * speed;
        pvy[i] = Math.sin(angle) * speed;
        pr[i] = Math.random() < 0.85 ? Math.random() * 0.3 + 0.25 : Math.random() * 0.35 + 0.55;
        pf1[i] = Math.random() * 0.00032 + 0.0001;
        pf2[i] = Math.random() * 0.00028 + 0.00009;
        pp1[i] = Math.random() * TAU;
        pp2[i] = Math.random() * TAU;
        pam[i] = Math.random() * 0.0055 + 0.0018;
      }
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      main.width = dustCanvas.width = colorCanvas.width = width;
      main.height = dustCanvas.height = colorCanvas.height = height;
    };

    resize();
    seed();

    const onMove = (event: MouseEvent) => {
      mouse.x = event.clientX;
      mouse.y = event.clientY;
    };
    const onLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };

    const draw = (time: number) => {
      const reach = 110 * 110;
      for (let i = 0; i < count; i++) {
        pvx[i] += Math.sin(time * pf1[i] + pp1[i]) * pam[i];
        pvy[i] += Math.cos(time * pf2[i] + pp2[i]) * pam[i];
        const dx = px[i] - mouse.x;
        const dy = py[i] - mouse.y;
        const distance = dx * dx + dy * dy;
        if (distance < reach && distance > 0.5) {
          const inv = 0.28 / Math.sqrt(distance);
          pvx[i] += dx * inv * (1 - distance / reach);
          pvy[i] += dy * inv * (1 - distance / reach);
        }
        const speed = pvx[i] * pvx[i] + pvy[i] * pvy[i];
        if (speed > 1.44) {
          const inv = 1.2 / Math.sqrt(speed);
          pvx[i] *= inv;
          pvy[i] *= inv;
        }
        px[i] += pvx[i];
        py[i] += pvy[i];
        pvx[i] *= 0.98;
        pvy[i] *= 0.98;
        if (px[i] < 0) px[i] = width;
        if (px[i] > width) px[i] = 0;
        if (py[i] < 0) py[i] = height;
        if (py[i] > height) py[i] = 0;
      }

      dustCtx.clearRect(0, 0, width, height);
      dustCtx.fillStyle = "#ffffff";
      dustCtx.beginPath();
      for (let i = 0; i < count; i++) {
        dustCtx.moveTo(px[i] + pr[i], py[i]);
        dustCtx.arc(px[i], py[i], pr[i], 0, TAU);
      }
      dustCtx.fill();

      colorCtx.clearRect(0, 0, width, height);
      colorCtx.globalCompositeOperation = "source-over";
      colorCtx.fillStyle = "rgba(215, 225, 240, 0.35)";
      colorCtx.fillRect(0, 0, width, height);
      colorCtx.globalCompositeOperation = "lighter";
      for (const blob of BLOBS) {
        const [bx, by, radius, hue0, hueDrift, sat, lit, peak, sx, sy, phx, phy] = blob;
        const cx = (bx + Math.sin(time * sx + phx) * 0.18) * width;
        const cy = (by + Math.cos(time * sy + phy) * 0.18) * height;
        const hue = (hue0 + time * hueDrift) % 360;
        const rad = radius * (0.9 + Math.sin(time * sy * 1.5 + phx) * 0.15);
        const gradient = colorCtx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        gradient.addColorStop(0, `hsla(${hue}, ${sat}%, ${lit}%, ${peak})`);
        gradient.addColorStop(0.35, `hsla(${hue}, ${sat}%, ${lit - 5}%, ${peak * 0.75})`);
        gradient.addColorStop(0.7, `hsla(${hue}, ${sat}%, ${lit - 15}%, ${peak * 0.35})`);
        gradient.addColorStop(1, `hsla(${hue}, ${sat}%, 50%, 0)`);
        colorCtx.fillStyle = gradient;
        colorCtx.fillRect(0, 0, width, height);
      }
      if (mouse.x > 0) {
        const hueCursor = (time * 0.05) % 360;
        const cursor = colorCtx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 180);
        cursor.addColorStop(0, "rgba(255, 255, 255, 1)");
        cursor.addColorStop(0.25, "hsla(45, 100%, 75%, 0.9)");
        cursor.addColorStop(0.6, `hsla(${hueCursor}, 90%, 70%, 0.5)`);
        cursor.addColorStop(1, "rgba(0, 0, 0, 0)");
        colorCtx.fillStyle = cursor;
        colorCtx.fillRect(0, 0, width, height);
      }
      colorCtx.globalCompositeOperation = "destination-in";
      colorCtx.drawImage(dustCanvas, 0, 0);
      colorCtx.globalCompositeOperation = "source-over";

      mainCtx.fillStyle = "#090807";
      mainCtx.fillRect(0, 0, width, height);
      mainCtx.globalCompositeOperation = "screen";
      mainCtx.drawImage(colorCanvas, 0, 0);
      mainCtx.drawImage(colorCanvas, 0, 0);
      mainCtx.globalCompositeOperation = "source-over";
    };

    let frame = 0;
    let running = true;
    let lastDraw = 0;
    const step = (time: number) => {
      if (!running || time - lastDraw < 14) return;
      lastDraw = time;
      draw(time);
    };
    const loop = (time: number) => {
      if (!running) return;
      step(time);
      frame = requestAnimationFrame(loop);
    };
    const timer = window.setInterval(() => step(performance.now()), 32);

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(frame);
        return;
      }
      if (!running) {
        running = true;
        frame = requestAnimationFrame(loop);
      }
    };

    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseleave", onLeave);
    document.addEventListener("visibilitychange", onVisibility);
    frame = requestAnimationFrame(loop);

    return () => {
      running = false;
      window.clearInterval(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-0" />;
}
