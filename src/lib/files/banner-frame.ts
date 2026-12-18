// Framing maths for the profile cover editor. The position is kept as the point of the image
// (0..1 on each axis) that sits at the centre of the frame, so it does not depend on screen size.
export const BANNER_ASPECT = 3;
export const BANNER_MIN_ZOOM = 1;
export const BANNER_MAX_ZOOM = 3;
export const BANNER_OUTPUT_WIDTH = 1800;

export interface Point { x: number; y: number }
export interface Size { width: number; height: number }
export const BANNER_CENTER: Point = { x: 0.5, y: 0.5 };

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return BANNER_MIN_ZOOM;
  return Math.min(BANNER_MAX_ZOOM, Math.max(BANNER_MIN_ZOOM, zoom));
}

/** Share of the image's width and height that fits in the frame at this zoom (cover fit). */
export function visibleFraction(image: Size, zoom: number, frameAspect = BANNER_ASPECT): Size {
  const imageAspect = image.width / image.height;
  const z = clampZoom(zoom);
  return {
    width: Math.min(1, frameAspect / imageAspect) / z,
    height: Math.min(1, imageAspect / frameAspect) / z,
  };
}

/** Keeps the frame inside the image, so no empty area ever shows. */
export function clampCenter(center: Point, visible: Size): Point {
  const clamp = (value: number, share: number) =>
    Math.min(1 - share / 2, Math.max(share / 2, Number.isFinite(value) ? value : 0.5));
  return { x: clamp(center.x, visible.width), y: clamp(center.y, visible.height) };
}

/** Moves the image by a drag measured in frame pixels. */
export function dragCenter(center: Point, delta: Point, frame: Size, visible: Size): Point {
  if (frame.width <= 0 || frame.height <= 0) return center;
  return clampCenter(
    {
      x: center.x - (delta.x / frame.width) * visible.width,
      y: center.y - (delta.y / frame.height) * visible.height,
    },
    visible,
  );
}

/** The part of the original image, in its own pixels, that ends up in the cover. */
export function sourceRect(image: Size, zoom: number, center: Point, frameAspect = BANNER_ASPECT) {
  const visible = visibleFraction(image, zoom, frameAspect);
  const c = clampCenter(center, visible);
  return {
    x: (c.x - visible.width / 2) * image.width,
    y: (c.y - visible.height / 2) * image.height,
    width: visible.width * image.width,
    height: visible.height * image.height,
  };
}
