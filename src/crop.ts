export type Size = { width: number; height: number };
// x and y move the image centre away from the frame centre, in screen points.
export type Place = { x: number; y: number; zoom: number };
export type Rect = Size & { originX: number; originY: number };
export const cropRatio = 4 / 5;
export const centred: Place = { x: 0, y: 0, zoom: 1 };

export function frameFor(window: Size): Size {
  const width = Math.max(
    160,
    Math.min(window.width - 32, (window.height - 340) * cropRatio, 560),
  );
  return { width, height: width / cropRatio };
}
// Scale at which the image exactly covers the frame. Zoom multiplies this.
export function coverScale(image: Size, frame: Size) {
  "worklet";
  return Math.max(frame.width / image.width, frame.height / image.height);
}
// Stop before the crop is stretched much beyond its own pixels.
export function maxZoom(image: Size, frame: Size) {
  const pixels = frame.width / coverScale(image, frame);
  return Math.max(2, Math.min(5, pixels / 400));
}
// Keep the frame filled whatever the gesture asked for.
export function settle(
  place: Place,
  image: Size,
  frame: Size,
  max: number,
): Place {
  "worklet";
  const zoom = Math.min(max, Math.max(1, place.zoom));
  const scale = coverScale(image, frame) * zoom;
  const roomX = Math.max(0, (image.width * scale - frame.width) / 2);
  const roomY = Math.max(0, (image.height * scale - frame.height) / 2);
  return {
    zoom,
    x: Math.min(roomX, Math.max(-roomX, place.x)),
    y: Math.min(roomY, Math.max(-roomY, place.y)),
  };
}
// Zoom while keeping the image point under (x, y) still. The point is measured
// from the frame centre.
export function zoomAt(
  place: Place,
  zoom: number,
  x: number,
  y: number,
): Place {
  "worklet";
  const change = zoom / place.zoom;
  return {
    zoom,
    x: x - (x - place.x) * change,
    y: y - (y - place.y) * change,
  };
}
// The visible part of the image in whole pixels, always inside its bounds.
export function cropRect(place: Place, image: Size, frame: Size): Rect {
  const scale = coverScale(image, frame) * place.zoom;
  const fit = (size: number, total: number) =>
    Math.max(1, Math.min(total, Math.round(size / scale)));
  const start = (middle: number, size: number, total: number) =>
    Math.max(0, Math.min(total - size, Math.round(middle - size / 2)));
  const width = fit(frame.width, image.width),
    height = fit(frame.height, image.height);
  return {
    originX: start(image.width / 2 - place.x / scale, width, image.width),
    originY: start(image.height / 2 - place.y / scale, height, image.height),
    width,
    height,
  };
}
