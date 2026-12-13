import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeReviewCardVisual,
  getFrontReviewIndex,
  wrapSignedOffset,
} from './reviewCarouselMath';
import { GOOGLE_REVIEWS } from '../shared/googleReviews';

test('CruzElectric does not ship fabricated Google reviews', () => {
  assert.equal(GOOGLE_REVIEWS.length, 0);
});

test('wrapSignedOffset wraps positions seamlessly around the loop midpoint', () => {
  const totalSpan = 3600;
  assert.equal(wrapSignedOffset(0, totalSpan), 0);
  assert.equal(wrapSignedOffset(3600, totalSpan), 0);
  assert.equal(wrapSignedOffset(1900, totalSpan), -1700);
  assert.equal(wrapSignedOffset(-1900, totalSpan), 1700);
});

test('computeReviewCardVisual pops the centered review forward and tapers flanking cards', () => {
  const center = computeReviewCardVisual(0, 400);
  const adjacent = computeReviewCardVisual(400, 400);
  const offscreen = computeReviewCardVisual(1100, 400);

  assert.equal(center.isFront, true);
  assert.ok(center.scale > 1.02);
  assert.ok(center.y < 0);
  assert.equal(center.opacity, 1);
  assert.ok(center.zIndex > adjacent.zIndex);

  assert.equal(adjacent.isFront, false);
  assert.ok(adjacent.scale < 1);
  assert.ok(adjacent.opacity < center.opacity && adjacent.opacity > 0.5);

  assert.equal(offscreen.opacity, 0);
});

test('getFrontReviewIndex maps positive and negative offsets cleanly to card indices', () => {
  assert.equal(getFrontReviewIndex(0, 400, 9), 0);
  assert.equal(getFrontReviewIndex(400, 400, 9), 1);
  assert.equal(getFrontReviewIndex(3600, 400, 9), 0);
  assert.equal(getFrontReviewIndex(-400, 400, 9), 8);
});
