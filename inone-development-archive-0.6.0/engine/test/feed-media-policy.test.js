import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  FEED_MEDIA_JOB_SCHEMA_VERSION,
  canTransitionFeedMediaState,
  isCurrentFeedMediaLease,
  validateDetectedFeedMedia,
  validateFeedArtifactManifest,
  validateFeedMediaJobEnvelope,
  validateFeedMediaLimits,
} from '../src/feed-media-policy.js';

const id = (value) => value.toString(16).padStart(32, '0');
const limits = Object.freeze({
  maxInputBytes: 150 * 1024 * 1024,
  maxTotalOutputBytes: 20_000_000,
  maxArtifacts: 4,
  maxImagePixels: 40_000_000,
  maxImageFrames: 100,
  maxVideoDurationMs: 120_000,
  maxVideoPixels: 8_294_400,
  maxVideoFrameRate: 60,
  maxJobRuntimeMs: 90_000,
});

test('media limits require every finite positive bounded setting', () => {
  assert.equal(validateFeedMediaLimits(limits).ok, true);
  const missing = { ...limits };
  delete missing.maxInputBytes;
  assert.equal(validateFeedMediaLimits(missing).error, 'invalid_media_limits');
  assert.equal(validateFeedMediaLimits({ ...limits, maxInputBytes: 0 }).ok, false);
  assert.equal(validateFeedMediaLimits({ ...limits, maxVideoFrameRate: Infinity }).ok, false);
  assert.equal(validateFeedMediaLimits({ ...limits, maxArtifacts: 33 }).error, 'media_limits_out_of_policy');
});

test('job envelope accepts only bounded identifiers and lease metadata', () => {
  const job = {
    jobId: id(1),
    mediaId: id(2),
    schemaVersion: FEED_MEDIA_JOB_SCHEMA_VERSION,
    kind: 'image',
    createdAt: 1_795_000_000_000,
    attempt: 1,
    leaseGeneration: 4,
  };
  assert.deepEqual(validateFeedMediaJobEnvelope(job), { ok: true, job });
  assert.equal(validateFeedMediaJobEnvelope({ ...job, objectKey: 'private/path' }).ok, false);
  assert.equal(validateFeedMediaJobEnvelope({ ...job, leaseGeneration: 0 }).ok, false);
  assert.equal(validateFeedMediaJobEnvelope({ ...job, kind: 'document' }).ok, false);
  assert.equal(validateFeedMediaJobEnvelope({ ...job, schemaVersion: 2 }).ok, false);
});

test('media state graph rejects illegal visibility and deletion transitions', () => {
  assert.equal(canTransitionFeedMediaState('reserved', 'uploading'), true);
  assert.equal(canTransitionFeedMediaState('quarantined', 'processing'), true);
  assert.equal(canTransitionFeedMediaState('processing', 'ready'), true);
  assert.equal(canTransitionFeedMediaState('processing', 'quarantined'), true);
  assert.equal(canTransitionFeedMediaState('ready', 'processing'), false);
  assert.equal(canTransitionFeedMediaState('deleted', 'ready'), false);
  assert.equal(canTransitionFeedMediaState('unknown', 'ready'), false);
});

test('lease finalization requires current generation and processing state', () => {
  assert.equal(isCurrentFeedMediaLease({
    expectedGeneration: 7, actualGeneration: 7, state: 'processing',
  }), true);
  assert.equal(isCurrentFeedMediaLease({
    expectedGeneration: 7, actualGeneration: 6, state: 'processing',
  }), false);
  assert.equal(isCurrentFeedMediaLease({
    expectedGeneration: 7, actualGeneration: 7, state: 'deleting',
  }), false);
});

