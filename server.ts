import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    })
  : null;

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "4mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      mode: ai ? "gemini+offline" : "offline-first",
      geminiConfigured: Boolean(ai),
      externalAiRequired: false,
    });
  });

  app.post("/api/ai/chat", async (req, res) => {
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: "GEMINI_API_KEY_NOT_CONFIGURED",
        message: "Gemini API key is not configured on the server.",
      });
      return;
    }

    const body = (req.body || {}) as {
      query?: unknown;
      context?: unknown;
      history?: Array<{ role?: string; text?: string }>;
      lang?: unknown;
      shopName?: unknown;
    };

    const query = typeof body.query === "string" ? body.query.trim() : "";
    if (!query) {
      res.status(400).json({ ok: false, error: "EMPTY_QUERY", message: "Query text is required." });
      return;
    }

    const lang = body.lang === "bn" ? "bn" : "en";
    const shopName = typeof body.shopName === "string" && body.shopName.trim()
      ? body.shopName.trim()
      : "AmishGhor IT";
    const context = typeof body.context === "string" ? body.context.slice(0, 24000) : "";

    const historyLines = Array.isArray(body.history)
      ? body.history
          .slice(-4)
          .filter((h) => h && typeof h.text === "string" && h.text.trim())
          .map((h) => `${h.role === "assistant" ? "Assistant" : "User"}: ${String(h.text).slice(0, 500)}`)
      : [];

    const systemInstruction = [
      `You are the embedded AI operations agent for ${shopName}, a Bangladeshi garment & boutique shop (Banani, Dhaka, currency BDT ৳).`,
      lang === "bn"
        ? "Respond clearly, concisely, and practically in natural Bengali (বাংলা), keeping garment SKUs, sizes, and BDT (৳) figures accurate."
        : "Respond clearly, concisely, and practically in English, keeping garment SKUs, sizes, and BDT (৳) figures accurate.",
      "STRICT GROUNDING RULE: Only cite SKUs, staff names, customers, suppliers, purchase orders, and numbers from the LIVE SHOP RECORDS below. Do not invent fake metrics or claim to have directly saved changes—state when user confirmation is required in the UI.",
      "BRANDING RULE: Never mention Gemini, Google, Helium, or any underlying AI model/provider name. Present yourself simply as the store's built-in smart assistant.",
      "FORMAT RULE: Write clean, plain, scannable responses using simple bullet points (• ) without raw markdown clutter.",
      context ? `\nLIVE SHOP RECORDS:\n${context}` : "",
      historyLines.length > 0 ? `\nRECENT CONVERSATION:\n${historyLines.join("\n")}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: query,
        system_instruction: systemInstruction,
        store: false,
      });

      const text = interaction.output_text?.trim();
      if (!text) {
        res.status(502).json({
          ok: false,
          error: "EMPTY_MODEL_OUTPUT",
          message: "Assistant returned an empty response.",
        });
        return;
      }

      res.json({
        ok: true,
        text,
        source: "assistant",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Assistant request failed.";
      res.status(500).json({
        ok: false,
        error: "UPSTREAM_ERROR",
        message,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `AmishGhor IT server listening on http://localhost:${PORT} (${ai ? "Gemini + offline-first" : "offline-first mode"})`
    );
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
