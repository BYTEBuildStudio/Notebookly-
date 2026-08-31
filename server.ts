import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '25mb' }));

// Lazy initializer for Gemini client to safely handle missing or runtime keys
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

// ----------------------------------------------------
// API HEALTH CHECK
// ----------------------------------------------------
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Notebookly Server',
    timestamp: new Date().toISOString(),
  });
});

// ----------------------------------------------------
// SMART REGISTER OCR SCANNER (Gemini 3.7 Flash Vision)
// ----------------------------------------------------
app.post('/api/scanner/ocr', async (req, res) => {
  try {
    const { imageBase64 } = req.body;

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Please provide a valid base64 image of the attendance register.',
      });
    }

    const ai = getGeminiClient();

    // Parse mime type and clean base64 data
    const mimeMatch = imageBase64.match(/^data:([^;]+);base64,/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const base64Data = imageBase64.replace(/^data:[^;]+;base64,/, '');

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
      model: 'gemini-3.7-flash',
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            { text: prompt },
          ],
        },
      ],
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

    return res.json({
      success: true,
      provider: 'Gemini 3.7 Flash Vision',
      students,
      detectedStudents: students,
      detectedCount: students.length,
    });
  } catch (err: any) {
    console.error('OCR Extraction error:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to process document with Vision AI.',
    });
  }
});

// ----------------------------------------------------
// FRONTEND SERVING (Vite dev middleware vs Production dist)
// ----------------------------------------------------
async function startServer() {
  if (process.env.NODE_ENV === 'production' || fs.existsSync(path.join(__dirname, 'dist', 'index.html'))) {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Notebookly server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

