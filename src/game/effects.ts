import { game } from "./state.ts";

export function burst(x: number, y: number, color: string, n = 14, speed = 220) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.3 + Math.random() * 0.7);
    game.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.7,
      max: 0.7,
      color,
      r: 3 + Math.random() * 4,
    });
  }
}
export function pop(x: number, y: number, text: string, color = "#bff") {
  game.pops.push({ x, y, text, color, t: 0 });
}
