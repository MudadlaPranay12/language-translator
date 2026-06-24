import { Request, Response } from "express";
import { GeminiService, TranslationResult } from "../services/gemini.service.js";

// Multi-tier in-memory translation cache to avoid duplicate API fees and optimize speed
const translationCache = new Map<string, { value: TranslationResult; expiresAt: number }>();
const CACHE_TTL_MS = 600 * 1000; // 10 minutes cache duration

// Rate limiting state database configuration
interface RateLimitBucket {
  count: number;
  resetTime: number;
}
const rateLimits = new Map<string, RateLimitBucket>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_MINUTE = 40; // High enough for dynamic user dialogues, low enough to defend API metrics

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  let bucket = rateLimits.get(ip);

  if (!bucket || now > bucket.resetTime) {
    bucket = {
      count: 0,
      resetTime: now + RATE_LIMIT_WINDOW_MS
    };
  }

  bucket.count++;
  rateLimits.set(ip, bucket);

  return bucket.count <= MAX_REQUESTS_PER_MINUTE;
}

export class TranslateController {
  /**
   * Post controller to handle natural translation sequences
   */
  static async translate(req: Request, res: Response): Promise<void> {
    const start = Date.now();
    const clientIp = req.ip || "unknown-agent";

    // 1. Rate Limiting verification
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        success: false,
        error: "Extreme transmission request density detected. Quantum buffer thermal shutdown in progress. Try again in 60 seconds.",
        meta: { model: "Rate Limiter", latencyMs: Date.now() - start, cached: false }
      });
      return;
    }

    const { text, src, tgt, srcName, tgtName } = req.body;

    if (!text || typeof text !== "string" || !text.trim()) {
      res.status(400).json({
        success: false,
        error: "Missing linguistic coordinate packet. Text must be provided.",
        meta: { model: "Validator", latencyMs: Date.now() - start, cached: false }
      });
      return;
    }

    const safeText = text.trim();
    const safeSrc = (src || "auto").trim().toLowerCase();
    const safeTgt = (tgt || "en").trim().toLowerCase();
    const safeSrcName = (srcName || "Auto-Detect").trim();
    const safeTgtName = (tgtName || "English").trim();

    // 2. Cache query
    const cacheKey = `${safeText}::${safeSrc}::${safeTgt}`;
    const cachedItem = translationCache.get(cacheKey);

    if (cachedItem && Date.now() < cachedItem.expiresAt) {
      const refreshedMeta = {
        ...cachedItem.value.meta,
        cached: true,
        latencyMs: Date.now() - start
      };
      res.json({
        ...cachedItem.value,
        meta: refreshedMeta
      });
      return;
    }

    // 3. Initiate lookup
    try {
      const result = await GeminiService.translateText(
        safeText,
        safeSrc,
        safeTgt,
        safeSrcName,
        safeTgtName
      );

      // Save to cache on successful results
      if (result.success) {
        translationCache.set(cacheKey, {
          value: result,
          expiresAt: Date.now() + CACHE_TTL_MS
        });
      }

      const totalLatency = Date.now() - start;
      res.json({
        ...result,
        meta: {
          ...result.meta,
          latencyMs: totalLatency
        }
      });
    } catch (e: any) {
      console.error("Translation controller fault:", e);
      res.status(500).json({
        success: false,
        error: e.message || "Celestial receiver array translation failure.",
        meta: { model: "Translator System Controller", latencyMs: Date.now() - start, cached: false }
      });
    }
  }

  /**
   * Post controller to handle image-to-text scanner uploads
   */
  static async scanOcr(req: Request, res: Response): Promise<void> {
    const start = Date.now();
    const clientIp = req.ip || "unknown-agent";

    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        success: false,
        error: "Optical receptor array rate limit exceeded. Lower upload density requested.",
        meta: { model: "Rate Limiter", latencyMs: Date.now() - start, cached: false }
      });
      return;
    }

    const { image } = req.body;
    if (!image || typeof image !== "string") {
      res.status(400).json({
        success: false,
        error: "Image matrix binary stream packet missing.",
        meta: { model: "Validator", latencyMs: Date.now() - start, cached: false }
      });
      return;
    }

    try {
      const result = await GeminiService.scanOcr(image);
      res.json({
        success: result.success,
        text: result.text,
        confidence: result.confidence,
        meta: {
          model: "gemini-2.0-flash",
          latencyMs: Date.now() - start
        }
      });
    } catch (e: any) {
      res.status(500).json({
        success: false,
        error: e.message || "Linguistic optic signal analyzer failed.",
        meta: { model: "OCR Controller System", latencyMs: Date.now() - start }
      });
    }
  }
}
