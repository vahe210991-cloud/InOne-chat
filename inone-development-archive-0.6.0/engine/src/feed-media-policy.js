/**
 * Pure policy checks for the isolated Feed media-processing boundary.
 *
 * This module deliberately performs no I/O, decoding, queue access, persistence,
 * or state mutation. The standalone worker uses it to validate operator-supplied
 * limits and isolated-processor metadata; API upload routes never trust client
 * metadata or execute decoder policy. It does not invent deployment values.
 */

export const FEED_MEDIA_JOB_SCHEMA_VERSION = 1;

export const FEED_MEDIA_STATES = Object.freeze([
  'reserved',
  'uploading',
  'quarantined',
  'processing',
  'ready',
  'rejected',
  'expired',
  'deleting',
  'deleted',
]);

const TRANSITIONS = Object.freeze({
  reserved: new Set(['uploading', 'expired']),
  uploading: new Set(['quarantined', 'expired']),
  quarantined: new Set(['processing', 'rejected', 'deleting', 'expired']),
  processing: new Set(['quarantined', 'ready', 'rejected', 'deleting']),
  ready: new Set(['deleting']),
  rejected: new Set(['deleting']),
  expired: new Set(['deleting']),
  deleting: new Set(['deleted']),
  deleted: new Set(),
});

const LIMIT_KEYS = Object.freeze([
  'maxInputBytes',
  'maxTotalOutputBytes',
  'maxArtifacts',
  'maxImagePixels',
  'maxImageFrames',
  'maxVideoDurationMs',
  'maxVideoPixels',
  'maxVideoFrameRate',
  'maxJobRuntimeMs',
]);

const IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const VIDEO_TYPES = new Set(['video/mp4']);

// Published derivatives are normalized, never copied from the source.
const OUTPUT_TYPES = new Set(['image/webp', 'video/mp4']);

const MAX_IMAGE_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_VIDEO_INPUT_BYTES = 100 * 1024 * 1024;
const MAX_VIDEO_DURATION_MS = 60_000;
const MAX_VIDEO_FRAME_RATE = 30;
const MAX_VIDEO_LONG_EDGE = 1920;
const MAX_VIDEO_SHORT_EDGE = 1080;

const OPAQUE_ID = /^[0-9a-f]{32}$/u;
const SHA256 = /^[0-9a-f]{64}$/u;
const VARIANT = /^[a-z][a-z0-9_-]{0,31}$/u;

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasExactKeys(value, expected) {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value).sort();
  return keys.length === expected.length
    && keys.every((key, index) => key === [...expected].sort()[index]);
}

function isPositiveSafeInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function validFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * Limits are mandatory configuration, not guessed defaults. Reject missing,
 * extra, zero, negative, fractional and unsafe integer values.
 */
export function validateFeedMediaLimits(limits) {
  if (!hasExactKeys(limits, LIMIT_KEYS)) {
    return { ok: false, error: 'invalid_media_limits' };
  }
  for (const key of LIMIT_KEYS) {
    const valid = key === 'maxVideoFrameRate'
      ? validFiniteNumber(limits[key])
      : isPositiveSafeInteger(limits[key]);
    if (!valid) return { ok: false, error: 'invalid_media_limits' };
  }
  if (limits.maxArtifacts > 32 || limits.maxImageFrames > 1000
    || limits.maxVideoFrameRate > 240) {
    return { ok: false, error: 'media_limits_out_of_policy' };
  }
  return { ok: true, limits: { ...limits } };
}

/**
 * Validate the small identifier-only queue envelope. No object keys, user
 * tokens, filenames, filesystem paths or media bytes belong in this payload.
 */
export function validateFeedMediaJobEnvelope(job) {
  const keys = [
    'jobId', 'mediaId', 'schemaVersion', 'kind',
    'createdAt', 'attempt', 'leaseGeneration',
  ];
  if (!hasExactKeys(job, keys)
    || !OPAQUE_ID.test(job.jobId)
    || !OPAQUE_ID.test(job.mediaId)
    || job.schemaVersion !== FEED_MEDIA_JOB_SCHEMA_VERSION
    || !['image', 'video'].includes(job.kind)
    || !Number.isSafeInteger(job.createdAt) || job.createdAt < 0
    || !isPositiveSafeInteger(job.attempt)
    || !isPositiveSafeInteger(job.leaseGeneration)) {
    return { ok: false, error: 'invalid_media_job' };
  }
  return { ok: true, job: { ...job } };
}

export function canTransitionFeedMediaState(from, to) {
  return FEED_MEDIA_STATES.includes(from)
    && FEED_MEDIA_STATES.includes(to)
    && TRANSITIONS[from].has(to);
}

/**
 * The caller must compare the generation atomically in durable storage. This
 * helper only expresses the policy and is not a substitute for a DB CAS.
 */
export function isCurrentFeedMediaLease({
  expectedGeneration,
  actualGeneration,
  state,
}) {
  return isPositiveSafeInteger(expectedGeneration)
    && Number.isSafeInteger(actualGeneration)
    && actualGeneration === expectedGeneration
    && state === 'processing';
}

/**
 * Validate metadata reported by a trusted decoder. Client MIME/extension
 * values must never be passed here as if they were detected metadata.
 */
