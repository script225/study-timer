const EDGE = 0.4, RINGS = 6;   // the clear center's share of the record, and how many glass rings surround it

/** The record's still part: the cover, seen clearly in the middle and through thick glass rings around it. */
export function drawRecord(canvas, cover) {
  const size = canvas.width = canvas.height = 640, R = size / 2, c = canvas.getContext('2d');
  const paint = zoom => {
    c.fillStyle = '#1c1c20';
    c.fillRect(0, 0, size, size);
    const side = cover && Math.min(cover.naturalWidth, cover.naturalHeight);
    if (cover) c.drawImage(cover, (cover.naturalWidth - side) / 2, (cover.naturalHeight - side) / 2, side, side, R - R * zoom, R - R * zoom, size * zoom, size * zoom);
  };
  const width = (1 - EDGE) / RINGS;
  for (let i = RINGS - 1; i >= 0; i--) {   // outside in, each one covering the middle of the last
    const inner = R * (EDGE + i * width), outer = inner + R * width, bevel = c.createRadialGradient(R, R, inner, R, R, outer);
    c.save();
    c.beginPath(); c.arc(R, R, outer, 0, 7); c.clip();
    paint(i % 2 ? 1.02 : 1.09);   // each ring bends the picture differently, as glass does
    for (const [at, color] of [[0, '#ffffff80'], [0.12, '#ffffff24'], [0.5, '#ffffff0a'], [0.88, '#00000024'], [1, '#0000006b']]) bevel.addColorStop(at, color);
    c.fillStyle = bevel;
    c.fillRect(0, 0, size, size);
    c.restore();
  }
  c.save();
  c.beginPath(); c.arc(R, R, R * EDGE, 0, 7); c.clip();
  paint(1);
  if (!cover) { c.fillStyle = '#ff6a00'; c.fillRect(0, 0, size, size); }
  c.restore();
  c.strokeStyle = '#ffffffb3'; c.lineWidth = 3;
  c.beginPath(); c.arc(R, R, R * EDGE, 0, 7); c.stroke();
  c.fillStyle = '#000';
  c.beginPath(); c.arc(R, R, 8, 0, 7); c.fill();
}
