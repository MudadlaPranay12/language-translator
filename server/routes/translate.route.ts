import express, { Router } from "express";
import { TranslateController } from "../controllers/translate.controller.js";

const router = Router();

// Configure parse limit for large base64 camera scans
router.use(express.json({ limit: "15mb" }));

// Translation endpoint route mapping
router.post("/translate", TranslateController.translate);

// OCR image-to-text optic scan route mapping
router.post("/ocr", TranslateController.scanOcr);

export { router as translateRouter };
