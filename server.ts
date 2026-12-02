import express from 'express';
import { fileURLToPath } from 'url';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === 'production';

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

const SYSTEM_INSTRUCTION = `Sei un esperto docente di sostegno e logopedista specializzato in Comunicazione Aumentativa Alternativa (CAA) e didattica inclusiva per la scuola secondaria di primo grado (studenti 11-14 anni con DSA, BES, difficoltà di comprensione del testo, deficit di attenzione o lievi disabilità).
Il tuo compito è analizzare la pagina di un manuale scolastico (fornita come immagine o testo) e generare una scheda didattica altamente accessibile, strutturata secondo i principi di leggibilità e facilitazione cognitiva:
1. Linguaggio semplice, frasi brevi e coordinate.
2. Struttura divisa in blocchi logici chiari, ciascuno con un sottotitolo esplicativo, punti elenco brevi, un descrittore visivo e una domanda guida.
3. Una sezione di "mappa_mentale" strutturata con un nodo centrale, rami principali e sotto-nodi brevi.
4. Una sezione di "modalita_caa" con una sequenza di unità brevi e lineari. Per ogni unità, restituisci:
   - "testo_frase": frase essenziale e breve
   - "lemma_caa": termine singolo al singolare o all'infinito (es. "imperatore", "esercito", "legge")
   - "alternativa_lemma": sinonimo o concetto concreto alternativo
   - "contesto": 1-2 parole per chiarire il significato (es. "storia / sovrano")
5. Un glossario finale per spiegare i termini difficili o tecnici.`;

const SHEET_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    titolo_semplificato: { type: Type.STRING },
    materia_presunta: { type: Type.STRING },
    sintesi_iniziale: { type: Type.STRING },
    blocchi_contenuto: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          sottotitolo: { type: Type.STRING },
          testo_semplificato: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          descrittore_pittogramma: { type: Type.STRING },
          domanda_guida: { type: Type.STRING },
        },
        required: ['sottotitolo', 'testo_semplificato', 'descrittore_pittogramma', 'domanda_guida'],
      },
    },
    mappa_mentale: {
      type: Type.OBJECT,
      properties: {
        nodo_centrale: { type: Type.STRING },
        rami_principali: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              titolo_ramo: { type: Type.STRING },
              sotto_nodi: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['titolo_ramo', 'sotto_nodi'],
          },
        },
      },
      required: ['nodo_centrale', 'rami_principali'],
    },
    modalita_caa: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          testo_frase: { type: Type.STRING },
          lemma_caa: { type: Type.STRING },
          alternativa_lemma: { type: Type.STRING },
          contesto: { type: Type.STRING },
        },
        required: ['testo_frase', 'lemma_caa', 'alternativa_lemma', 'contesto'],
      },
    },
    glossario_parole_difficili: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          termine: { type: Type.STRING },
          spiegazione_semplice: { type: Type.STRING },
          esempio_pratico: { type: Type.STRING },
        },
        required: ['termine', 'spiegazione_semplice', 'esempio_pratico'],
      },
    },
  },
  required: [
    'titolo_semplificato',
    'materia_presunta',
    'sintesi_iniziale',
    'blocchi_contenuto',
    'mappa_mentale',
    'modalita_caa',
    'glossario_parole_difficili',
  ],
};

function isTransientError(err: any): boolean {
  const status = err?.status ?? err?.code;
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = String(err?.message || '').toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('timeout') ||
    msg.includes('econnreset') ||
    msg.includes('fetch failed')
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.post('/api/generate-sheet', async (req, res) => {
    const { image, textInput, livello, materia } = req.body ?? {};

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error: 'Servizio IA non configurato sul server. Verifica la chiave API in Settings > Secrets.',
      });
    }

    const safeMateria = typeof materia === 'string' ? materia.trim() : '';
    const safeLivello = typeof livello === 'string' && livello.trim() ? livello.trim() : 'Base';
    const safeTextInput = typeof textInput === 'string' ? textInput.trim() : '';

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

    if (typeof image === 'string' && image.length > 0) {
      const matches = image.match(/^data:([^;]+);base64,(.+)$/);
      if (matches) {
        parts.push({
          inlineData: {
            mimeType: matches[1],
            data: matches[2],
          },
        });
      }
    }

    const promptText = `Analizza questa pagina scolastica${safeMateria ? ` di ${safeMateria}` : ''}. Livello di semplificazione richiesto: ${safeLivello}.${safeTextInput ? ` Ulteriori indicazioni del docente: ${safeTextInput}` : ''} Genera la scheda didattica accessibile in formato JSON strutturato esattamente come richiesto.`;
    parts.push({ text: promptText });

    const maxRetries = 3;
    let attempt = 0;
    let responseText = '';

    while (attempt < maxRetries) {
      attempt++;
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [{ role: 'user', parts }],
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: SHEET_RESPONSE_SCHEMA,
          },
        });

        responseText = response.text ?? '';
        if (responseText) {
          break;
        }
      } catch (err: any) {
        console.warn(`Tentativo ${attempt} fallito:`, err?.message || err);
        const transient = isTransientError(err);
        if (!transient || attempt >= maxRetries) {
          const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600
            ? err.status
            : transient
              ? 503
              : 500;
          const message = transient
            ? 'Il servizio IA è temporaneamente sovraccarico o non disponibile (Errore 503). Riprova tra qualche istante.'
            : err?.message || 'Errore durante la generazione della scheda.';
          return res.status(status).json({ error: message });
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
      }
    }

    if (!responseText) {
      return res.status(500).json({ error: 'Nessuna risposta ricevuta dal modello IA.' });
    }

    try {
      const cleaned = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
      const sheetData = JSON.parse(cleaned);
      return res.json(sheetData);
    } catch (parseErr) {
      console.error('JSON Parse Error:', responseText);
      return res.status(500).json({
        error: "Errore nel parsing della risposta JSON dell'IA. Riprova la generazione.",
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = process.env.PORT || 3000;
  app.listen(Number(port), '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

startServer();
