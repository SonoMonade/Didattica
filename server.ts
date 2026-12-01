import express from 'express';
import { fileURLToPath } from 'url';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // API endpoint for generating accessible simplified educational sheet from image/text
  app.post('/api/generate-sheet', async (req, res) => {
    const { image, textInput, livello, materia } = req.body;
    
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY non configurata. Configura la chiave API nelle impostazioni.' });
    }

    const ai = new GoogleGenAI({ apiKey });

    const systemInstruction = `Sei un esperto docente di sostegno e logopedista specializzato in Comunicazione Aumentativa Alternativa (CAA) e didattica inclusiva per la scuola secondaria di primo grado (studenti 11-14 anni con DSA, BES, difficoltà di comprensione del testo, deficit di attenzione o lievi disabilità).
Il tuo compito è analizzare la pagina di un manuale scolastico (fornita come immagine o testo) e generare una scheda didattica altamente accessibile, strutturata secondo i principi di leggibilità e facilitazione cognitiva:
1. Linguaggio semplice, frasi brevi e coordinate.
2. Struttura divisa in blocchi logici chiari, ciascuno con un sottotitolo esplicativo, punti elenco brevi, un descrittore visivo e una domanda guida.
3. Una sezione di "mappa_mentale" strutturata con un nodo centrale, rami principali e sotto-nodi brevi.
4. Una sezione di "modalita_caa" con una sequenza di unità brevi e lineari. Per ogni unità, fai restituire a Gemini:
   - "testo_frase": frase essenziale e breve
   - "lemma_caa": termine singolo al singolare o all'infinito (es. "imperatore", "esercito", "legge")
   - "alternativa_lemma": sinonimo o concetto concreto alternativo
   - "contesto": 1-2 parole per chiarire il significato (es. "storia / sovrano")
5. Un glossario finale per spiegare i termini difficili o tecnici.

DEVI RESTITUIRE ESCLUSIVAMENTE UN OGGETTO JSON VALIDO che rispetti rigorosamente questo schema:
{
  "titolo_semplificato": "stringa",
  "materia_presunta": "stringa",
  "sintesi_iniziale": "stringa (2-3 righe di riassunto globale)",
  "blocchi_contenuto": [
    {
      "sottotitolo": "stringa",
      "testo_semplificato": ["frase 1", "frase 2", "..."],
      "descrittore_pittogramma": "1-3 parole chiave visive",
      "domanda_guida": "stringa"
    }
  ],
  "mappa_mentale": {
    "nodo_centrale": "stringa",
    "rami_principali": [
      {
        "titolo_ramo": "stringa",
        "sotto_nodi": ["stringa 1", "stringa 2"]
      }
    ]
  },
  "modalita_caa": [
    {
      "testo_frase": "stringa essenziale e lineare",
      "lemma_caa": "termine singolo",
      "alternativa_lemma": "sinonimo concreto",
      "contesto": "contesto breve"
    }
  ],
  "glossario_parole_difficili": [
    {
      "termine": "stringa",
      "spiegazione_semplice": "stringa",
      "esempio_pratico": "stringa"
    }
  ]
}
Non aggiungere markdown extra come \`\`\`json fuori dal blocco o commenti parlati: restituisci solo il JSON o un blocco JSON parsabile.`;

    const parts: any[] = [];
    
    if (image) {
      const matches = image.match(/^data:(.+);base64,(.+)$/);
      if (matches) {
        const mimeType = matches[1];
        const base64Data = matches[2];
        parts.push({
          inlineData: {
            mimeType: mimeType,
            data: base64Data
          }
        });
      }
    }

    const promptText = `Analizza questa pagina scolastica${materia ? ` di ${materia}` : ''}. Livello di semplificazione richiesto: ${livello || 'Base'}. ${textInput ? `Ulteriori indicazioni del docente: ${textInput}` : ''} Genera la scheda didattica accessibile in formato JSON strutturato esattamente come richiesto.`;
    parts.push({ text: promptText });

    let maxRetries = 3;
    let attempt = 0;
    let responseText = '';

    while (attempt < maxRetries) {
      attempt++;
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: [{ role: 'user', parts }],
          config: {
            systemInstruction,
            temperature: 0.2,
            responseMimeType: 'application/json'
          }
        });

        responseText = response.text || '';
        if (responseText) {
          break;
        }
      } catch (err: any) {
        console.warn(`Tentativo ${attempt} fallito:`, err?.message || err);
        if (attempt >= maxRetries) {
          return res.status(503).json({ 
            error: `Il servizio IA è temporaneamente sovraccarico o non disponibile (Errore 503). Riprova tra qualche istante.` 
          });
        }
        await new Promise(resolve => setTimeout(resolve, attempt * 1500));
      }
    }

    if (!responseText) {
      return res.status(500).json({ error: 'Nessuna risposta ricevuta dal modello IA.' });
    }

    let sheetData;
    try {
      const cleaned = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
      sheetData = JSON.parse(cleaned);
    } catch (parseErr) {
      console.error('JSON Parse Error:', responseText);
      return res.status(500).json({ error: 'Errore nel parsing della risposta JSON dell\'IA. Riprova la generazione.' });
    }

    return res.json(sheetData);
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const port = process.env.PORT || 3000;
  app.listen(Number(port), '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

startServer();
