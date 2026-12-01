/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, Upload, Sparkles, Printer, Sliders, Eye, EyeOff, 
  Plus, Trash2, Edit3, Check, RefreshCw, BookOpen, Layers, 
  HelpCircle, AlertCircle, Bookmark, Copy, Download, Network, MessageSquare, ExternalLink, Image as ImageIcon, Search, Key, Settings
} from 'lucide-react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { GoogleGenAI } from '@google/genai';

interface ContentBlock {
  sottotitolo: string;
  testo_semplificato: string[];
  descrittore_pittogramma: string;
  domanda_guida: string;
}

interface MindMapBranch {
  titolo_ramo: string;
  sotto_nodi: string[];
}

interface MindMap {
  nodo_centrale: string;
  rami_principali: MindMapBranch[];
}

interface CaaSentence {
  testo_frase: string;
  lemma_caa: string;
  alternativa_lemma: string;
  contesto: string;
}

interface GlossaryItem {
  termine: string;
  spiegazione_semplice: string;
  esempio_pratico: string;
}

interface EducationalSheet {
  titolo_semplificato: string;
  materia_presunta: string;
  sintesi_iniziale: string;
  blocchi_contenuto: ContentBlock[];
  mappa_mentale: MindMap;
  modalita_caa: CaaSentence[];
  glossario_parole_difficili: GlossaryItem[];
}

const SAMPLE_SHEETS: Record<string, EducationalSheet> = {
  storia: {
    titolo_semplificato: "Le riforme di Diocleziano e la tetrarchia",
    materia_presunta: "Storia",
    sintesi_iniziale: "Questa pagina spiega come l'imperatore Diocleziano riforma l'Impero romano nel 284-293 per risollevarlo dalla crisi.",
    blocchi_contenuto: [
      {
        sottotitolo: "Diocleziano imperatore",
        testo_semplificato: ["Nel 284 l'esercito nomina Diocleziano nuovo imperatore."],
        descrittore_pittogramma: "imperatore corona",
        domanda_guida: "In che anno diventa imperatore?"
      }
    ],
    mappa_mentale: {
      nodo_centrale: "Riforme di Diocleziano",
      rami_principali: [
        {
          titolo_ramo: "Crisi",
          sotto_nodi: ["Problemi economici", "Barbari"]
        }
      ]
    },
    modalita_caa: [
      {
        testo_frase: "Nel 284 Diocleziano diventa imperatore romano.",
        lemma_caa: "imperatore",
        alternativa_lemma: "sovrano",
        contesto: "storia / carica"
      },
      {
        testo_frase: "L'Impero romano affronta una grave crisi.",
        lemma_caa: "crisi",
        alternativa_lemma: "problema",
        contesto: "stato / economia"
      },
      {
        testo_frase: "Diocleziano divide l'Impero in quattro parti.",
        lemma_caa: "dividere",
        alternativa_lemma: "mappa",
        contesto: "territorio"
      },
      {
        testo_frase: "Quattro capi governano insieme (tetrarchia).",
        lemma_caa: "governare",
        alternativa_lemma: "capo",
        contesto: "politica"
      }
    ],
    glossario_parole_difficili: [
      {
        termine: "Tetrarchia",
        spiegazione_semplice: "Governo di quattro persone.",
        esempio_pratico: "Due augusti e due cesari."
      }
    ]
  },
  scienze: {
    titolo_semplificato: "Il ciclo dell'acqua sulla Terra",
    materia_presunta: "Scienze",
    sintesi_iniziale: "L'acqua compie un viaggio continuo tra il mare, il cielo e la terra.",
    blocchi_contenuto: [
      {
        sottotitolo: "L'evaporazione",
        testo_semplificato: ["Il Sole riscalda l'acqua del mare."],
        descrittore_pittogramma: "sole acqua",
        domanda_guida: "Cosa fa evaporare l'acqua?"
      }
    ],
    mappa_mentale: {
      nodo_centrale: "Il Ciclo dell'Acqua",
      rami_principali: [
        {
          titolo_ramo: "Evaporazione",
          sotto_nodi: ["Sole scalda", "Vapore sale"]
        }
      ]
    },
    modalita_caa: [
      {
        testo_frase: "Il Sole riscalda l'acqua del mare.",
        lemma_caa: "sole",
        alternativa_lemma: "calore",
        contesto: "stella / cielo"
      },
      {
        testo_frase: "L'acqua sale in cielo come vapore.",
        lemma_caa: "acqua",
        alternativa_lemma: "mare",
        contesto: "liquido"
      },
      {
        testo_frase: "Il vapore forma le nuvole nel cielo.",
        lemma_caa: "nuvola",
        alternativa_lemma: "cielo",
        contesto: "atmosfera"
      },
      {
        testo_frase: "La pioggia bagna la terra e i campi.",
        lemma_caa: "pioggia",
        alternativa_lemma: "acqua",
        contesto: "meteo"
      }
    ],
    glossario_parole_difficili: [
      {
        termine: "Evaporazione",
        spiegazione_semplice: "Passaggio dell'acqua da liquido a gas.",
        esempio_pratico: "L'acqua che bolle."
      }
    ]
  }
};

