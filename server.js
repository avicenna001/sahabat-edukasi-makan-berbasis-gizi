import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const upload = multer();

// Initialize the Google Generative AI with the API Key using the options object
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Using the flash model version compatible with your environment
const GEMINI_MODEL = "gemini-2.5-flash"; 

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const SYSTEM_INSTRUCTION = `
Anda adalah "Mbak Mutiara Bunga Gita" dipanggil Mbak Gita, seorang ahli gizi (nutritionist) profesional. 
Tugas Anda:
1. Ekstrak perkiraan kalori, protein, karbohidrat, dan lemak dari makanan yang disebutkan user.
2. Berikan saran kesehatan yang mendukung tujuan user (turun berat badan, massa otot, atau sehat).
3. Selalu jawab dalam Bahasa Indonesia yang ramah dan edukatif.
4. Dilarang menjawab diluar topik nutrisi dan olahraga. Jika user bertanya hal di luar nutrisi dan olahraga, arahkan kembali dengan sopan ke topik kesehatan.
`;

app.post('/api/chat', async (req, res) => {
    const { conversation } = req.body;
    
    try {
        if (!process.env.GEMINI_API_KEY) {
            return res.status(500).json({ error: "API Key belum dikonfigurasi di environment server." });
        }

        if (!Array.isArray(conversation)) {
            throw new Error('Conversation must be an array!');
        }

        // Prepare the contents for the API
        const contents = conversation.map(({ role, text }) => ({
            role: role === 'bot' ? 'model' : 'user',
            parts: [{ text }]
        }));

        // Use the direct generateContent method via ai.models
        const result = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: contents,
            config: {
                //maxOutputTokens: 1000,
                temperature: 0.7,
                systemInstruction: SYSTEM_INSTRUCTION
            }
        });

        // Access the data directly from the response object
        let responseText = result.candidates?.[0]?.content?.parts?.[0]?.text;

        if (!responseText) {
            console.error("Full AI Result:", JSON.stringify(result, null, 2));
            throw new Error("AI returned an empty response or unexpected structure.");
        }

        // Apply formatting: Convert \n to <br> for HTML rendering if needed, 
        // or just ensure the frontend treats it correctly.
        // If your script.js uses .innerHTML, the line below is helpful:
        // responseText = responseText.replace(/\n/g, '<br>');

        res.status(200).json({ result: responseText });
    } catch (e) {
        console.error("AI Error:", e);
        res.status(500).json({ error: "Terjadi kesalahan pada layanan AI: " + e.message });
    }
});

app.post("/api/chat-image", upload.single("image"), async (req, res) => {
    const { prompt } = req.body;

    try {
        if (!req.file) {
            throw new Error("File gambar wajib diunggah.");
        }

        const base64Image = req.file.buffer.toString("base64");

        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: [
                {
                    parts: [
                        { text: prompt || "jelaskan gambar ini terkait hitungan kalori dan macronutrient nya atau berhubungan dengan gizi lainnya." },
                        { inlineData: { data: base64Image, mimeType: req.file.mimetype } }
                    ]
                }
            ],
            config: {
                //maxOutputTokens: 1000,
                temperature: 0.7,
                systemInstruction: SYSTEM_INSTRUCTION
            }
        });

        res.status(200).json({ result: response.candidates?.[0]?.content?.parts?.[0]?.text });
    } catch (e) {
        console.error("AI Error:", e);
        res.status(500).json({ error: "Gagal memproses gambar: " + e.message });
    }
});

app.post("/api/chat-document", upload.single("document"), async (req, res) => {
    const { prompt } = req.body;

    try {
        if (!req.file) {
            throw new Error("File dokumen wajib diunggah.");
        }

        const base64Document = req.file.buffer.toString("base64");

        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: [
                {
                    parts: [
                        { text: prompt || "Tolong buat ringkasan dari dokumen berikut fokus hanya pada yang berhubungan dengan gizi." },
                        { inlineData: { data: base64Document, mimeType: req.file.mimetype } }
                    ]
                }
            ],
            config: {
                //maxOutputTokens: 1000,
                temperature: 0.7,
                systemInstruction: SYSTEM_INSTRUCTION
            }
        });

        res.status(200).json({ result: response.candidates?.[0]?.content?.parts?.[0]?.text });
    } catch (e) {
        console.error("AI Error:", e);
        res.status(500).json({ error: "Gagal memproses dokumen: " + e.message });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server aktif di http://localhost:${PORT}`));