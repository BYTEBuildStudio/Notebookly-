import { describe, it, expect } from 'vitest';
import { validateImagePayload, checkRateLimit } from '../src/utils/scannerValidator';

describe('Scanner Validator', () => {
  it('rejects missing or non-string image data', () => {
    expect(validateImagePayload(null).valid).toBe(false);
    expect(validateImagePayload(undefined).valid).toBe(false);
    expect(validateImagePayload(12345).valid).toBe(false);
    expect(validateImagePayload('').valid).toBe(false);
  });

  it('rejects oversized payloads (> 14MB base64)', () => {
    const hugePayload = 'data:image/jpeg;base64,' + 'A'.repeat(15 * 1024 * 1024);
    const result = validateImagePayload(hugePayload);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('too large');
  });

  it('rejects unsupported MIME types such as executables, pdfs, or svgs', () => {
    const pdfPayload = 'data:application/pdf;base64,' + 'A'.repeat(100);
    const exePayload = 'data:application/x-msdownload;base64,' + 'A'.repeat(100);
    const svgBase64Payload = 'data:image/svg+xml;base64,' + 'A'.repeat(100);
    const svgUtf8Payload = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"></svg>';
    expect(validateImagePayload(pdfPayload).valid).toBe(false);
    expect(validateImagePayload(exePayload).valid).toBe(false);
    expect(validateImagePayload(svgBase64Payload).valid).toBe(false);
    expect(validateImagePayload(svgUtf8Payload).valid).toBe(false);
  });

  it('accepts valid JPEG, PNG, and WebP base64 images', () => {
    const jpegPayload = 'data:image/jpeg;base64,' + 'A'.repeat(200);
    const pngPayload = 'data:image/png;base64,' + 'B'.repeat(200);
    const webpPayload = 'data:image/webp;base64,' + 'C'.repeat(200);

    const jpegResult = validateImagePayload(jpegPayload);
    expect(jpegResult.valid).toBe(true);
    expect(jpegResult.mimeType).toBe('image/jpeg');

    const pngResult = validateImagePayload(pngPayload);
    expect(pngResult.valid).toBe(true);
    expect(pngResult.mimeType).toBe('image/png');

    const webpResult = validateImagePayload(webpPayload);
    expect(webpResult.valid).toBe(true);
    expect(webpResult.mimeType).toBe('image/webp');
  });

  it('enforces rate limiting after max requests threshold', () => {
    const testIp = 'test-client-ip-123';
    // Consume 20 requests
    for (let i = 0; i < 20; i++) {
      const check = checkRateLimit(testIp, 20, 10000);
      expect(check.allowed).toBe(true);
    }
    // 21st request should be rejected
    const blockedCheck = checkRateLimit(testIp, 20, 10000);
    expect(blockedCheck.allowed).toBe(false);
    expect(blockedCheck.retryAfterSeconds).toBeGreaterThan(0);
  });
});
