/**
 * Scanner & OCR security validation rules and rate-limiting helper.
 */

const MAX_PAYLOAD_LENGTH = 14 * 1024 * 1024; // ~10MB raw binary image in Base64
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface RateLimitRecord {
  count: number;
  resetAt: number;
}

const rateLimitMap = new Map<string, RateLimitRecord>();

export function checkRateLimit(
  ipOrKey: string,
  maxRequests = 20,
  windowMs = 10 * 60 * 1000
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const record = rateLimitMap.get(ipOrKey);

  if (!record || now > record.resetAt) {
    rateLimitMap.set(ipOrKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (record.count >= maxRequests) {
    return { allowed: false, retryAfterSeconds: Math.ceil((record.resetAt - now) / 1000) };
  }

  record.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function validateImagePayload(imageBase64: unknown): {
  valid: boolean;
  error?: string;
  mimeType?: string;
  base64Data?: string;
} {
  if (!imageBase64 || typeof imageBase64 !== 'string') {
    return { valid: false, error: 'Please provide a valid image of the attendance register.' };
  }

  if (imageBase64.length > MAX_PAYLOAD_LENGTH) {
    return {
      valid: false,
      error: 'Image file size is too large (max 10MB). Please compress or take a closer photo.',
    };
  }

  if (imageBase64.startsWith('data:') && !/^data:[^;]+;base64,/.test(imageBase64)) {
    return {
      valid: false,
      error: 'Image data must be base64-encoded JPEG, PNG, or WebP.',
    };
  }

  const mimeMatch = imageBase64.match(/^data:([^;]+);base64,/);
  const mimeType = mimeMatch ? mimeMatch[1].toLowerCase() : 'image/jpeg';

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return {
      valid: false,
      error: 'Unsupported image format. Please upload JPEG, PNG, or WebP images.',
    };
  }

  const base64Data = imageBase64.replace(/^data:[^;]+;base64,/, '');
  if (base64Data.length < 50) {
    return { valid: false, error: 'Corrupted or incomplete image data.' };
  }

  return { valid: true, mimeType, base64Data };
}
