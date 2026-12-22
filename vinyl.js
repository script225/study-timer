/** The part of the record that turns: the cover, frosted and bent by thick rings of glass. */
export function drawGlass(canvas, cover) {
  const size = canvas.width = canvas.height = 720, R = size / 2, c = canvas.getContext('2d'), RINGS = 5, HOLE = 0.46;
  const small = Object.assign(document.createElement('canvas'), { width: 72, height: 72 });
  if (cover) small.getContext('2d').drawImage(cover, 0, 0, 72, 72);
  c.imageSmoothingQuality = 'high';
  for (let i = RINGS - 1; i >= 0; i--) {   // outside in, each one covering the middle of the last
    const inner = R * (HOLE + (1 - HOLE) * i / RINGS), outer = R * (HOLE + (1 - HOLE) * (i + 1) / RINGS), zoom = i % 2 ? 1 : 1.12;
    const box = [R - R * zoom, R - R * zoom, size * zoom, size * zoom], bevel = c.createRadialGradient(R, R, inner, R, R, outer);
    c.save();
    c.beginPath(); c.arc(R, R, outer, 0, 7); c.clip();
    c.fillStyle = '#26262b';
    c.fillRect(0, 0, size, size);
    if (cover) {
      c.drawImage(small, ...box);          // a tiny copy stretched back up is a cheap blur
      c.globalAlpha = 0.45;
      c.drawImage(cover, ...box);
      c.globalAlpha = 1;
    }
    for (const [at, color] of [[0, '#ffffff8c'], [0.1, '#ffffff33'], [0.5, '#ffffff14'], [0.88, '#0000001f'], [1, '#00000073']]) bevel.addColorStop(at, color);
    c.fillStyle = bevel;
    c.fillRect(0, 0, size, size);
    c.restore();
  }
}