export function validateDetectedFeedMedia({
  kind,
  detectedContentType,
  byteLength,
  metadata,
  limits,
}) {
  const checkedLimits = validateFeedMediaLimits(limits);
  if (!checkedLimits.ok || !isRecord(metadata)
    || !isPositiveSafeInteger(byteLength)
    || byteLength > limits.maxInputBytes) {
    return { ok: false, error: 'invalid_media_metadata' };
  }

  const allowedTypes = kind === 'image' ? IMAGE_TYPES
    : kind === 'video' ? VIDEO_TYPES : null;
  if (!allowedTypes || !allowedTypes.has(detectedContentType)) {
    return { ok: false, error: 'unsupported_media_type' };
  }

  const { width, height } = metadata;
  if (!isPositiveSafeInteger(width) || !isPositiveSafeInteger(height)) {
    return { ok: false, error: 'invalid_media_dimensions' };
  }
  const pixels = width * height;
  if (!Number.isSafeInteger(pixels)) {
    return { ok: false, error: 'media_dimensions_out_of_range' };
  }

  if (kind === 'image') {
    const frameCount = metadata.frameCount;
    if (byteLength > MAX_IMAGE_INPUT_BYTES
      || pixels > limits.maxImagePixels
      || !isPositiveSafeInteger(frameCount)
      || frameCount !== 1
      || frameCount > limits.maxImageFrames) {
      return { ok: false, error: 'image_resource_limit_exceeded' };
    }
    return {
      ok: true,
      media: { kind, detectedContentType, byteLength, width, height, frameCount },
    };
  }

  const { durationMs, frameRate, videoCodec, audioCodec } = metadata;
  const longEdge = Math.max(width, height);
  const shortEdge = Math.min(width, height);
  if (byteLength > MAX_VIDEO_INPUT_BYTES
    || pixels > limits.maxVideoPixels
    || longEdge > MAX_VIDEO_LONG_EDGE
    || shortEdge > MAX_VIDEO_SHORT_EDGE
    || !isPositiveSafeInteger(durationMs)
    || durationMs > Math.min(limits.maxVideoDurationMs, MAX_VIDEO_DURATION_MS)
    || !validFiniteNumber(frameRate)
    || frameRate > Math.min(limits.maxVideoFrameRate, MAX_VIDEO_FRAME_RATE)
    || !['h264', 'hevc'].includes(videoCodec)
    || audioCodec !== 'aac') {
    return { ok: false, error: 'video_resource_limit_exceeded' };
  }
  return {
    ok: true,
    media: {
      kind, detectedContentType, byteLength, width, height, durationMs, frameRate,
      videoCodec, audioCodec,
    },
  };
}

/**
 * Validate a server-generated artifact manifest before the READY transaction.
 * Variant names are checked against a server-owned allowlist, never user input.
 */
export function validateFeedArtifactManifest(
  artifacts,
  { allowedVariants, requiredVariants = [], maxArtifacts, maxTotalOutputBytes },
) {
  if (!Array.isArray(artifacts) || !Array.isArray(allowedVariants)
    || !Array.isArray(requiredVariants)
    || !isPositiveSafeInteger(maxArtifacts)
    || !isPositiveSafeInteger(maxTotalOutputBytes)
    || artifacts.length === 0 || artifacts.length > maxArtifacts
    || artifacts.length > 32) {
    return { ok: false, error: 'invalid_artifact_manifest' };
  }

  const allowed = new Set(allowedVariants);
  const required = new Set(requiredVariants);
  if (allowed.size !== allowedVariants.length
    || required.size !== requiredVariants.length
    || [...required].some((variant) => !allowed.has(variant))) {
    return { ok: false, error: 'invalid_artifact_policy' };
  }

  const seen = new Set();
  let totalBytes = 0;
  const normalized = [];
  for (const artifact of artifacts) {
    const keys = [
      'variant', 'contentType', 'byteLength', 'sha256',
      'width', 'height', 'durationMs',
    ];
    if (!hasExactKeys(artifact, keys)
      || typeof artifact.variant !== 'string'
      || !VARIANT.test(artifact.variant)
      || !allowed.has(artifact.variant)
      || seen.has(artifact.variant)
      || typeof artifact.contentType !== 'string'
      || !OUTPUT_TYPES.has(artifact.contentType)
      || !isPositiveSafeInteger(artifact.byteLength)
      || !SHA256.test(artifact.sha256)
      || (artifact.width !== null && !isPositiveSafeInteger(artifact.width))
      || (artifact.height !== null && !isPositiveSafeInteger(artifact.height))
      || (artifact.durationMs !== null && !isPositiveSafeInteger(artifact.durationMs))) {
      return { ok: false, error: 'invalid_artifact_manifest' };
    }
    seen.add(artifact.variant);
    totalBytes += artifact.byteLength;
    if (!Number.isSafeInteger(totalBytes) || totalBytes > maxTotalOutputBytes) {
      return { ok: false, error: 'artifact_output_limit_exceeded' };
    }
    normalized.push({ ...artifact });
  }

  if ([...required].some((variant) => !seen.has(variant))) {
    return { ok: false, error: 'required_artifact_missing' };
  }
  return { ok: true, artifacts: normalized, totalBytes };
}
