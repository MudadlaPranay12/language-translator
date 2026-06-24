export const config = {
  get api() {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      console.warn("WARNING: Environment variable GEMINI_API_KEY is not defined. Full-stack fallback translation engines will be active.");
    }
    return {
      geminiApiKey: key,
    };
  }
};
