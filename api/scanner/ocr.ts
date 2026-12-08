import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI, Type } from '@google/genai';
import { checkRateLimit, validateImagePayload } from '../../src/utils/scannerValidator';

let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  // Security Headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  try {
    // 1. Rate limiting by IP
    const clientIp =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown-client';

    const rateCheck = checkRateLimit(clientIp, 25, 10 * 60 * 1000);
    if (!rateCheck.allowed) {
      res.setHeader('Retry-After', rateCheck.retryAfterSeconds);
      return res.status(429).json({
        success: false,
        error: `Too many requests. Please wait ${rateCheck.retryAfterSeconds} seconds before scanning again.`,
      });
    }

    // 2. Input validation
    const { imageBase64 } = req.body || {};
    const validation = validateImagePayload(imageBase64);
    if (!validation.valid || !validation.mimeType || !validation.base64Data) {
      return res.status(400).json({
        success: false,
        error: validation.error || 'Please provide a valid image of the attendance register.',
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        success: false,
        error: 'OCR Vision service is not configured on this server (missing GEMINI_API_KEY).',
      });
    }

    const ai = getGeminiClient();

    const prompt = `
You are an expert classroom document and attendance register OCR extraction assistant.
Analyze this photo of a student register, class roster sheet, or notebook list.
Carefully extract all student roll numbers and names.
- Clean up the student names into proper Title Case (e.g. "Aarav Sharma").
- Provide 2-digit roll numbers when applicable (e.g. "01", "02").
- If remarks or notes are written next to a student (e.g. "Abs", "Late", "New"), put them in the notes field.
- If no students are identifiable in the image, return an empty array for students.
`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: validation.mimeType,
              data: validation.base64Data,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            students: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  rollNumber: {
                    type: Type.STRING,
                    description: 'Student roll number or sequence index, e.g. "01"',
                  },
                  name: {
                    type: Type.STRING,
                    description: 'Full student name',
                  },
                  notes: {
                    type: Type.STRING,
                    description: 'Any remarks or notes visible next to student entry',
                  },
                },
                required: ['rollNumber', 'name'],
              },
            },
          },
          required: ['students'],
        },
      },
    });

    const responseText = response.text || '{"students":[]}';
    let parsed: { students?: Array<{ rollNumber: string; name: string; notes?: string }> } = {};

    try {
      parsed = JSON.parse(responseText);
    } catch {
      parsed = { students: [] };
    }

    const students = Array.isArray(parsed.students) ? parsed.students : [];

    return res.status(200).json({
      success: true,
      provider: 'Gemini Vision OCR',
      students,
      detectedStudents: students,
      detectedCount: students.length,
    });
  } catch (err: any) {
    const status = Number(err?.status || err?.code || 0);
    const msg = String(err?.message || '');
    console.error('Serverless OCR error caught:', status || 'unknown', msg);

    if (status === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
      return res.status(502).json({
        success: false,
        error: 'Gemini Vision API key is invalid or lacks permission. Please verify your API key in Settings > Secrets.',
      });
    }
    if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
      return res.status(429).json({
        success: false,
        error: 'Vision AI quota temporarily exceeded. Please wait a moment and try again.',
      });
    }
    if (status === 404 || msg.includes('NOT_FOUND')) {
      return res.status(502).json({
        success: false,
        error: 'Configured Vision AI model is unavailable on the upstream API.',
      });
    }

    return res.status(500).json({
      success: false,
      error: 'Failed to process document with Vision AI. Please ensure the register image is clearly legible and try again.',
    });
  }
}
