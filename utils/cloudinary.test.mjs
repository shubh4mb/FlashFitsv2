import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { optimizeCloudinaryUrl, CLOUDINARY_WIDTHS } from './cloudinary.ts';

describe('optimizeCloudinaryUrl', () => {
  it('injects f_auto,q_auto:good,c_limit,w_<width> after /image/upload/ with version segment', () => {
    const raw = 'https://res.cloudinary.com/demo/image/upload/v1700000000/products/shirt.png';
    assert.equal(
      optimizeCloudinaryUrl(raw, 'CARD'),
      `https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:good,c_limit,w_${CLOUDINARY_WIDTHS.CARD}/v1700000000/products/shirt.png`
    );
  });

  it('handles URLs without a version segment', () => {
    const raw = 'https://res.cloudinary.com/demo/image/upload/banners/hero.jpg';
    assert.equal(
      optimizeCloudinaryUrl(raw, 'HERO'),
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:good,c_limit,w_900/banners/hero.jpg'
    );
  });

  it('supports numeric widths and THUMB / ZOOM presets', () => {
    const raw = 'https://res.cloudinary.com/demo/image/upload/v123/logo.png';
    assert.equal(
      optimizeCloudinaryUrl(raw, 'THUMB'),
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:good,c_limit,w_200/v123/logo.png'
    );
    assert.equal(
      optimizeCloudinaryUrl(raw, 'ZOOM'),
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:good,c_limit,w_1400/v123/logo.png'
    );
    assert.equal(
      optimizeCloudinaryUrl(raw, 600),
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:good,c_limit,w_600/v123/logo.png'
    );
  });

  it('does not double-transform URLs that already have Cloudinary transformations', () => {
    const alreadyTransformed = 'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_500/v123/products/shirt.jpg';
    assert.equal(optimizeCloudinaryUrl(alreadyTransformed, 'CARD'), alreadyTransformed);
  });

  it('leaves non-Cloudinary, video, empty, and nullish URLs unchanged', () => {
    assert.equal(optimizeCloudinaryUrl(null, 'CARD'), '');
    assert.equal(optimizeCloudinaryUrl(undefined, 'CARD'), '');
    assert.equal(optimizeCloudinaryUrl('', 'CARD'), '');
    const unsplash = 'https://images.unsplash.com/photo-1552374196-1ab2a1c593e8?w=1200';
    assert.equal(optimizeCloudinaryUrl(unsplash, 'HERO'), unsplash);
    const video = 'https://res.cloudinary.com/demo/video/upload/v123/clip.mp4';
    assert.equal(optimizeCloudinaryUrl(video, 'HERO'), video);
  });
});
