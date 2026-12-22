// The record: marbling drawn once on a canvas, then only turned by CSS.
export const PLAIN = [158, 92, 31];

/** Positive mixes toward white, negative toward black. */
const shade = (rgb, amount, alpha = 1) =>
  `rgb(${rgb.map(c => Math.round(c + ((amount > 0 ? 255 : 0) - c) * Math.abs(amount))).join(' ')} / ${alpha})`;

export const plateColors = rgb => [shade(rgb, -0.45), shade(rgb, -0.68)];

/** Averaging washes color out, so push each channel back away from gray. */
export function averageColor(image) {
  const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
  c.drawImage(image, 0, 0, 1, 1);
  const px = [...c.getImageData(0, 0, 1, 1).data].slice(0, 3), gray = (px[0] + px[1] + px[2]) / 3;
  return px.map(v => Math.min(255, Math.max(0, gray + (v - gray) * 1.6)));
}

export function drawMarble(canvas, rgb) {
  const size = canvas.width = canvas.height = 900, R = size / 2, ctx = canvas.getContext('2d');
  let seed = 7;                                  // same marbling every time
  const dice = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const point = (angle, far) => [R + Math.cos(angle) * far * R, R + Math.sin(angle) * far * R];

  // Safari's canvas has no blur, so soft layers are drawn small and stretched.
  const soft = (scale, draw) => {
    const small = Object.assign(document.createElement('canvas'), { width: size / scale, height: size / scale });
    const c = small.getContext('2d');
    c.scale(1 / scale, 1 / scale);
    draw(c);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, size, size);
  };

  ctx.beginPath(); ctx.arc(R, R, R, 0, 7); ctx.clip();
  ctx.fillStyle = shade(rgb, 0.28); ctx.fillRect(0, 0, size, size);

  soft(30, c => {
    for (let i = 0; i < 30; i++) {
      const [x, y] = point(dice() * 6.283, 0.5 + dice() * 0.5);
      c.fillStyle = shade(rgb, i % 2 ? 0.5 : -0.2, 0.5);
      c.beginPath(); c.arc(x, y, R * (0.07 + dice() * 0.14), 0, 7); c.fill();
    }
  });

  const veins = Array.from({ length: 13 }, () => {
    let angle = dice() * 6.283, far = 0.5 + dice() * 0.2;
    const drift = (dice() - 0.5) * 0.22, points = [point(angle, far)];
    for (let i = 0; i < 8; i++) {
      angle += drift + (dice() - 0.5) * 0.14;
      far += 0.03 + dice() * 0.05;
      points.push(point(angle, far));
    }
    const path = new Path2D();
    path.moveTo(...points[0]);
    for (let i = 1; i < 8; i++) {                // through the midpoints, so there are no corners
      const [a, b] = [points[i], points[i + 1]];
      path.quadraticCurveTo(...a, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    return { path, weight: dice() };
  });
  const stroke = (c, dark, alpha, width) => veins.forEach(v => {
    c.lineCap = 'round';
    c.strokeStyle = shade(rgb, dark, alpha[0] + v.weight * alpha[1]);
    c.lineWidth = R * (width[0] + v.weight * width[1]);
    c.stroke(v.path);
  });
  soft(9, c => stroke(c, -0.35, [0.16, 0.22], [0.02, 0.045]));   // wide soft stain
  soft(2, c => stroke(c, -0.5, [0.1, 0.24], [0.003, 0.005]));   // fine line inside it

  ctx.strokeStyle = 'rgb(0 0 0 / .09)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 16; i++) { ctx.beginPath(); ctx.arc(R, R, R * (0.64 + i * 0.021), 0, 7); ctx.stroke(); }
}
