import test from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_ESTIMATOR, evaluateEstimator } from './estimator';

test('an empty checklist stays early and never claims a price', () => {
  const result = evaluateEstimator(EMPTY_ESTIMATOR);
  assert.equal(result.score, 0);
  assert.equal(result.label, 'Early');
  assert.match(result.summary, /not a price/i);
  assert.match(result.message, /not a price/i);
});

test('a complete in-area package is bid-ready and an outside site is not treated as covered', () => {
  const ready = evaluateEstimator({
    projectType: 'lighting',
    propertyType: 'office',
    area: 'nova',
    phase: 'bidding',
    hasDrawings: true,
    hasPanelSchedule: true,
    hasSpecs: true,
    hasPhotos: true,
    hasTimeline: true,
    hasSiteAccess: true,
  });
  assert.equal(ready.score, 100);
  assert.equal(ready.label, 'Bid-ready');
  assert.match(ready.message, /Commercial lighting or fit-out/);

  const outside = evaluateEstimator({ ...EMPTY_ESTIMATOR, projectType: 'commercial', area: 'other', hasDrawings: true });
  assert.equal(outside.items.find((item) => item.id === 'area')?.ready, false);
  assert.match(outside.nextStep, /outside Manassas/i);
  assert.ok(outside.score < 75);
});
