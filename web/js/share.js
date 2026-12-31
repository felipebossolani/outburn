// The picture and the text people post when the night is over.
import { createRenderer } from './render.js';

const WIDTH = 1200;
const HEIGHT = 675;
const SCALE = 3;
const FONT = 'italic 800 {px}px "Avenir Next", "Segoe UI", Roboto, "Noto Sans", system-ui, sans-serif';
// Outline of the X mark, on a 24 x 24 grid.
export const X_MARK = 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z';

/** Paints the kept moment again, bigger, and signs it. `moment` is { now, road, things }. */
export function drawPicture(moment, { title, distance, caption, handle }) {
  const small = document.createElement('canvas');
  const renderer = createRenderer(small, { calm: false });
  renderer.setSize(WIDTH / SCALE, HEIGHT / SCALE);
  renderer.settle(moment.now.landscape, moment.now.speedRatio);
  // A few passes let the camera reach its resting place.
  for (let i = 0; i < 30; i += 1) renderer.draw({ ...moment.now }, moment.road, moment.things);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, WIDTH, HEIGHT);
  const write = (text, x, y, px, colour, align = 'left', room = WIDTH) => {
    ctx.font = FONT.replace('{px}', px);
    ctx.textAlign = align;
    ctx.lineJoin = 'round';
    ctx.lineWidth = px * 0.16;
    ctx.strokeStyle = '#1b1040';
    ctx.strokeText(text, x, y, room);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y, room);
  };
  write(title, 48, 88, 58, '#ffe2a8', 'left', 340);
  write(distance, 48, 318, 122, '#ffffff', 'left', 560);
  write(caption, 52, 370, 32, '#ffe2a8', 'left', 540);
  write(handle, WIDTH - 48, HEIGHT - 40, 30, '#ffffff', 'right', 460);
  ctx.font = FONT.replace('{px}', 30);
  const wide = Math.min(460, ctx.measureText(handle).width);
  ctx.save();
  ctx.translate(WIDTH - 48 - wide - 54, HEIGHT - 70);
  ctx.fillStyle = '#1b1040';
  ctx.fillRect(-6, -6, 48, 48);
  ctx.scale(1.5, 1.5);
  ctx.fillStyle = '#ffffff';
  ctx.fill(new Path2D(X_MARK));
  ctx.restore();
  return canvas;
}

export const toBlob = (canvas) => new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); });

/** Uses the share sheet when it takes files; otherwise saves the picture and copies the text. */
export async function share({ blob, text, url, name }) {
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: `${text} ${url}` });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    return 'copied';
  } catch {
    return 'saved';
  }
}