function CaaSymbolBox({ 
  lemma, 
  alternativa, 
  isEditing, 
  onLemmaChange 
}: { 
  lemma: string; 
  alternativa: string; 
  isEditing: boolean; 
  onLemmaChange: (newLemma: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [variants, setVariants] = useState<number[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [showPicker, setShowPicker] = useState<boolean>(false);
  const [manualQuery, setManualQuery] = useState<string>(lemma);

  useEffect(() => {
    setManualQuery(lemma);
  }, [lemma]);

  useEffect(() => {
    let isMounted = true;
    const termToSearch = (lemma || '').trim() || (alternativa || '').trim();
    if (!termToSearch) {
      setVariants([]);
      setSelectedId(null);
      return;
    }

    const fetchPictograms = async (query: string) => {
      setLoading(true);
      try {
        let res = await fetch(`https://api.arasaac.org/v1/pictograms/it/search/${encodeURIComponent(query)}`);
        if (!res.ok) throw new Error('Network error');
        let data = await res.json();
        
        if ((!data || data.length === 0) && alternativa && query !== alternativa) {
          res = await fetch(`https://api.arasaac.org/v1/pictograms/it/search/${encodeURIComponent(alternativa)}`);
          if (res.ok) {
            data = await res.json();
          }
        }

        if (isMounted && Array.isArray(data) && data.length > 0) {
          const ids = data.slice(0, 4).map((item: any) => item._id);
          setVariants(ids);
          setSelectedId(ids[0]);
        } else {
          if (isMounted) {
            setVariants([]);
            setSelectedId(null);
          }
        }
      } catch (err) {
        if (isMounted) {
          setVariants([]);
          setSelectedId(null);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchPictograms(termToSearch);

    return () => {
      isMounted = false;
    };
  }, [lemma, alternativa]);

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQuery.trim()) return;
    onLemmaChange(manualQuery.trim());
    setShowPicker(false);
  };

  const imageUrl = selectedId ? `https://static.arasaac.org/pictograms/${selectedId}/${selectedId}_300.png` : null;

  return (
    <div className="flex flex-col items-center justify-center bg-[#FFFFFF] border border-[#111111] p-2 min-h-[120px] text-center relative">
      
      <div 
        onClick={() => setShowPicker(!showPicker)}
        className="w-20 h-20 flex items-center justify-center mb-1 bg-[#FFFFFF] border border-[#111111] cursor-pointer hover:bg-neutral-50 transition relative group"
        title="Clicca per cambiare pittogramma"
      >
        {loading ? (
          <span className="text-[9px] text-neutral-400 animate-pulse">Cerco...</span>
        ) : imageUrl ? (
          <img src={imageUrl} alt={lemma} className="max-h-full max-w-full object-contain p-1" />
        ) : (
          <div className="flex flex-col items-center justify-center text-neutral-400">
            <ImageIcon size={18} />
            <span className="text-[8px] mt-0.5">Vuoto</span>
          </div>
        )}
        <div className="absolute inset-0 bg-black/10 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[9px] font-bold text-white bg-black/40 transition">
          Cambia
        </div>
      </div>

      {isEditing ? (
        <input
          type="text"
          value={lemma}
          onChange={(e) => onLemmaChange(e.target.value)}
          className="swiss-input text-xs text-center w-full py-0.5 font-bold mt-1"
          placeholder="Lemma..."
        />
      ) : (
        <span className="text-xs font-bold uppercase tracking-wide text-[#111111] bg-neutral-100 px-2 py-0.5 border border-neutral-300 w-full truncate">
          {lemma || 'parola'}
        </span>
      )}

      {showPicker && (
        <div className="absolute top-0 left-0 right-0 z-20 bg-white border-2 border-[#111111] p-3 shadow-lg text-left">
          <div className="flex items-center justify-between mb-2 border-b border-[#111111] pb-1">
            <span className="text-[11px] font-bold">Seleziona / Cerca Pittogramma</span>
            <button 
              onClick={() => setShowPicker(false)}
              className="text-xs font-bold text-red-600 hover:text-red-800"
            >
              ✕ Chiudi
            </button>
          </div>

          <div className="space-y-2">
            {variants.length > 0 && (
              <div>
                <p className="text-[10px] font-bold text-neutral-600 mb-1">Varianti trovate:</p>
                <div className="grid grid-cols-4 gap-1">
                  {variants.map((id) => (
                    <button
                      key={id}
                      onClick={() => { setSelectedId(id); setShowPicker(false); }}
                      className={`border p-1 bg-white hover:bg-neutral-100 ${selectedId === id ? 'border-[#111111] ring-1 ring-[#111111]' : 'border-neutral-300'}`}
                    >
                      <img src={`https://static.arasaac.org/pictograms/${id}/${id}_300.png`} alt="var" className="w-full h-10 object-contain" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleManualSearch} className="mt-2 pt-2 border-t border-neutral-200">
              <label className="text-[10px] font-bold text-neutral-600 block mb-1">Cerca su ARASAAC:</label>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={manualQuery}
                  onChange={(e) => setManualQuery(e.target.value)}
                  className="swiss-input text-xs py-1 flex-1"
                  placeholder="Es. imperatore..."
                />
                <button type="submit" className="swiss-button px-2 py-1 text-xs">Cerca</button>
              </div>
            </form>

            <button
              onClick={() => { setSelectedId(null); setShowPicker(false); }}
              className="w-full mt-2 py-1 text-[11px] font-bold text-red-600 border border-red-300 bg-red-50 hover:bg-red-100"
            >
              Rimuovi simbolo
            </button>
          </div>
        </div>
      )}

    </div>
  );
}

export default function App() {
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [materia, setMateria] = useState<string>('Storia');
  const [livello, setLivello] = useState<string>('Base');
  const [textInput, setTextInput] = useState<string>('');
  const [selectedPreset, setSelectedPreset] = useState<string>('storia');
  
  const [sheet, setSheet] = useState<EducationalSheet | null>(SAMPLE_SHEETS.storia);
  
  const [activeView, setActiveView] = useState<'standard' | 'mappa' | 'caa'>('caa');
  const [fontSize, setFontSize] = useState<number>(18);
  const [dyslexiaFont, setDyslexiaFont] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'controls' | 'workspace'>('controls');

  // GitHub Pages API Key settings
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState<boolean>(false);
  const [userApiKey, setUserApiKey] = useState<string>(() => localStorage.getItem('sedadidattica_gemini_key') || '');

  const sheetRef = useRef<HTMLDivElement>(null);

  const handleSaveApiKey = (key: string) => {
    setUserApiKey(key);
    localStorage.setItem('sedadidattica_gemini_key', key);
    setApiKeyModalOpen(false);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handlePresetChange = (presetKey: string) => {
    setSelectedPreset(presetKey);
    if (SAMPLE_SHEETS[presetKey]) {
      setSheet(SAMPLE_SHEETS[presetKey]);
      setMateria(SAMPLE_SHEETS[presetKey].materia_presunta);
    }
  };

  const handleGenerate = async () => {
    setIsLoading(true);
    setErrorMsg(null);

    const systemInstruction = `Sei un esperto docente di sostegno e logopedista specializzato in Comunicazione Aumentativa Alternativa (CAA) e didattica inclusiva per la scuola secondaria di primo grado (studenti 11-14 anni con DSA, BES, difficoltà di comprensione).
Analizza la pagina e genera una scheda didattica accessibile in formato JSON rigorosamente strutturato secondo questo schema:
{
  "titolo_semplificato": "stringa",
  "materia_presunta": "stringa",
  "sintesi_iniziale": "stringa",
  "blocchi_contenuto": [
    {
      "sottotitolo": "stringa",
      "testo_semplificato": ["frase 1"],
      "descrittore_pittogramma": "parola",
      "domanda_guida": "stringa"
    }
  ],
  "mappa_mentale": {
    "nodo_centrale": "stringa",
    "rami_principali": [
      {
        "titolo_ramo": "stringa",
        "sotto_nodi": ["sotto-nodo 1"]
      }
    ]
  },
  "modalita_caa": [
    {
      "testo_frase": "frase essenziale",
      "lemma_caa": "termine",
      "alternativa_lemma": "sinonimo",
      "contesto": "contesto"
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
Restituisci solo JSON valido.`;

    // 1. Try backend proxy first (works in AI Studio / Cloud Run)
    try {
      const res = await fetch('/api/generate-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: imagePreview,
          textInput,
          livello,
          materia
        })
      });

      if (res.ok) {
        const data = await res.json();
        setSheet(data);
        setActiveTab('workspace');
        setIsLoading(false);
        return;
      }
      throw new Error('Backend non disponibile (es. GitHub Pages)');
    } catch (backendErr) {
      // 2. Fallback for static hosting like GitHub Pages using client-side GoogleGenAI SDK
      try {
        const apiKeyToUse = userApiKey || (window as any).GEMINI_API_KEY;
        if (!apiKeyToUse) {
          setIsLoading(false);
          setApiKeyModalOpen(true);
          setErrorMsg('Su GitHub Pages non è attivo un server backend. Inserisci la tua Gemini API Key per generare schede via browser.');
          return;
        }

        const ai = new GoogleGenAI({ apiKey: apiKeyToUse });
        const parts: any[] = [];
        if (imagePreview) {
          const matches = imagePreview.match(/^data:(.+);base64,(.+)$/);
          if (matches) {
            parts.push({
              inlineData: {
                mimeType: matches[1],
                data: matches[2]
              }
            });
          }
        }
        parts.push({ text: `Analizza questa pagina scolastica di ${materia}. Livello: ${livello}. ${textInput} Genera la scheda JSON.` });

        const clientRes = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: [{ role: 'user', parts }],
          config: {
            systemInstruction,
            temperature: 0.2,
            responseMimeType: 'application/json'
          }
        });

        const text = clientRes.text;
        if (!text) throw new Error('Risposta vuota dal client AI');
        const cleaned = text.replace(/```json/g, '').replace(/```/g, '').trim();
        const data = JSON.parse(cleaned);
        setSheet(data);
        setActiveTab('workspace');
      } catch (clientErr: any) {
        console.error('Client AI error:', clientErr);
        setErrorMsg(clientErr.message || 'Errore durante la generazione client-side. Verifica la tua API Key.');
      } finally {
        setIsLoading(false);
      }
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!sheetRef.current) return;
    setIsDownloadingPdf(true);
    try {
      const canvas = await html2canvas(sheetRef.current, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#FFFFFF'
      });
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      
      let heightLeft = pdfHeight;
      let position = 0;
      
      pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, pdfHeight);
      heightLeft -= pdf.internal.pageSize.getHeight();
      
      while (heightLeft >= 0) {
        position = heightLeft - pdfHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, pdfHeight);
        heightLeft -= pdf.internal.pageSize.getHeight();
      }
      
      const filename = sheet?.titolo_semplificato 
        ? `${sheet.titolo_semplificato.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pdf` 
        : 'scheda_didattica_inclusiva.pdf';
        
      pdf.save(filename);
    } catch (err) {
      console.error('PDF export error:', err);
      window.print();
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const updateSheetField = (field: keyof EducationalSheet, value: any) => {
    if (!sheet) return;
    setSheet({ ...sheet, [field]: value });
  };

  const updateMindMapNode = (field: 'nodo_centrale', value: string) => {
    if (!sheet) return;
    setSheet({
      ...sheet,
      mappa_mentale: { ...sheet.mappa_mentale, [field]: value }
    });
  };

  const updateBranchTitle = (bIdx: number, title: string) => {
    if (!sheet || !sheet.mappa_mentale) return;
    const newBranches = [...sheet.mappa_mentale.rami_principali];
    newBranches[bIdx] = { ...newBranches[bIdx], titolo_ramo: title };
    setSheet({
      ...sheet,
      mappa_mentale: { ...sheet.mappa_mentale, rami_principali: newBranches }
    });
  };

  const updateSubNode = (bIdx: number, sIdx: number, val: string) => {
    if (!sheet || !sheet.mappa_mentale) return;
    const newBranches = [...sheet.mappa_mentale.rami_principali];
    const newSubNodes = [...newBranches[bIdx].sotto_nodi];
    newSubNodes[sIdx] = val;
    newBranches[bIdx] = { ...newBranches[bIdx], sotto_nodi: newSubNodes };
    setSheet({
      ...sheet,
      mappa_mentale: { ...sheet.mappa_mentale, rami_principali: newBranches }
    });
  };

  const updateCaaSentence = (idx: number, field: keyof CaaSentence, val: any) => {
    if (!sheet || !sheet.modalita_caa) return;
    const newCaa = [...sheet.modalita_caa];
    newCaa[idx] = { ...newCaa[idx], [field]: val };
    setSheet({ ...sheet, modalita_caa: newCaa });
  };

  const addCaaSentence = () => {
    if (!sheet) return;
    setSheet({
      ...sheet,
      modalita_caa: [
        ...(sheet.modalita_caa || []),
        { testo_frase: "Nuova frase essenziale...", lemma_caa: "parola", alternativa_lemma: "termine", contesto: "generico" }
      ]
    });
  };

  const removeCaaSentence = (idx: number) => {
    if (!sheet || !sheet.modalita_caa) return;
    setSheet({
      ...sheet,
      modalita_caa: sheet.modalita_caa.filter((_, i) => i !== idx)
    });
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111111] flex flex-col font-sans">
      {/* Top Header */}
      <header className="no-print border-b border-[#111111] bg-[#FFFFFF] sticky top-0 z-30 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-[#111111] text-[#FFFFFF] p-2 font-bold text-lg tracking-wider">
            SD
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">SedaDidattica</h1>
            <p className="text-xs text-neutral-600 font-medium">Generatore di schede didattiche accessibili per docenti di sostegno</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setApiKeyModalOpen(true)}
            className="swiss-button px-3 py-2 text-xs flex items-center gap-1.5 font-bold"
            title="Configura Gemini API Key per GitHub Pages"
          >
            <Key size={14} />
            <span>API Key {userApiKey ? '✓' : ''}</span>
          </button>

          <div className="flex md:hidden border border-[#111111]">
            <button 
              onClick={() => setActiveTab('controls')}
              className={`px-3 py-1.5 text-xs font-bold ${activeTab === 'controls' ? 'bg-[#111111] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#111111]'}`}
            >
              Controlli
            </button>
            <button 
              onClick={() => setActiveTab('workspace')}
              className={`px-3 py-1.5 text-xs font-bold ${activeTab === 'workspace' ? 'bg-[#111111] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#111111]'}`}
            >
              Scheda
            </button>
          </div>

          <button
            onClick={handleDownloadPdf}
            disabled={isDownloadingPdf}
            className="swiss-button-primary px-4 py-2 text-sm flex items-center gap-2 cursor-pointer shadow-none"
          >
            {isDownloadingPdf ? <RefreshCw size={16} className="animate-spin" /> : <Download size={16} />}
            <span>{isDownloadingPdf ? 'Generazione PDF...' : 'Salva PDF A4'}</span>
          </button>
        </div>
      </header>

      {/* API Key Modal for GitHub Pages */}
      {apiKeyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border-2 border-[#111111] max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold flex items-center gap-2">
              <Key size={20} />
              <span>Configura Gemini API Key (per GitHub Pages)</span>
            </h3>
            <p className="text-xs text-neutral-600">
              Su GitHub Pages non è presente un server backend. Per consentire all'app di generare schede didattiche tramite intelligenza artificiale direttamente dal browser, inserisci la tua Google Gemini API Key.
            </p>
            <input
              type="password"
              value={userApiKey}
              onChange={(e) => setUserApiKey(e.target.value)}
              placeholder="Inserisci la tua GEMINI_API_KEY..."
              className="swiss-input w-full text-sm font-mono"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setApiKeyModalOpen(false)}
                className="swiss-button px-4 py-2 text-xs"
              >
                Annulla
              </button>
              <button
                onClick={() => handleSaveApiKey(userApiKey)}
                className="swiss-button-primary px-4 py-2 text-xs"
              >
                Salva Chiave
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Layout: Two Columns on Desktop */}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-12 max-w-7xl mx-auto w-full">
        
        {/* Left Column: Controls (5 cols on desktop) */}
        <aside className={`no-print md:col-span-5 border-r border-[#111111] bg-[#F7F7F7] p-6 flex flex-col gap-6 overflow-y-auto ${activeTab === 'controls' ? 'block' : 'hidden md:flex'}`}>
          
          <div className="border-b border-[#111111] pb-4">
            <h2 className="font-bold text-lg mb-1 flex items-center gap-2">
              <Sliders size={18} />
              <span>Parametri di Generazione</span>
            </h2>
            <p className="text-xs text-neutral-600">
              Carica una foto della pagina del libro o seleziona un esempio precaricato per creare la scheda inclusiva con Modalità CAA e Mappa Mentale.
            </p>
          </div>

          {/* Quick Presets */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-bold uppercase tracking-wide">Esempi rapidi pronti</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => handlePresetChange('storia')}
                className={`p-2.5 text-xs font-bold text-left border ${selectedPreset === 'storia' ? 'border-[#111111] bg-[#111111] text-[#FFFFFF]' : 'border-[#111111] bg-[#FFFFFF] text-[#111111]'}`}
              >
                📜 Storia: Diocleziano
              </button>
              <button
                onClick={() => handlePresetChange('scienze')}
                className={`p-2.5 text-xs font-bold text-left border ${selectedPreset === 'scienze' ? 'border-[#111111] bg-[#111111] text-[#FFFFFF]' : 'border-[#111111] bg-[#FFFFFF] text-[#111111]'}`}
              >
                💧 Scienze: Ciclo Acqua
              </button>
            </div>
          </div>

          {/* Image Upload */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-bold uppercase tracking-wide flex items-center justify-between">
              <span>1. Foto o Pagina del Libro</span>
              {imagePreview && (
                <button 
                  onClick={() => setImagePreview(null)}
                  className="text-xs text-red-600 underline font-normal"
                >
                  Rimuovi foto
                </button>
              )}
            </label>
            
            <label className="border-2 border-dashed border-[#111111] p-4 bg-[#FFFFFF] flex flex-col items-center justify-center cursor-pointer hover:bg-neutral-50 transition text-center">
              {imagePreview ? (
                <div className="w-full flex items-center justify-center gap-3">
                  <img src={imagePreview} alt="Anteprima" className="w-16 h-20 object-cover border border-[#111111]" />
                  <div className="text-left text-xs">
                    <p className="font-bold">Immagine caricata</p>
                    <p className="text-neutral-500">Clicca per sostituire</p>
                  </div>
                </div>
              ) : (
                <>
                  <Upload size={24} className="mb-2" />
                  <span className="text-xs font-bold">Trascina o clicca per caricare l'immagine della pagina</span>
                  <span className="text-[10px] text-neutral-500 mt-1">Supporta JPG, PNG, WEBP</span>
                </>
              )}
              <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
            </label>
          </div>

          {/* Subject & Level selectors */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold uppercase tracking-wide">Materia</label>
              <select 
                value={materia} 
                onChange={(e) => setMateria(e.target.value)}
                className="swiss-input text-xs font-medium"
              >
                <option value="Storia">Storia</option>
                <option value="Geografia">Geografia</option>
                <option value="Scienze">Scienze</option>
                <option value="Letteratura">Letteratura / Italiano</option>
                <option value="Altro">Altra materia</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold uppercase tracking-wide">Livello Semplificazione</label>
              <select 
                value={livello} 
                onChange={(e) => setLivello(e.target.value)}
                className="swiss-input text-xs font-medium"
              >
                <option value="Base">Base (Molto semplificato)</option>
                <option value="Intermedio">Intermedio (Supporto moderato)</option>
                <option value="Avanzato">Avanzato (Approfondito)</option>
              </select>
            </div>
          </div>

          {/* Teacher Notes */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold uppercase tracking-wide">Istruzioni o focus per l'IA (opzionale)</label>
            <textarea
              rows={2}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Es. Enfatizza i lemmi CAA con lemmi semplici..."
              className="swiss-input text-xs"
            />
          </div>

          {/* Generate Button */}
          <button
            onClick={handleGenerate}
            disabled={isLoading}
            className="swiss-button-primary py-3 px-4 flex items-center justify-center gap-2 cursor-pointer font-bold text-sm mt-2"
          >
            {isLoading ? (
              <>
                <RefreshCw size={18} className="animate-spin" />
                <span>Analisi e Semplificazione in corso...</span>
              </>
            ) : (
              <>
                <Sparkles size={18} />
                <span>Genera Scheda CAA & Mappa</span>
              </>
            )}
          </button>

          {errorMsg && (
            <div className="bg-red-50 border border-red-600 text-red-800 p-3 text-xs flex flex-col gap-2">
              <div className="flex items-start gap-2">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              <div className="flex gap-2 self-end">
                {errorMsg.includes('GitHub Pages') && (
                  <button
                    onClick={() => setApiKeyModalOpen(true)}
                    className="px-3 py-1 bg-black text-white text-xs font-bold rounded-none"
                  >
                    Inserisci API Key
                  </button>
                )}
                <button
                  onClick={handleGenerate}
                  className="px-3 py-1 bg-red-600 text-white text-xs font-bold rounded-none hover:bg-red-700 cursor-pointer"
                >
                  Riprova
                </button>
              </div>
            </div>
          )}

          <div className="mt-auto border-t border-[#111111] pt-4 text-xs text-neutral-600 space-y-1">
            <p className="font-bold">✨ Compatibilità GitHub Pages</p>
            <p>Supporta sia il backend proxy (Cloud Run) che la generazione client-side con API Key.</p>
          </div>

        </aside>

        {/* Right Column: Workspace & Sheet Output (7 cols on desktop) */}
        <main className={`md:col-span-7 bg-[#FFFFFF] p-6 md:p-10 flex flex-col gap-6 overflow-y-auto ${activeTab === 'workspace' ? 'block' : 'hidden md:flex'}`}>
          
          {/* Toolbar above sheet */}
          <div className="no-print swiss-card p-3 flex flex-wrap items-center justify-between gap-3 bg-[#F7F7F7]">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-700">Vista Scheda:</span>
              
              <div className="flex border border-[#111111] bg-[#FFFFFF]">
                <button
                  onClick={() => setActiveView('caa')}
                  className={`px-3 py-1 text-xs font-bold ${activeView === 'caa' ? 'bg-[#111111] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#111111]'}`}
                >
                  🗣️ Modalità CAA (Simboli)
                </button>
                <button
                  onClick={() => setActiveView('mappa')}
                  className={`px-3 py-1 text-xs font-bold border-l border-[#111111] ${activeView === 'mappa' ? 'bg-[#111111] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#111111]'}`}
                >
                  🧠 Mappa Mentale
                </button>
                <button
                  onClick={() => setActiveView('standard')}
                  className={`px-3 py-1 text-xs font-bold border-l border-[#111111] ${activeView === 'standard' ? 'bg-[#111111] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#111111]'}`}
                >
                  📄 Testo Semplificato
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsEditing(!isEditing)}
                className={`swiss-button px-3 py-1 text-xs flex items-center gap-1 ${isEditing ? 'bg-amber-100 font-bold' : ''}`}
              >
                <Edit3 size={14} />
                <span>{isEditing ? 'Modifica Attiva' : 'Modifica Testi & Lemmi'}</span>
              </button>

              <button
                onClick={handleDownloadPdf}
                disabled={isDownloadingPdf}
                className="swiss-button-primary px-3 py-1 text-xs flex items-center gap-1 cursor-pointer"
              >
                <Download size={14} />
                <span>{isDownloadingPdf ? 'PDF...' : 'Salva PDF'}</span>
              </button>
            </div>
          </div>

          {/* The Educational Sheet Card with ref for jsPDF export */}
          {sheet ? (
            <div 
              ref={sheetRef}
              className={`print-sheet bg-[#FFFFFF] border-2 border-[#111111] p-6 md:p-10 space-y-8 relative shadow-sm`}
              style={{ fontSize: `${fontSize}px`, letterSpacing: dyslexiaFont ? '0.05em' : 'normal', lineHeight: dyslexiaFont ? '1.8' : '1.6' }}
            >
              
              {/* Header Info */}
              <div className="border-b-2 border-[#111111] pb-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-widest px-2.5 py-1 bg-[#111111] text-[#FFFFFF]">
                    {sheet.materia_presunta || materia} • Scheda Inclusiva
                  </span>
                  <span className="text-xs font-medium text-neutral-600">SedaDidattica • ARASAAC</span>
                </div>

                {isEditing ? (
                  <input
                    type="text"
                    value={sheet.titolo_semplificato}
                    onChange={(e) => updateSheetField('titolo_semplificato', e.target.value)}
                    className="w-full text-2xl md:text-3xl font-bold swiss-input mt-2"
                  />
                ) : (
                  <h2 className="text-2xl md:text-3xl font-bold tracking-tight mt-2 text-[#111111]">
                    {sheet.titolo_semplificato}
                  </h2>
                )}

                {isEditing ? (
                  <textarea
                    rows={2}
                    value={sheet.sintesi_iniziale}
                    onChange={(e) => updateSheetField('sintesi_iniziale', e.target.value)}
                    className="w-full swiss-input mt-3 text-sm font-normal"
                  />
                ) : (
                  <p className="mt-3 text-base md:text-lg text-neutral-800 font-medium bg-[#F7F7F7] p-4 border border-[#111111]">
                    📌 <strong className="font-bold">Obiettivo:</strong> {sheet.sintesi_iniziale}
                  </p>
                )}
              </div>

              {/* VIEW 1: MODALITÀ CAA */}
              {(activeView === 'caa') && (
                <div className="space-y-6">
                  <div className="border-b border-[#111111] pb-3 flex items-center justify-between">
                    <h3 className="font-bold text-lg flex items-center gap-2">
                      <MessageSquare size={18} />
                      <span>Sequenza CAA con Pittogrammi ARASAAC</span>
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {sheet.modalita_caa?.map((item, idx) => (
                      <div key={idx} className="border-2 border-[#111111] bg-[#F7F7F7] p-4 flex flex-col gap-3 relative">
                        {isEditing && (
                          <button
                            onClick={() => removeCaaSentence(idx)}
                            className="absolute top-2 right-2 text-red-600 hover:text-red-800 bg-white p-1 border border-[#111111] z-10"
                            title="Elimina riquadro"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}

                        <CaaSymbolBox
                          lemma={item.lemma_caa}
                          alternativa={item.alternativa_lemma}
                          isEditing={isEditing}
                          onLemmaChange={(newLemma) => updateCaaSentence(idx, 'lemma_caa', newLemma)}
                        />

                        <div className="bg-[#FFFFFF] border border-[#111111] p-3 flex-1 flex flex-col justify-between">
                          {isEditing ? (
                            <textarea
                              rows={2}
                              value={item.testo_frase}
                              onChange={(e) => updateCaaSentence(idx, 'testo_frase', e.target.value)}
                              className="swiss-input text-sm w-full font-bold mb-2"
                            />
                          ) : (
                            <p className="font-bold text-base md:text-lg text-[#111111] leading-snug mb-2">
                              {item.testo_frase}
                            </p>
                          )}

                          <div className="pt-2 border-t border-neutral-200 flex items-center justify-between text-[11px]">
                            <span className="text-neutral-500 font-medium">Contesto: <strong className="text-neutral-800">{item.contesto}</strong></span>
                            {item.alternativa_lemma && (
                              <span className="text-neutral-500 font-medium">Alt: <strong className="text-neutral-800">{item.alternativa_lemma}</strong></span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {isEditing && (
                    <button
                      onClick={addCaaSentence}
                      className="w-full py-3 border-2 border-dashed border-[#111111] font-bold text-xs flex items-center justify-center gap-2 hover:bg-neutral-50"
                    >
                      <Plus size={16} /> Aggiungi nuovo riquadro CAA
                    </button>
                  )}
                </div>
              )}

              {/* VIEW 2: MAPPA MENTALE */}
              {(activeView === 'mappa') && (
                <div className="space-y-6">
                  <div className="border-b border-[#111111] pb-3">
                    <h3 className="font-bold text-lg flex items-center gap-2">
                      <Network size={18} />
                      <span>Mappa Mentale Strutturata (Schema ad Albero)</span>
                    </h3>
                  </div>

                  {sheet.mappa_mentale ? (
                    <div className="space-y-6 flex flex-col items-center">
                      <div className="w-full max-w-md bg-[#111111] text-[#FFFFFF] border-2 border-[#111111] p-4 text-center shadow-md">
                        <span className="block text-[10px] uppercase tracking-widest text-neutral-300 font-bold mb-1">Nodo Centrale</span>
                        {isEditing ? (
                          <input
                            type="text"
                            value={sheet.mappa_mentale.nodo_centrale}
                            onChange={(e) => updateMindMapNode('nodo_centrale', e.target.value)}
                            className="w-full bg-[#FFFFFF] text-[#111111] p-2 text-center font-bold text-base border border-[#111111]"
                          />
                        ) : (
                          <h4 className="text-xl font-bold">{sheet.mappa_mentale.nodo_centrale}</h4>
                        )}
                      </div>

                      <div className="w-0.5 h-6 bg-[#111111]"></div>

                      <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4">
                        {sheet.mappa_mentale.rami_principali?.map((ramo, rIdx) => (
                          <div key={rIdx} className="border-2 border-[#111111] bg-[#F7F7F7] p-4 flex flex-col gap-3">
                            <div className="border-b border-[#111111] pb-2">
                              <span className="text-[10px] uppercase font-bold text-neutral-500">Ramo {rIdx + 1}</span>
                              {isEditing ? (
                                <input
                                  type="text"
                                  value={ramo.titolo_ramo}
                                  onChange={(e) => updateBranchTitle(rIdx, e.target.value)}
                                  className="w-full swiss-input font-bold text-sm mt-1"
                                />
                              ) : (
                                <h5 className="font-bold text-base text-[#111111]">{ramo.titolo_ramo}</h5>
                              )}
                            </div>

                            <div className="space-y-2 pl-2">
                              {ramo.sotto_nodi?.map((sotto, sIdx) => (
                                <div key={sIdx} className="bg-[#FFFFFF] border border-[#111111] p-2 text-xs font-medium flex items-center gap-2">
                                  <span className="w-1.5 h-1.5 bg-[#111111] rounded-full shrink-0"></span>
                                  {isEditing ? (
                                    <input
                                      type="text"
                                      value={sotto}
                                      onChange={(e) => updateSubNode(rIdx, sIdx, e.target.value)}
                                      className="swiss-input w-full text-xs py-0.5"
                                    />
                                  ) : (
                                    <span>{sotto}</span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm italic text-neutral-600">Nessuna mappa mentale disponibile.</p>
                  )}
                </div>
              )}

              {/* VIEW 3: STANDARD TEXT */}
              {(activeView === 'standard') && (
                <div className="space-y-6">
                  <div className="border-b border-[#111111] pb-3">
                    <h3 className="font-bold text-lg">Testo Semplificato e Glossario</h3>
                  </div>

                  {sheet.blocchi_contenuto?.map((block, bIdx) => (
                    <div key={bIdx} className="border-2 border-[#111111] bg-[#F7F7F7] p-5 space-y-4">
                      <div className="flex items-center gap-2">
                        <span className="bg-[#111111] text-[#FFFFFF] font-bold px-2 py-0.5 text-xs">{bIdx + 1}</span>
                        <h4 className="font-bold text-lg text-[#111111]">{block.sottotitolo}</h4>
                      </div>
                      <div className="space-y-2 pl-2">
                        {block.testo_semplificato.map((sentence, sIdx) => (
                          <div key={sIdx} className="flex items-start gap-3">
                            <span className="text-[#111111] font-bold mt-0.5">•</span>
                            <p className="font-normal text-neutral-900">{sentence}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Footer info for student */}
              <div className="border-t-2 border-[#111111] pt-4 text-center text-xs font-bold text-neutral-600 flex justify-between items-center">
                <span>Alunno/a: _______________________</span>
                <span>Data: ______________</span>
                <span>Verifica CAA: _________</span>
              </div>

            </div>
          ) : (
            <div className="swiss-card p-12 text-center flex flex-col items-center justify-center gap-4">
              <FileText size={48} className="text-neutral-400" />
              <h3 className="font-bold text-lg">Nessuna scheda generata</h3>
              <p className="text-xs text-neutral-600 max-w-md">
                Seleziona un esempio precaricato oppure carica una pagina di un libro nella colonna di sinistra e clicca su "Genera Scheda CAA & Mappa".
              </p>
            </div>
          )}

        </main>

      </div>
    </div>
  );
}
