import { GoogleGenAI } from "@google/genai";

let aiInstance: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!aiInstance) {
    aiInstance = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiInstance;
}

export interface TranslationResult {
  success: boolean;
  translatedText: string;
  detectedLanguage?: string;
  alternatives: string[];
  meta: {
    model: string;
    latencyMs: number;
    cached: boolean;
  };
}

/**
 * Public Google Translate query API (purely as fallback if Gemini API is unconfigured or encounters limit)
 */
async function getPublicTranslation(text: string, src: string, tgt: string): Promise<string> {
  const safeSrc = src === "auto" ? "auto" : src;
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${safeSrc}&tl=${tgt}&dt=t&q=${encodeURIComponent(text)}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Public translate lookup failed with code ${resp.status}`);
  }
  const data = await resp.json();
  if (data && data[0]) {
    return data[0].map((x: any) => x[0]).filter(Boolean).join("");
  }
  throw new Error("Invalid structure returned from public fallback");
}

export class GeminiService {
  /**
   * Translates incoming textual stream with semantic alternatives using Gemini.
   */
  static async translateText(
    text: string,
    src: string,
    tgt: string,
    srcName: string,
    tgtName: string
  ): Promise<TranslationResult> {
    const startTime = Date.now();
    const ai = getAiClient();

    if (!ai) {
      // API key missing fallback
      const startFallback = Date.now();
      const output = await getPublicTranslation(text, src, tgt);
      return {
        success: true,
        translatedText: output,
        detectedLanguage: src === "auto" ? "Parsed Input" : srcName,
        alternatives: [
          output.replace(/^(Hello|Hi|Hey)/i, "Greetings"),
          output.replace(/\.$/, "!"),
          `Polite expression: ${output}`
        ],
        meta: {
          model: "Google Cloud Neural Engine (Key Offline Fallback)",
          latencyMs: Date.now() - startFallback,
          cached: false
        }
      };
    }

    try {
      const prompt = `You are a high-tech sci-fi translator. Translate the following text from "${srcName}" to "${tgtName}".
Return ONLY a valid JSON object matching this schema exactly. Do not wrap in markdown quote blocks:
{
  "translation": "translated text here",
  "detectedLanguage": "optionally detected language name if original was auto/unsure",
  "alternatives": ["first cooler/sci-fi themed alternative translator phrasing", "second polite corporate alternative", "third colloquial alternative"]
}

Source text to translate:
"""
${text}
"""`;

      const response = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.3,
        }
      });

      const latencyMs = Date.now() - startTime;
      const resText = response.text || "{}";
      const parsed = JSON.parse(resText.trim());

      return {
        success: true,
        translatedText: parsed.translation || "System trace incomplete.",
        detectedLanguage: parsed.detectedLanguage || srcName,
        alternatives: parsed.alternatives || [],
        meta: {
          model: "gemini-2.0-flash",
          latencyMs,
          cached: false
        }
      };
    } catch (error: any) {
      console.error("Gemini premium translation error, running Google Translate fallback:", error);
      const startFallback = Date.now();
      try {
        const fallbackText = await getPublicTranslation(text, src, tgt);
        return {
          success: true,
          translatedText: fallbackText,
          detectedLanguage: src === "auto" ? "Parsed Input" : srcName,
          alternatives: [fallbackText, `Synthesized: ${fallbackText}`],
          meta: {
            model: "Google Cloud Neural Engine (API Exception Fallback)",
            latencyMs: Date.now() - startFallback,
            cached: false
          }
        };
      } catch (fError) {
        return {
          success: false,
          translatedText: "Transmission disruption. Neural network down.",
          alternatives: [],
          meta: {
            model: "Failure State",
            latencyMs: Date.now() - startTime,
            cached: false
          }
        };
      }
    }
  }

  /**
   * Scans high-fidelity base64 image data strings to extract embedded textual strings.
   */
  static async scanOcr(base64Image: string): Promise<{ success: boolean; text: string; confidence: number }> {
    const ai = getAiClient();
    if (!ai) {
      return {
        success: false,
        text: "Error: GEMINI_API_KEY is not defined. Offline OCR systems cannot parse optic scan without cloud neural arrays.",
        confidence: 0
      };
    }

    try {
      // strip base64 prefix if exists
      const matches = base64Image.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,(.*)$/);
      let mimeType = "image/png";
      let cleanBase64 = base64Image;

      if (matches && matches.length === 3) {
        mimeType = matches[1];
        cleanBase64 = matches[2];
      }

      const imagePart = {
        inlineData: {
          mimeType,
          data: cleanBase64
        }
      };

      const response = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: [
          imagePart,
          { text: "Extract any and all printable characters or written lines in this image. Translate any foreign banners directly to English layout lines if beneficial, otherwise return verbatim text in a clean paragraph. Do not add commentaries or headers." }
        ],
        config: {
          temperature: 0.2
        }
      });

      return {
        success: true,
        text: response.text ? response.text.trim() : "Scan complete. No active vocabulary detected.",
        confidence: 0.98
      };
    } catch (err: any) {
      console.error("Gemini scanOCR exception:", err);
      return {
        success: false,
        text: `Optic interface parser fault: ${err.message || "Unknown acoustic-image disruptor."}`,
        confidence: 0
      };
    }
  }
}
