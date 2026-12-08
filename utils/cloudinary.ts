/**
 * Cloudinary delivery URL optimizer for FlashFits Customer App.
 *
 * Uses a small fixed set of widths so Cloudinary caches each variant cleanly
 * without generating excessive unique transformations.
 */

export const CLOUDINARY_WIDTHS = {
  /** Logos, category icons, cart/order item thumbnails */
  THUMB: 200,
  /** Product cards, store cards, review thumbnails */
  CARD: 450,
  /** Product detail gallery, banners, collection & store heroes */
  HERO: 900,
  /** Full-screen pinch-to-zoom viewer */
  ZOOM: 1400,
} as const;

export type CloudinaryPreset = keyof typeof CLOUDINARY_WIDTHS;

const UPLOAD_MARKER = '/image/upload/';
const TRANSFORM_SEGMENT_RE = /^(?:[a-z]{1,3}_[^/]+)(?:,[a-z]{1,3}_[^/]+)*$/i;

/**
 * Injects `f_auto,q_auto:good,c_limit,w_<width>` into a Cloudinary `/image/upload/` URL.
 * Returns non-Cloudinary, non-image, empty, or already-transformed URLs unchanged.
 */
export function optimizeCloudinaryUrl(
  url: string | null | undefined,
  widthOrPreset: number | CloudinaryPreset = 'CARD'
): string {
  if (!url || typeof url !== 'string') return url || '';

  const trimmed = url.trim();
  if (!trimmed) return '';

  // Only transform Cloudinary image delivery URLs
  if (!trimmed.includes('res.cloudinary.com') || !trimmed.includes(UPLOAD_MARKER)) {
    return trimmed;
  }

  const markerIdx = trimmed.indexOf(UPLOAD_MARKER);
  const prefix = trimmed.slice(0, markerIdx + UPLOAD_MARKER.length);
  const rest = trimmed.slice(markerIdx + UPLOAD_MARKER.length);

  if (!rest) return trimmed;

  const firstSlashIdx = rest.indexOf('/');
  const firstSegment = firstSlashIdx === -1 ? rest : rest.slice(0, firstSlashIdx);

  // Skip if a transformation segment is already present (not a version segment like v123456)
  if (!/^v\d+$/i.test(firstSegment) && TRANSFORM_SEGMENT_RE.test(firstSegment)) {
    return trimmed;
  }

  const width =
    typeof widthOrPreset === 'number'
      ? widthOrPreset
      : CLOUDINARY_WIDTHS[widthOrPreset];

  const transform = `f_auto,q_auto:good,c_limit,w_${width}`;
  return `${prefix}${transform}/${rest}`;
}
