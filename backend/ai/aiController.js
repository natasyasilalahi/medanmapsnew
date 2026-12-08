import { askMedanMapsAI } from "./aiService.js";

export async function chatWithAI(req, res) {
  try {
    const { message, history = [], mapContext = null } = req.body || {};
    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ success: false, message: "Pesan tidak boleh kosong." });
    }
    const result = await askMedanMapsAI({ message: message.trim(), history, mapContext });
    return res.json({ success: true, data: result });
  } catch (error) {
    console.error("MedanMaps AI error:", error.message);
    return res.status(500).json({ success: false, message: error.message || "AI gagal memproses pesan." });
  }
}
