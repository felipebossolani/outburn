// The red convertible and its driver, painted from plain rectangles.
export const CAR_WIDTH = 72;
const CAR_HEIGHT = 46;

// Mirrored parts: [top, height, half width, colour]
const BODY = [
  [9, 1, 24, '#aab4dc'],
  [10, 8, 24, '#2c3060'],
  [11, 7, 22, '#15112a'],
  [18, 2, 27, '#ff5a58'],
  [20, 4, 31, '#d81f33'],
  [24, 3, 34, '#ee3044'],
  [27, 8, 35, '#b01328'],
  [28, 6, 17, '#7c0c20'],
  [29, 4, 7, '#e8e2cc'],
  [35, 3, 36, '#c4cce8'],
  [36, 1, 36, '#8088ac'],
  [38, 2, 33, '#1c1428'],
];

function rect(ctx, colour, x, y, w, h) {
  ctx.fillStyle = colour;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function drawDriver(ctx, x, y, clock, speedRatio) {
  // Cape first, streaming towards the camera.
  const flap = Math.round(Math.sin(clock * 0.45) * 2 * speedRatio);
  rect(ctx, '#2a1450', x - 9, y + 11, 18, 8);
  rect(ctx, '#3c1e70', x - 8 + flap, y + 13, 15, 7);
  rect(ctx, '#2a1450', x - 5 + flap * 2, y + 17, 9, 5);
  // High collar.
  rect(ctx, '#4a2888', x - 9, y + 7, 4, 7);
  rect(ctx, '#4a2888', x + 5, y + 7, 4, 7);
  // Head from behind: slick hair, pale pointed ears.
  rect(ctx, '#d4daf4', x - 7, y + 3, 2, 4);
  rect(ctx, '#d4daf4', x + 5, y + 3, 2, 4);
  rect(ctx, '#d4daf4', x - 8, y + 2, 1, 2);
  rect(ctx, '#d4daf4', x + 7, y + 2, 1, 2);
  rect(ctx, '#0b0918', x - 5, y, 10, 11);
  rect(ctx, '#0b0918', x - 4, y - 1, 8, 1);
  rect(ctx, '#343a68', x - 3, y + 1, 3, 1);
  rect(ctx, '#d4daf4', x - 3, y + 9, 6, 3);
}

/** Draws the car with its wheels on `ground`. `lean` goes from -1 to 1. */
export function drawCar(ctx, centre, ground, { lean, braking, clock, speedRatio, driver, bounce }) {
  const top = ground - CAR_HEIGHT + 3 - bounce;
  // The upper body shifts more than the wheels, which reads as roll and yaw.
  const shift = (y) => Math.round(lean * (CAR_HEIGHT - y) * 0.2);

  for (const side of [-1, 1]) {
    const x = centre + side * 28 + Math.round(lean * 2);
    rect(ctx, '#08060f', x - 6, ground - 11, 12, 11);
    rect(ctx, '#2a2438', x - 6, ground - 11 + (Math.floor(clock * (1 + speedRatio * 2)) % 3) * 3, 12, 1);
  }
  for (const [y, h, half, colour] of BODY) {
    rect(ctx, colour, centre - half + shift(y), top + y, half * 2, h);
    if (y === 11) {
      for (const side of [-1, 1]) rect(ctx, '#3c2a48', centre + side * 12 - 6 + shift(12), top + 12, 12, 7);
      if (driver) drawDriver(ctx, centre - 12 + shift(2), top + 1, clock, speedRatio);
    }
  }
  const lamp = braking ? '#fff0c8' : '#ff9a8c';
  for (const side of [-1, 1]) {
    // Small tail fins, then lamps and exhausts.
    rect(ctx, '#ff5a58', centre + side * 32 - 2 + shift(16), top + 15, 4, 3);
    rect(ctx, '#d81f33', centre + side * 32 - 3 + shift(18), top + 18, 6, 6);
    rect(ctx, lamp, centre + side * 27 - 6 + shift(29), top + 29, 12, 3);
    rect(ctx, '#6c0a1a', centre + side * 27 - 6 + shift(32), top + 32, 12, 1);
    rect(ctx, '#aab4dc', centre + side * 15 - 2 + shift(38), top + 38, 4, 2);
  }
}
