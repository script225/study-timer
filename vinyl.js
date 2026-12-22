// The record: drawn once on a canvas, then only turned by CSS.
export function drawRecord(canvas) {
  const size = canvas.width = canvas.height = 640, R = size / 2, c = canvas.getContext('2d');
  c.fillStyle = '#17171a';
  c.beginPath(); c.arc(R, R, R, 0, 7); c.fill();
  for (let i = 1; i < 16; i++) {
    c.strokeStyle = `rgb(255 255 255 / ${i % 6 ? 0.16 : 0.03})`;
    c.lineWidth = 2.2;
    c.beginPath(); c.arc(R, R, R * (0.5 + i * 0.032), 0, 7); c.stroke();
  }
}

/** The cover's pixels, small enough to read quickly. */
export function pixelsOf(image) {
  const c = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }).getContext('2d');
  c.drawImage(image, 0, 0, 32, 32);
  return c.getImageData(0, 0, 32, 32).data;
}
