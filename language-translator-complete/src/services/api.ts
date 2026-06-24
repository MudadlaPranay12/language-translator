/**
 * Standardized scientific API communication client
 */

export interface LoggedApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  latencyMs: number;
  model: string;
}

export interface TranslationPayload {
  text: string;
  src: string;
  tgt: string;
  srcName: string;
  tgtName: string;
}

export interface TranslationData {
  translatedText: string;
  detectedLanguage?: string;
  alternatives: string[];
}

export class ApiService {
  /**
   * Dispatches text translation to full-stack backend
   */
  static async translate(payload: TranslationPayload, abortSignal?: AbortSignal): Promise<LoggedApiResponse<TranslationData>> {
    const start = Date.now();
    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: abortSignal
      });

      const body = await response.json();
      const latencyMs = Date.now() - start;

      if (!response.ok || !body.success) {
        return {
          success: false,
          error: body.error || `Quantum server rejected transmission (code ${response.status})`,
          latencyMs,
          model: body.meta?.model || "Fault Diagnostic Node"
        };
      }

      return {
        success: true,
        data: {
          translatedText: body.translatedText,
          detectedLanguage: body.detectedLanguage,
          alternatives: body.alternatives || []
        },
        latencyMs: body.meta?.latencyMs || latencyMs,
        model: body.meta?.model || "gemini-2.0-flash"
      };
    } catch (e: any) {
      const latencyMs = Date.now() - start;
      if (e.name === "AbortError") {
        return {
          success: false,
          error: "Transmission cancelled by interface sequence.",
          latencyMs,
          model: "Aborted Client Request"
        };
      }
      return {
        success: false,
        error: e.message || "Celestial transceiver interface lookup failure.",
        latencyMs,
        model: "Client Transport Node"
      };
    }
  }

  /**
   * Dispatches optic camera stream base64 images to OCR parser backend
   */
  static async scanOcr(base64Image: string): Promise<LoggedApiResponse<{ text: string; confidence: number }>> {
    const start = Date.now();
    try {
      const response = await fetch("/api/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: base64Image })
      });

      const body = await response.json();
      const latencyMs = Date.now() - start;

      if (!response.ok || !body.success) {
        return {
          success: false,
          error: body.error || `Optic parse array rejected image (code ${response.status})`,
          latencyMs,
          model: body.meta?.model || "Fault Diagnostic Node"
        };
      }

      return {
        success: true,
        data: {
          text: body.text,
          confidence: body.confidence || 0.95
        },
        latencyMs: body.meta?.latencyMs || latencyMs,
        model: body.meta?.model || "gemini-2.0-flash"
      };
    } catch (e: any) {
      return {
        success: false,
        error: e.message || "Optic array binary payload transmission failure.",
        latencyMs: Date.now() - start,
        model: "Client Transport Node"
      };
    }
  }
}