test('detected image metadata is bounded and does not trust declared MIME', () => {
  const input = {
    kind: 'image',
    detectedContentType: 'image/webp',
    byteLength: 1024,
    metadata: { width: 1200, height: 800, frameCount: 1 },
    limits,
  };
  assert.equal(validateDetectedFeedMedia(input).ok, true);
  for (const detectedContentType of ['image/jpeg', 'image/png', 'image/heic', 'image/heif']) {
    assert.equal(validateDetectedFeedMedia({ ...input, detectedContentType }).ok, true);
  }
  for (const detectedContentType of ['image/svg+xml', 'image/avif', 'image/gif']) {
    assert.equal(validateDetectedFeedMedia({ ...input, detectedContentType }).error, 'unsupported_media_type');
  }
  assert.equal(validateDetectedFeedMedia({ ...input, byteLength: 20 * 1024 * 1024 + 1 }).error, 'image_resource_limit_exceeded');
  assert.equal(validateDetectedFeedMedia({
    ...input, byteLength: limits.maxInputBytes + 1,
  }).error, 'invalid_media_metadata');
  assert.equal(validateDetectedFeedMedia({
    ...input, metadata: { width: 100_000, height: 100_000, frameCount: 1 },
  }).error, 'image_resource_limit_exceeded');
  assert.equal(validateDetectedFeedMedia({
    ...input, metadata: { width: 1200, height: 800, frameCount: 0 },
  }).error, 'image_resource_limit_exceeded');
});

test('detected video metadata enforces duration, pixel and frame-rate budgets', () => {
  const input = {
    kind: 'video',
    detectedContentType: 'video/mp4',
    byteLength: 1024,
    metadata: {
      width: 1920, height: 1080, durationMs: 60_000, frameRate: 30,
      videoCodec: 'h264', audioCodec: 'aac',
    },
    limits,
  };
  assert.equal(validateDetectedFeedMedia(input).ok, true);
  assert.equal(validateDetectedFeedMedia({
    ...input, metadata: { ...input.metadata, videoCodec: 'hevc' },
  }).ok, true);
  assert.equal(validateDetectedFeedMedia({
    ...input, metadata: { ...input.metadata, videoCodec: 'av1' },
  }).error, 'video_resource_limit_exceeded');
  assert.equal(validateDetectedFeedMedia({
    ...input, metadata: { ...input.metadata, audioCodec: 'opus' },
  }).error, 'video_resource_limit_exceeded');
  assert.equal(validateDetectedFeedMedia({
    ...input, detectedContentType: 'video/x-msvideo',
  }).error, 'unsupported_media_type');
  assert.equal(validateDetectedFeedMedia({
    ...input, metadata: { ...input.metadata, durationMs: limits.maxVideoDurationMs + 1 },
  }).error, 'video_resource_limit_exceeded');
  assert.equal(validateDetectedFeedMedia({
    ...input, metadata: { ...input.metadata, frameRate: 120 },
  }).error, 'video_resource_limit_exceeded');
  assert.equal(validateDetectedFeedMedia({
    ...input, byteLength: 100 * 1024 * 1024 + 1,
  }).error, 'video_resource_limit_exceeded');
  assert.equal(validateDetectedFeedMedia({
    ...input, metadata: { ...input.metadata, durationMs: 60_001 },
  }).error, 'video_resource_limit_exceeded');
  assert.equal(validateDetectedFeedMedia({
    ...input, metadata: { ...input.metadata, width: 3840, height: 2160 },
  }).error, 'video_resource_limit_exceeded');
});

test('artifact manifest is allowlisted, unique, bounded and complete', () => {
  const artifacts = [{
    variant: 'preview',
    contentType: 'image/webp',
    byteLength: 2048,
    sha256: 'a'.repeat(64),
    width: 640,
    height: 640,
    durationMs: null,
  }];
  const policy = {
    allowedVariants: ['preview', 'thumbnail'],
    requiredVariants: ['preview'],
    maxArtifacts: 4,
    maxTotalOutputBytes: 10_000,
  };
  assert.equal(validateFeedArtifactManifest(artifacts, policy).ok, true);
  assert.equal(validateFeedArtifactManifest([], policy).ok, false);
  assert.equal(validateFeedArtifactManifest(artifacts, {
    ...policy, requiredVariants: ['thumbnail'],
  }).error, 'required_artifact_missing');
  assert.equal(validateFeedArtifactManifest([
    ...artifacts, { ...artifacts[0] },
  ], policy).error, 'invalid_artifact_manifest');
  assert.equal(validateFeedArtifactManifest([{
    ...artifacts[0], variant: '../public',
  }], policy).ok, false);
  assert.equal(validateFeedArtifactManifest([{
    ...artifacts[0], byteLength: 20_000,
  }], policy).error, 'artifact_output_limit_exceeded');
  assert.equal(validateFeedArtifactManifest([{
    ...artifacts[0], contentType: 'text/html',
  }], policy).ok, false);
  assert.equal(validateFeedArtifactManifest([{
    ...artifacts[0], sha256: 'not-a-checksum',
  }], policy).ok, false);
});
