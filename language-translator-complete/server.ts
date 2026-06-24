import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { translateRouter } from "./server/routes/translate.route.js";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware parsed at root level
  app.use(express.json({ limit: "15mb" }));
  app.use(express.urlencoded({ extended: true, limit: "15mb" }));

  // Print startup telemetry log trace
  console.log("---------------------------------------------------------");
  console.log(`[CORE STATUS] Initiating Quantum Translation Backend...`);
  console.log(`[CORE STATUS] Host Port Target: ${PORT}`);

  // Mounting backend API router
  app.use("/api", translateRouter);

  // High-fidelity health diagnostics endpoint
  app.get("/api/health", (req, res) => {
    res.json({
      status: "ONLINE",
      version: "4.12",
      uptimeSecs: process.uptime(),
      quantumMatrixActive: true,
      voicesLoaded: typeof window !== "undefined" && !!window.speechSynthesis
    });
  });

  // Integration of Vite development middleware / Static client server config
  if (process.env.NODE_ENV !== "production") {
    console.log(`[ENVIRONMENT] Running under DEVELOPMENT matrix. Launching Vite engine...`);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log(`[ENVIRONMENT] Running under PRODUCTION deployment matrix.`);
    const distPath = path.join(process.cwd(), "dist");
    
    // Serve static client bundles
    app.use(express.static(distPath));
    
    // SPA fallback handling
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[CORE SYSTEM] Server successfully operational at http://localhost:${PORT}`);
    console.log("---------------------------------------------------------");
  });
}

startServer().catch((error) => {
  console.error("[CORE ERROR] Fatal exception during server startup:", error);
});
