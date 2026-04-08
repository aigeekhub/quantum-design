/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

//Vibe coded by ammaar@google.com

import { GoogleGenAI, Type } from '@google/genai';
import React, { useState, useCallback, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import confetti from 'canvas-confetti';
import './index.css';

import { Artifact, Session, ComponentVariation, LayoutOption, SavedArtifact, Folder } from './types';
import ErrorBoundary from './components/ErrorBoundary';
import { INITIAL_PLACEHOLDERS } from './constants';
import { generateId, playTechSound } from './utils';

import StarfieldBackground from './components/StarfieldBackground';
import ArtifactCard from './components/ArtifactCard';
import SideDrawer from './components/SideDrawer';
import { BootSequence } from './components/BootSequence';
import { 
    ThinkingIcon, 
    CodeIcon, 
    SparklesIcon, 
    ArrowLeftIcon, 
    ArrowRightIcon, 
    ArrowUpIcon, 
    GridIcon,
    DownloadIcon,
    CopyIcon,
    CheckIcon,
    InfoIcon,
    HeartIcon,
    FolderIcon,
    PlusIcon,
    LibraryIcon,
    ClockIcon,
    RotateCcwIcon,
    LockIcon
} from './components/Icons';

// Polyfill for chrome.runtime.onMessage to suppress errors from external/extension scripts
if (typeof window !== 'undefined') {
    try {
        if (!(window as any).chrome) (window as any).chrome = {};
        if (!(window as any).chrome.runtime) (window as any).chrome.runtime = {};
        if (!(window as any).chrome.runtime.onMessage) {
            (window as any).chrome.runtime.onMessage = {
                addListener: () => {},
                removeListener: () => {},
                hasListener: () => false,
            };
        }
    } catch (e) {
        console.warn("Failed to polyfill chrome.runtime", e);
    }
}

function App() {
  const [isBooting, setIsBooting] = useState(true);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [currentSessionIndex, setCurrentSessionIndex] = useState<number>(-1);
  const [focusedArtifactIndex, setFocusedArtifactIndex] = useState<number | null>(null);
  
  const [inputValue, setInputValue] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [placeholders, setPlaceholders] = useState<string[]>(INITIAL_PLACEHOLDERS);
  const [notification, setNotification] = useState<{ message: string; type: 'error' | 'info' | 'protocol' } | null>(null);
  
  const [drawerState, setDrawerState] = useState<{
      isOpen: boolean;
      mode: 'code' | 'variations' | 'explain' | 'library' | 'save-to-folder' | 'history' | null;
      title: string;
      data: any; 
  }>({ isOpen: false, mode: null, title: '', data: null });

  const [inputMode, setInputMode] = useState<'prompt' | 'revise'>('prompt');
  const [baseRef, setBaseRef] = useState<{ sessionId: string; artifactIndex: number } | null>(null);
  const [baseHistory, setBaseHistory] = useState<{ sessionId: string; artifactIndex: number }[]>([]);

  const [savedArtifacts, setSavedArtifacts] = useState<SavedArtifact[]>(() => {
      try {
          const saved = localStorage.getItem('alchemy_artifacts');
          return saved ? JSON.parse(saved) : [];
      } catch (e) {
          console.warn("LocalStorage blocked", e);
          return [];
      }
  });
  const [folders, setFolders] = useState<Folder[]>(() => {
      try {
          const saved = localStorage.getItem('alchemy_folders');
          if (!saved) return [];
          const parsed = JSON.parse(saved);
          return parsed.map((f: any) => typeof f === 'string' ? { id: generateId(), name: f } : f).filter((f: any) => f.name);
      } catch (e) {
          console.warn("LocalStorage blocked", e);
          return [];
      }
  });

  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renamingFolderName, setRenamingFolderName] = useState('');

  useEffect(() => {
      try {
          localStorage.setItem('alchemy_artifacts', JSON.stringify(savedArtifacts));
      } catch (e) {}
  }, [savedArtifacts]);

  useEffect(() => {
      try {
          localStorage.setItem('alchemy_folders', JSON.stringify(folders));
      } catch (e) {}
  }, [folders]);

  const [componentVariations, setComponentVariations] = useState<ComponentVariation[]>([]);
  const [isCopied, setIsCopied] = useState(false);
  const [isActionBarCopied, setIsActionBarCopied] = useState(false);

  const [isVariationsModalOpen, setIsVariationsModalOpen] = useState(false);
  const [variationStyle, setVariationStyle] = useState('Cyberpunk');
  const [customVariationStyle, setCustomVariationStyle] = useState('');
  const [variationTheme, setVariationTheme] = useState('Dark');
  const [customVariationTheme, setCustomVariationTheme] = useState('');

  const inputRef = useRef<HTMLInputElement>(null);
  const gridScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
      inputRef.current?.focus();
  }, []);

  // Reset copy state when drawer closes
  useEffect(() => {
      if (!drawerState.isOpen) setIsCopied(false);
  }, [drawerState.isOpen]);

  // Fix for mobile: reset scroll when focusing an item to prevent "overscroll" state
  useEffect(() => {
    if (focusedArtifactIndex !== null && window.innerWidth <= 1024) {
        if (gridScrollRef.current) {
            gridScrollRef.current.scrollTop = 0;
        }
        window.scrollTo(0, 0);
    }
  }, [focusedArtifactIndex]);

    // Cycle placeholders
    useEffect(() => {
        const interval = setInterval(() => {
            setPlaceholderIndex(prev => (prev + 1) % placeholders.length);
        }, 3000);
        return () => clearInterval(interval);
    }, [placeholders.length]);

    // Dynamic placeholder generation on load
    useEffect(() => {
        const fetchDynamicPlaceholders = async () => {
            try {
                const apiKey = process.env.GEMINI_API_KEY;
                if (!apiKey) return;
                const ai = new GoogleGenAI({ apiKey });
                const response = await ai.models.generateContent({
                    model: 'gemini-3-flash-preview',
                    contents: { 
                        role: 'user', 
                        parts: [{ 
                            text: 'Generate 20 creative, short, diverse UI component prompts (e.g. "bioluminescent task list"). Return ONLY a raw JSON array of strings. IP SAFEGUARD: Avoid referencing specific famous artists, movies, or brands.' 
                        }] 
                    }
                });
                const text = response.text || '[]';
                const jsonMatch = text.match(/\[[\s\S]*\]/);
                if (jsonMatch) {
                    const newPlaceholders = JSON.parse(jsonMatch[0]);
                    if (Array.isArray(newPlaceholders) && newPlaceholders.length > 0) {
                        const shuffled = newPlaceholders.sort(() => 0.5 - Math.random()).slice(0, 10);
                        setPlaceholders(prev => [...prev, ...shuffled]);
                    }
                }
            } catch (e) {
                console.warn("Silently failed to fetch dynamic placeholders", e);
            }
        };
        setTimeout(fetchDynamicPlaceholders, 1000);
    }, []);

    const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      setInputValue(event.target.value);
    };

  const parseJsonStream = async function* (responseStream: AsyncGenerator<{ text: string }>) {
      let buffer = '';
      for await (const chunk of responseStream) {
          const text = chunk.text;
          if (typeof text !== 'string') continue;
          buffer += text;
          let braceCount = 0;
          let start = buffer.indexOf('{');
          while (start !== -1) {
              braceCount = 0;
              let end = -1;
              for (let i = start; i < buffer.length; i++) {
                  if (buffer[i] === '{') braceCount++;
                  else if (buffer[i] === '}') braceCount--;
                  if (braceCount === 0 && i > start) {
                      end = i;
                      break;
                  }
              }
              if (end !== -1) {
                  const jsonString = buffer.substring(start, end + 1);
                  try {
                      yield JSON.parse(jsonString);
                      buffer = buffer.substring(end + 1);
                      start = buffer.indexOf('{');
                  } catch (e) {
                      start = buffer.indexOf('{', start + 1);
                  }
              } else {
                  break; 
              }
          }
      }
  };

  const handleDownload = (html: string, filename: string) => {
      // Wrap snippet in a full standalone HTML document
      const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${filename.replace('.html', '')}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
    <style>
        body { margin: 0; padding: 0; font-family: 'Inter', sans-serif; background: #fff; }
        * { box-sizing: border-box; }
    </style>
</head>
<body>
    ${html}
</body>
</html>`;

      const blob = new Blob([fullHtml], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
  };

  const handleCopyCode = async (text: string, isFromActionBar: boolean = false) => {
      const setCopied = isFromActionBar ? setIsActionBarCopied : setIsCopied;
      
      try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
            playTechSound('success');
            return;
        }
        throw new Error("Clipboard API unavailable");
      } catch (e) {
          // Fallback for mobile/non-secure/iframe contexts
          try {
              const textArea = document.createElement("textarea");
              textArea.value = text;
              textArea.style.position = "fixed";
              textArea.style.left = "-9999px";
              textArea.style.top = "0";
              document.body.appendChild(textArea);
              textArea.focus();
              textArea.select();
              const successful = document.execCommand('copy');
              document.body.removeChild(textArea);
              if (successful) {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                  playTechSound('success');
              }
          } catch (err) {
              console.error("Fallback copy failed", err);
          }
      }
  };

   const handleGenerateVariations = useCallback(async (style: string, theme: string) => {
    const currentSession = sessions[currentSessionIndex];
    if (!currentSession || focusedArtifactIndex === null) return;
    const currentArtifact = currentSession.artifacts[focusedArtifactIndex];

    setIsLoading(true);
    setComponentVariations([]);
    setDrawerState({ isOpen: true, mode: 'variations', title: 'Neural Variations', data: currentArtifact.id });

    try {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
        const ai = new GoogleGenAI({ apiKey });

        const prompt = `
You are a Master AI Architect. Generate 3 RADICAL CONCEPTUAL VARIATIONS of the provided UI.

**BASE UI DNA (KEEP THIS LOGIC AND CONTENT):**
<<<BASE_HTML
${currentArtifact.html}
BASE_HTML>>>

**USER SPECIFICATIONS (APPLY THIS NEW VISUAL DNA):**
- **Target Style:** ${style}
- **Target Theme:** ${theme}

**STRICT IP SAFEGUARD:**
No names of artists. Describe the *Physicality* and *Material Logic* of the UI.

**YOUR TASK:**
For EACH variation:
1. **DNA PRESERVATION:** You MUST keep the EXACT same business logic, text content, and functional structure of the Base UI. Do not remove buttons, change labels, or alter the data being displayed.
2. **VISUAL RE-SKIN:** COMPLETELY RE-IMAGINE the visual layer (CSS) using the new Style and Theme. Change colors, typography, spacing, borders, and effects while keeping the HTML structure intact.
3. Invent a unique design persona name based on a NEW physical metaphor that aligns with the requested Style and Theme.
4. Rewrite the prompt to fully adopt that metaphor's visual language.
5. Generate high-fidelity HTML/CSS. Ensure the UI matches the requested Theme (${theme}).

Required JSON Output Format (stream ONE object per line):
\`{ "name": "Persona Name", "html": "..." }\`
        `.trim();

        const responseStream = await ai.models.generateContentStream({
            model: 'gemini-3-flash-preview',
             contents: [{ parts: [{ text: prompt }], role: 'user' }],
             config: { temperature: 1.2 }
        });

        for await (const variation of parseJsonStream(responseStream)) {
            if (variation.name && variation.html) {
                setComponentVariations(prev => [...prev, variation]);
            }
        }
    } catch (e: any) {
        console.error("Error generating variations:", e);
    } finally {
        setIsLoading(false);
    }
  }, [sessions, currentSessionIndex, focusedArtifactIndex]);

  const applyVariation = (html: string, shouldRevise: boolean = false) => {
      if (focusedArtifactIndex === null) return;
      
      const currentSession = sessions[currentSessionIndex];
      if (!currentSession) return;

      setSessions(prev => prev.map((sess, i) => 
          i === currentSessionIndex ? {
              ...sess,
              artifacts: sess.artifacts.map((art, j) => 
                j === focusedArtifactIndex ? { ...art, html, status: 'complete' } : art
              )
          } : sess
      ));

      if (shouldRevise) {
          setBaseRef({ sessionId: currentSession.id, artifactIndex: focusedArtifactIndex });
          setInputMode('revise');
          setNotification({ message: "Variation Locked as Base. Ready for Revisions.", type: 'info' });
      }

      setDrawerState(s => ({ ...s, isOpen: false }));
      if (shouldRevise) {
          setTimeout(() => inputRef.current?.focus(), 100);
      }
  };

  const commitFocusedAsBase = () => {
      const currentSession = sessions[currentSessionIndex];
      if (!currentSession || focusedArtifactIndex === null) return;
      
      const artifact = currentSession.artifacts[focusedArtifactIndex];
      if (artifact.status !== 'complete') return;

      if (baseRef) {
          setBaseHistory(prev => [...prev, baseRef]);
      }

      setSessions(prev => prev.map((sess, i) => 
          i === currentSessionIndex ? { ...sess, selectedArtifactIndex: focusedArtifactIndex } : sess
      ));
      
      setBaseRef({ sessionId: currentSession.id, artifactIndex: focusedArtifactIndex });
      setInputMode('revise');
      setFocusedArtifactIndex(null); // Optional: close focus mode to show grid, or keep it open. Let's close it to show the badge.
      setTimeout(() => inputRef.current?.focus(), 100);
  };

  const undoBase = () => {
      if (baseHistory.length > 0) {
          const prevBase = baseHistory[baseHistory.length - 1];
          setBaseHistory(prev => prev.slice(0, -1));
          setBaseRef(prevBase);
          setNotification({ message: "Neural State Restored.", type: 'info' });
      } else {
          setBaseRef(null);
          setNotification({ message: "Neural State Reset.", type: 'info' });
      }
  };

  const handleShowCode = () => {
      const currentSession = sessions[currentSessionIndex];
      if (currentSession && focusedArtifactIndex !== null) {
          const artifact = currentSession.artifacts[focusedArtifactIndex];
          setDrawerState({ isOpen: true, mode: 'code', title: 'Source Code', data: artifact.html });
      }
  };

  const generateRevisionSession = useCallback(async (revisionText: string) => {
      const baseSession = sessions.find(s => s.id === baseRef?.sessionId);
      const baseArtifact = baseSession?.artifacts[baseRef?.artifactIndex ?? -1];
      if (!baseSession || !baseArtifact || baseArtifact.status !== 'complete') return;

      setIsLoading(true);
      const baseTime = Date.now();
      const sessionId = generateId();

      const approaches = [
          { name: 'Refine', guidance: 'Minimal change, polish hierarchy/spacing/type/micro-interactions. Keep 95% of the base DNA.' },
          { name: 'Reimagine', guidance: 'Bolder restyle (palette/type/materiality) while keeping purpose/content/structure. Keep 70% of the base DNA.' },
          { name: 'Restructure', guidance: 'Rework layout and information hierarchy while keeping purpose/content. Keep 50% of the base DNA.' }
      ];

      const placeholderArtifacts: Artifact[] = approaches.map((app, i) => ({
          id: `${sessionId}_${i}`,
          styleName: app.name,
          html: '',
          status: 'streaming',
      }));

      const newSession: Session = {
          id: sessionId,
          kind: 'revision',
          prompt: baseSession.prompt,
          timestamp: baseTime,
          artifacts: placeholderArtifacts,
          parentSessionId: baseSession.id,
          revisionNote: revisionText,
          brief: baseSession.brief
      };

      setSessions(prev => [...prev, newSession]);
      setCurrentSessionIndex(sessions.length);
      setFocusedArtifactIndex(null);

      try {
          const apiKey = process.env.GEMINI_API_KEY;
          if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
          const ai = new GoogleGenAI({ apiKey });

          const generateRevisionArtifact = async (artifact: Artifact, approach: {name: string, guidance: string}) => {
              try {
                  const prompt = `
You are UI/UX FLASH BY BOO. Revise an existing UI component while STRICTLY maintaining its core DNA.

BASE HTML:
<<<BASE_HTML
${baseArtifact.html}
BASE_HTML>>>

ORIGINAL UI REQUEST:
"${baseSession.prompt}"

USER REVISION INSTRUCTIONS:
"${revisionText}"

REVISION APPROACH:
"${approach.name}"
APPROACH GUIDANCE:
"${approach.guidance}"

Rules:
- **DNA INTEGRITY:** Do NOT change the core structure, logic, or content of the Base HTML unless explicitly requested by the revision instructions.
- Output ONLY HTML. No markdown or commentary.
- Complete HTML document starting with <!doctype html>.
- All CSS inside one <style> block.
- No external assets/libs, no network calls.
- Maintain a bleeding-edge tech, futuristic aesthetic.
- Contrast & Visibility: Ensure the components are not too dark. Use sufficient lightness, glowing accents, and high contrast so elements are clearly visible.

Return the revised HTML only.
                  `.trim();

                  const responseStream = await ai.models.generateContentStream({
                      model: 'gemini-3-flash-preview',
                      contents: [{ parts: [{ text: prompt }], role: "user" }],
                  });

                  let accumulatedHtml = '';
                  let lastUpdate = 0; // Force first update
                  for await (const chunk of responseStream) {
                      const text = chunk.text;
                      if (typeof text === 'string') {
                          accumulatedHtml += text;
                          const now = Date.now();
                          if (now - lastUpdate > 100) {
                              lastUpdate = now;
                              setSessions(prev => prev.map(sess => 
                                  sess.id === sessionId ? {
                                      ...sess,
                                      artifacts: sess.artifacts.map(art => 
                                          art.id === artifact.id ? { ...art, html: accumulatedHtml } : art
                                      )
                                  } : sess
                              ));
                          }
                      }
                  }
                  
                  let finalHtml = accumulatedHtml.trim();
                  if (finalHtml.startsWith("```html")) finalHtml = finalHtml.substring(7).trimStart();
                  if (finalHtml.startsWith("```")) finalHtml = finalHtml.substring(3).trimStart();
                  if (finalHtml.endsWith("```")) finalHtml = finalHtml.substring(0, finalHtml.length - 3).trimEnd();

                  setSessions(prev => prev.map(sess => 
                      sess.id === sessionId ? {
                          ...sess,
                          artifacts: sess.artifacts.map(art => 
                              art.id === artifact.id ? { ...art, html: finalHtml, status: finalHtml ? 'complete' : 'error' } : art
                          )
                      } : sess
                  ));

              } catch (e: any) {
                  console.error('Error generating revision artifact:', e);
                  setSessions(prev => prev.map(sess => 
                      sess.id === sessionId ? {
                          ...sess,
                          artifacts: sess.artifacts.map(art => 
                              art.id === artifact.id ? { ...art, html: `<div style="color: #ff6b6b; padding: 20px;">Error: ${e.message}</div>`, status: 'error' } : art
                          )
                      } : sess
                  ));
              }
          };

          await Promise.all(placeholderArtifacts.map((art, i) => generateRevisionArtifact(art, approaches[i])));

      } catch (e) {
          console.error("Fatal error in revision process", e);
      } finally {
          setIsLoading(false);
          setTimeout(() => inputRef.current?.focus(), 100);
      }
  }, [baseRef, sessions]);

  const handleSendMessage = useCallback(async (manualPrompt?: string) => {
    let finalPrompt = manualPrompt || inputValue;

    const trimmedInput = finalPrompt.trim();
    
    if (!trimmedInput || isLoading) return;
    if (!manualPrompt) setInputValue('');

    playTechSound('generate');

    if (inputMode === 'revise') {
        await generateRevisionSession(trimmedInput);
        return;
    }

    setIsLoading(true);
    const baseTime = Date.now();
    const sessionId = generateId();

    const placeholderArtifacts: Artifact[] = Array(3).fill(null).map((_, i) => ({
        id: `${sessionId}_${i}`,
        styleName: 'Designing...',
        html: '',
        status: 'streaming',
    }));

    const newSession: Session = {
        id: sessionId,
        kind: 'initial',
        prompt: trimmedInput,
        timestamp: baseTime,
        artifacts: placeholderArtifacts
    };

    setSessions(prev => [...prev, newSession]);
    setCurrentSessionIndex(sessions.length); 
    setFocusedArtifactIndex(null); 

    try {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
        const ai = new GoogleGenAI({ apiKey });

        const stylePrompt = `
You are UI/UX FLASH BY BOO's Core Architect.

Create EXACTLY 3 distinct conceptual design direction NAMES for the UI request below.

Hard rules:
- STRICT IP safeguard: do NOT use brand names, product names, famous artists, studios, or trademarked style labels.
- Use high-tech, cybernetic, or futuristic material metaphors.
- Names must be 2–5 words, Title Case.
- Names must be meaningfully different from each other.

Output requirements:
- Return ONLY valid JSON.
- Return EXACTLY this shape:
{"styles":["...","...","..."]}

UI REQUEST:
"${trimmedInput}"
        `.trim();

        const styleResponse = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: { role: 'user', parts: [{ text: stylePrompt }] }
        });

        let generatedStyles: string[] = [];
        const styleText = styleResponse.text || '{"styles":[]}';
        const jsonMatch = styleText.match(/\{[\s\S]*\}/);
        
        if (jsonMatch) {
            try {
                const parsed = JSON.parse(jsonMatch[0]);
                if (parsed.styles && Array.isArray(parsed.styles)) {
                    generatedStyles = parsed.styles;
                }
            } catch (e) {
                console.warn("Failed to parse styles, using fallbacks");
            }
        }

        if (!generatedStyles || generatedStyles.length < 3) {
            generatedStyles = [
                "Cybernetic Neural Grid",
                "Quantum Glass Interface",
                "Holographic Data Matrix"
            ];
        }
        
        generatedStyles = generatedStyles.slice(0, 3);

        setSessions(prev => prev.map(s => {
            if (s.id !== sessionId) return s;
            return {
                ...s,
                artifacts: s.artifacts.map((art, i) => ({
                    ...art,
                    styleName: generatedStyles[i]
                }))
            };
        }));

        const generateArtifact = async (artifact: Artifact, styleInstruction: string) => {
            try {
                const prompt = `
You are UI/UX FLASH BY BOO's Lead Engineer. Create a stunning, high-fidelity, bleeding-edge tech UI component for the request below.

UI REQUEST:
"${trimmedInput}"

CONCEPTUAL DIRECTION:
"${styleInstruction}"

VISUAL EXECUTION RULES:
1. Materiality: Use the specified conceptual direction to drive every CSS choice (e.g., shadows, borders, gradients, blend modes).
2. Typography: Use system fonts only (-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif). Pair a bold sans-serif with a refined monospace for data if needed.
3. Contrast & Visibility: Ensure the components are not too dark. Use sufficient lightness, glowing accents, and high contrast so elements are clearly visible and legible.
4. Motion: Include subtle, high-performance CSS animations (hover transitions, entry reveals).
5. Layout: Be bold with negative space and hierarchy. Avoid generic cards.
6. IP SAFEGUARD: No artist names or trademarks.

TECHNICAL REQUIREMENTS:
- Return ONLY a complete HTML document starting with <!doctype html>.
- Include a self-contained <style> block in the <head>.
- Do NOT include any external assets, libraries, or network calls (no external fonts, no external CSS/JS).
- Do NOT wrap the response in markdown fences (e.g., \`\`\`html). Return raw code.
          `.trim();
          
                const responseStream = await ai.models.generateContentStream({
                    model: 'gemini-3-flash-preview',
                    contents: [{ parts: [{ text: prompt }], role: "user" }],
                });

                let accumulatedHtml = '';
                let lastUpdate = 0; // Force first update
                for await (const chunk of responseStream) {
                    const text = chunk.text;
                    if (typeof text === 'string') {
                        accumulatedHtml += text;
                        const now = Date.now();
                        if (now - lastUpdate > 100) {
                            lastUpdate = now;
                            setSessions(prev => prev.map(sess => 
                                sess.id === sessionId ? {
                                    ...sess,
                                    artifacts: sess.artifacts.map(art => 
                                        art.id === artifact.id ? { ...art, html: accumulatedHtml } : art
                                    )
                                } : sess
                            ));
                        }
                    }
                }
                
                let finalHtml = accumulatedHtml.trim();
                if (finalHtml.startsWith('```html')) finalHtml = finalHtml.substring(7).trimStart();
                if (finalHtml.startsWith('```')) finalHtml = finalHtml.substring(3).trimStart();
                if (finalHtml.endsWith('```')) finalHtml = finalHtml.substring(0, finalHtml.length - 3).trimEnd();

                setSessions(prev => prev.map(sess => 
                    sess.id === sessionId ? {
                        ...sess,
                        artifacts: sess.artifacts.map(art => 
                            art.id === artifact.id ? { ...art, html: finalHtml, status: finalHtml ? 'complete' : 'error' } : art
                        )
                    } : sess
                ));

            } catch (e: any) {
                console.error('Error generating artifact:', e);
                setSessions(prev => prev.map(sess => 
                    sess.id === sessionId ? {
                        ...sess,
                        artifacts: sess.artifacts.map(art => 
                            art.id === artifact.id ? { ...art, html: `<div style="color: #ff6b6b; padding: 20px;">Error: ${e.message}</div>`, status: 'error' } : art
                        )
                    } : sess
                ));
            }
        };

        await Promise.all(placeholderArtifacts.map((art, i) => generateArtifact(art, generatedStyles[i])));

    } catch (e: any) {
        console.error("Fatal error in generation process", e);
        setNotification({ message: e.message || "An unexpected error occurred.", type: 'error' });
    } finally {
        setIsLoading(false);
        setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [inputValue, isLoading, sessions.length, inputMode, generateRevisionSession]);

  const handleRetryArtifact = useCallback(async (sessionId: string, artifactId: string) => {
      const session = sessions.find(s => s.id === sessionId);
      if (!session) return;
      const artifact = session.artifacts.find(a => a.id === artifactId);
      if (!artifact || artifact.status === 'streaming') return;

      let styleName = artifact.styleName;
      if (session.kind !== 'revision' && (!styleName || styleName === 'Designing...')) {
          styleName = 'Primary Pigment Gridwork';
      }

      setSessions(prev => prev.map(s => s.id === sessionId ? {
          ...s,
          artifacts: s.artifacts.map(a => a.id === artifactId ? { ...a, status: 'streaming', html: '', styleName } : a)
      } : s));

      try {
          const apiKey = process.env.GEMINI_API_KEY;
          if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
          const ai = new GoogleGenAI({ apiKey });

          let prompt = '';
          if (session.kind === 'revision') {
              const baseSession = sessions.find(s => s.id === session.parentSessionId);
              let baseArtifact: Artifact | undefined;
              
              if (baseSession && typeof baseSession.selectedArtifactIndex === 'number') {
                  baseArtifact = baseSession.artifacts[baseSession.selectedArtifactIndex];
              } else if (baseRef?.sessionId === session.parentSessionId) {
                  baseArtifact = baseSession?.artifacts[baseRef.artifactIndex];
              }

              if (!baseSession || !baseArtifact || baseArtifact.status !== 'complete') {
                  throw new Error("Base version not found—select a base again.");
              }

              const approaches: Record<string, string> = {
                  'Refine': 'Minimal change, polish hierarchy/spacing/type/micro-interactions.',
                  'Reimagine': 'Bolder restyle (palette/type/materiality) while keeping purpose/content.',
                  'Restructure': 'Rework layout and information hierarchy while keeping purpose/content.'
              };
              const guidance = approaches[styleName] || approaches['Refine'];

              prompt = `
You are UI/UX FLASH BY BOO. Revise an existing UI component.

BASE HTML:
<<<BASE_HTML
${baseArtifact.html}
BASE_HTML>>>

ORIGINAL UI REQUEST:
"${baseSession.prompt}"

USER REVISION INSTRUCTIONS:
"${session.revisionNote}"

REVISION APPROACH:
"${styleName}"
APPROACH GUIDANCE:
"${guidance}"

Rules:
- Output ONLY HTML. No markdown or commentary.
- Complete HTML document starting with <!doctype html>.
- All CSS inside one <style> block.
- No external assets/libs, no network calls.
- Preserve purpose; apply the revision instructions faithfully.
- Contrast & Visibility: Ensure the components are not too dark. Use sufficient lightness, glowing accents, and high contrast so elements are clearly visible.

Return the revised HTML only.
              `.trim();
          } else {
              prompt = `
You are UI/UX FLASH BY BOO’s Lead Engineer. Create a stunning, high-fidelity UI component for the request below.

UI REQUEST:
"${session.prompt}"

CONCEPTUAL DIRECTION:
"${styleName}"

VISUAL EXECUTION RULES:
1. Materiality: Use the specified conceptual direction to drive every CSS choice (e.g., shadows, borders, gradients, blend modes).
2. Typography: Use system fonts only (-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif). Pair a bold sans-serif with a refined monospace for data if needed.
3. Contrast & Visibility: Ensure the components are not too dark. Use sufficient lightness, glowing accents, and high contrast so elements are clearly visible and legible.
4. Motion: Include subtle, high-performance CSS animations (hover transitions, entry reveals).
5. Layout: Be bold with negative space and hierarchy. Avoid generic cards.
6. IP SAFEGUARD: No artist names or trademarks.

TECHNICAL REQUIREMENTS:
- Return ONLY a complete HTML document starting with <!doctype html>.
- Include a self-contained <style> block in the <head>.
- Do NOT include any external assets, libraries, or network calls (no external fonts, no external CSS/JS).
- Do NOT wrap the response in markdown fences (e.g., \`\`\`html). Return raw code.
              `.trim();
          }

          const responseStream = await ai.models.generateContentStream({
              model: 'gemini-3-flash-preview',
              contents: [{ parts: [{ text: prompt }], role: "user" }],
          });

          let accumulatedHtml = '';
          let lastUpdate = 0; // Force first update
          for await (const chunk of responseStream) {
              const text = chunk.text;
              if (typeof text === 'string') {
                  accumulatedHtml += text;
                  const now = Date.now();
                  if (now - lastUpdate > 100) {
                      lastUpdate = now;
                      setSessions(prev => prev.map(sess => 
                          sess.id === sessionId ? {
                              ...sess,
                              artifacts: sess.artifacts.map(art => 
                                  art.id === artifactId ? { ...art, html: accumulatedHtml } : art
                              )
                          } : sess
                      ));
                  }
              }
          }
          
          let finalHtml = accumulatedHtml.trim();
          if (finalHtml.startsWith("```html")) finalHtml = finalHtml.substring(7).trimStart();
          if (finalHtml.startsWith("```")) finalHtml = finalHtml.substring(3).trimStart();
          if (finalHtml.endsWith("```")) finalHtml = finalHtml.substring(0, finalHtml.length - 3).trimEnd();

          setSessions(prev => prev.map(sess => 
              sess.id === sessionId ? {
                  ...sess,
                  artifacts: sess.artifacts.map(art => 
                      art.id === artifactId ? { ...art, html: finalHtml, status: finalHtml ? 'complete' : 'error' } : art
                  )
              } : sess
          ));

      } catch (e: any) {
          console.error('Error retrying artifact:', e);
          setSessions(prev => prev.map(sess => 
              sess.id === sessionId ? {
                  ...sess,
                  artifacts: sess.artifacts.map(art => 
                      art.id === artifactId ? { ...art, html: `<div style="color: #ff6b6b; padding: 20px;">Error: ${e.message}</div>`, status: 'error' } : art
                  )
              } : sess
          ));
      }
  }, [sessions]);

  const handleExplain = useCallback(async () => {
      const currentSession = sessions[currentSessionIndex];
      if (!currentSession || focusedArtifactIndex === null) return;
      const artifact = currentSession.artifacts[focusedArtifactIndex];
      if (artifact.status !== 'complete') return;

      setDrawerState({ isOpen: true, mode: 'explain', title: 'Explain UI', data: null });
      setIsLoading(true);

      try {
          const apiKey = process.env.GEMINI_API_KEY;
          if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
          const ai = new GoogleGenAI({ apiKey });

          const prompt = `
You are UI/UX FLASH BY BOO's UX Explainer. Explain this UI to a beginner.

ORIGINAL REQUEST:
"${currentSession.prompt}"

${currentSession.brief ? `BRIEF:
${JSON.stringify(currentSession.brief, null, 2)}
` : ''}

HTML:
<<<HTML
${artifact.html}
HTML>>>

Return ONLY JSON matching this exact structure:
{
  "what_this_is": "1–2 sentences plain English",
  "why_it_feels_like_that": ["3 short bullets"],
  "what_to_try_next": [
    {"label":"Make it simpler","revision":"..."},
    {"label":"Make it more modern","revision":"..."},
    {"label":"Make the main button stand out","revision":"..."},
    {"label":"Add a second section","revision":"..."}
  ]
}

Rules:
- No developer jargon.
- Use human language: “big title”, “main button”, “spacing”, “contrast”.
          `.trim();

          const response = await ai.models.generateContent({
              model: 'gemini-3-flash-preview',
              contents: [{ parts: [{ text: prompt }], role: 'user' }],
              config: { 
                  responseMimeType: 'application/json',
                  responseSchema: {
                      type: Type.OBJECT,
                      properties: {
                          what_this_is: { type: Type.STRING },
                          why_it_feels_like_that: { 
                              type: Type.ARRAY,
                              items: { type: Type.STRING }
                          },
                          what_to_try_next: {
                              type: Type.ARRAY,
                              items: {
                                  type: Type.OBJECT,
                                  properties: {
                                      label: { type: Type.STRING },
                                      revision: { type: Type.STRING }
                                  },
                                  required: ["label", "revision"]
                              }
                          }
                      },
                      required: ["what_this_is", "why_it_feels_like_that", "what_to_try_next"]
                  }
              }
          });

          const jsonText = response.text?.trim() || '{}';
          let parsed: any = {};
          try {
              // Robust parsing: sometimes models wrap JSON in markdown blocks even with responseMimeType
              const cleanJson = jsonText.replace(/^```json\n?/, '').replace(/\n?```$/, '').trim();
              parsed = JSON.parse(cleanJson);
              
              // Ensure we have the required fields or show an error
              if (!parsed.what_this_is && !parsed.error) {
                  parsed = { error: "The AI returned an incomplete analysis. Please try again." };
              }
          } catch (e) {
              console.error("Failed to parse explain JSON", e);
              // Fallback if parsing fails but we have some text
              parsed = { error: "Failed to parse explanation. Please try again." };
          }
          setDrawerState(s => ({ ...s, data: parsed }));
      } catch (e) {
          console.error("Error explaining UI:", e);
          setDrawerState(s => ({ ...s, data: { error: "Failed to explain UI." } }));
      } finally {
          setIsLoading(false);
      }
  }, [sessions, currentSessionIndex, focusedArtifactIndex]);

  const handleSurpriseMe = () => {
      const currentPrompt = placeholders[placeholderIndex] || INITIAL_PLACEHOLDERS[0];
      if (!currentPrompt) {
          setNotification({ message: "No protocol available. Try again.", type: 'error' });
          return;
      }
      
      // Trigger confetti
      confetti({
          particleCount: 150,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#00E5FF', '#9D00FF', '#FF007F', '#FFFFFF']
      });

      setNotification({ message: "Neural Protocol Initiated...", type: 'protocol' });
      setInputValue(currentPrompt);
      handleSendMessage(currentPrompt);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !isLoading) {
      event.preventDefault();
      handleSendMessage();
    } else if (event.key === 'Tab' && !inputValue && !isLoading) {
        event.preventDefault();
        setInputValue(placeholders[placeholderIndex]);
    }
  };

  const nextItem = useCallback(() => {
      if (focusedArtifactIndex !== null) {
          if (focusedArtifactIndex < 2) setFocusedArtifactIndex(focusedArtifactIndex + 1);
      } else {
          if (currentSessionIndex < sessions.length - 1) setCurrentSessionIndex(currentSessionIndex + 1);
      }
  }, [currentSessionIndex, sessions.length, focusedArtifactIndex]);

  const prevItem = useCallback(() => {
      if (focusedArtifactIndex !== null) {
          if (focusedArtifactIndex > 0) setFocusedArtifactIndex(focusedArtifactIndex - 1);
      } else {
           if (currentSessionIndex > 0) setCurrentSessionIndex(currentSessionIndex - 1);
      }
  }, [currentSessionIndex, focusedArtifactIndex]);

  const isLoadingDrawer = isLoading && (drawerState.mode === 'variations' || drawerState.mode === 'explain') && (!drawerState.data || (drawerState.mode === 'variations' && componentVariations.length === 0));

  const hasStarted = sessions.length > 0 || isLoading;
  const currentSession = sessions[currentSessionIndex];

  let canGoBack = false;
  let canGoForward = false;

  if (hasStarted) {
      if (focusedArtifactIndex !== null) {
          canGoBack = focusedArtifactIndex > 0;
          canGoForward = focusedArtifactIndex < (currentSession?.artifacts.length || 0) - 1;
      } else {
          canGoBack = currentSessionIndex > 0;
          canGoForward = currentSessionIndex < sessions.length - 1;
      }
  }

  return (
    <>
        <SideDrawer 
            isOpen={drawerState.isOpen} 
            onClose={() => setDrawerState(s => ({...s, isOpen: false}))} 
            title={drawerState.title}
        >
            {isLoadingDrawer && (
                 <div className="loading-state">
                     <ThinkingIcon /> 
                     {drawerState.mode === 'explain' ? 'Analyzing UI...' : 'Designing variations...'}
                 </div>
            )}

            {drawerState.mode === 'explain' && (
                <div className="explain-view-container">
                    {drawerState.data?.error ? (
                        <div className="error-message" style={{textAlign: 'center', padding: '40px 0'}}>{drawerState.data.error}</div>
                    ) : drawerState.data?.what_this_is ? (
                        <div className="explain-content" style={{display: 'flex', flexDirection: 'column', gap: '24px'}}>
                            <div className="explain-section">
                                <h3>What this is</h3>
                                <p>{drawerState.data.what_this_is}</p>
                            </div>
                            <div className="explain-section">
                                <h3>Why it feels like that</h3>
                                <ul>
                                    {drawerState.data.why_it_feels_like_that?.map((bullet: string, i: number) => (
                                        <li key={i}>{bullet}</li>
                                    ))}
                                </ul>
                            </div>
                            <div className="explain-section">
                                <h3>What to try next</h3>
                                <div className="try-next-grid">
                                    {drawerState.data.what_to_try_next?.map((item: any, i: number) => (
                                        <button 
                                            key={i} 
                                            className="try-next-button"
                                            onClick={() => {
                                                setInputMode('revise');
                                                setInputValue(item.revision);
                                                setDrawerState(s => ({...s, isOpen: false}));
                                                setTimeout(() => inputRef.current?.focus(), 100);
                                            }}
                                        >
                                            {item.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    ) : null}
                </div>
            )}

            {drawerState.mode === 'history' && (
                <div className="history-container">
                    <div className="history-list">
                        {sessions.slice().reverse().map((session, idx) => (
                            <div key={session.id} className="history-item" onClick={() => {
                                playTechSound('click');
                                const originalIdx = sessions.length - 1 - idx;
                                setCurrentSessionIndex(originalIdx);
                                setFocusedArtifactIndex(null);
                                setDrawerState(s => ({...s, isOpen: false}));
                            }}>
                                <div className="history-item-header">
                                    <span className="history-date">{new Date(session.timestamp).toLocaleString()}</span>
                                    <span className="history-count">{session.artifacts.length} artifacts</span>
                                </div>
                                <div className="history-prompt">{session.prompt}</div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {drawerState.mode === 'code' && (
                <div className="code-view-container">
                    <div className="code-actions">
                         <button onClick={() => handleCopyCode(drawerState.data, false)}>
                             {isCopied ? <CheckIcon /> : <CopyIcon />}
                             {isCopied ? 'Copied' : 'Copy'}
                         </button>
                         <button onClick={() => handleDownload(drawerState.data, `flash-ui-source.html`)}>
                             <DownloadIcon /> Download
                         </button>
                    </div>
                    <pre className="code-block"><code>{drawerState.data}</code></pre>
                </div>
            )}
            
            {drawerState.mode === 'variations' && (
                <div className="sexy-grid">
                    {componentVariations.map((v, i) => (
                         <div key={i} className="sexy-card group">
                             <div className="sexy-preview">
                                 <iframe srcDoc={v.html} title={v.name} sandbox="allow-scripts allow-same-origin" />
                                 <div className="sexy-card-overlay">
                                     <button className="sexy-action-btn apply" onClick={() => applyVariation(v.html, false)}>
                                         <CheckIcon /> Apply
                                     </button>
                                     <button className="sexy-action-btn revise" onClick={() => applyVariation(v.html, true)}>
                                         <SparklesIcon /> Revise
                                     </button>
                                 </div>
                             </div>
                             <div className="sexy-label">{v.name}</div>
                         </div>
                    ))}
                </div>
            )}

            {drawerState.mode === 'save-to-folder' && (
                <div className="save-to-folder-container">
                    <div className="folder-list">
                        <button className="folder-item" onClick={() => {
                            setSavedArtifacts(prev => [...prev, {
                                id: drawerState.data.id,
                                name: currentSession?.prompt || 'Untitled',
                                html: drawerState.data.html,
                                folderId: null,
                                timestamp: Date.now()
                            }]);
                            setDrawerState(s => ({...s, isOpen: false}));
                        }}>
                            <FolderIcon /> Uncategorized
                        </button>
                        {folders.map(f => (
                            <button key={f.id} className="folder-item" onClick={() => {
                                setSavedArtifacts(prev => [...prev, {
                                    id: drawerState.data.id,
                                    name: currentSession?.prompt || 'Untitled',
                                    html: drawerState.data.html,
                                    folderId: f.id,
                                    timestamp: Date.now()
                                }]);
                                setDrawerState(s => ({...s, isOpen: false}));
                            }}>
                                <FolderIcon /> {f.name}
                            </button>
                        ))}
                    </div>
                    <div className="create-folder-section">
                        <input 
                            type="text" 
                            placeholder="New Folder Name" 
                            value={newFolderName}
                            onChange={(e) => setNewFolderName(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && newFolderName.trim()) {
                                    setFolders(prev => [...prev, { id: generateId(), name: newFolderName.trim() }]);
                                    setNewFolderName('');
                                }
                            }}
                        />
                        <button onClick={() => {
                            if (newFolderName.trim()) {
                                setFolders(prev => [...prev, { id: generateId(), name: newFolderName.trim() }]);
                                setNewFolderName('');
                            }
                        }}>
                            <PlusIcon /> Create
                        </button>
                    </div>
                </div>
            )}

            {drawerState.mode === 'library' && (
                <div className="library-container">
                    <div className="library-folders">
                        <h3>Folders</h3>
                        <div className="folder-list">
                            <button className="folder-item">
                                <FolderIcon /> All Artifacts
                            </button>
                            {folders.map(f => (
                                <div key={f.id} className="folder-item-wrapper">
                                    {renamingFolderId === f.id ? (
                                        <input
                                            type="text"
                                            className="folder-item renaming-input"
                                            value={renamingFolderName}
                                            onChange={(e) => setRenamingFolderName(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    if (renamingFolderName.trim()) {
                                                        setFolders(prev => prev.map(folder => folder.id === f.id ? { ...folder, name: renamingFolderName.trim() } : folder));
                                                    }
                                                    setRenamingFolderId(null);
                                                } else if (e.key === 'Escape') {
                                                    setRenamingFolderId(null);
                                                }
                                            }}
                                            onBlur={() => {
                                                if (renamingFolderName.trim()) {
                                                    setFolders(prev => prev.map(folder => folder.id === f.id ? { ...folder, name: renamingFolderName.trim() } : folder));
                                                }
                                                setRenamingFolderId(null);
                                            }}
                                            autoFocus
                                        />
                                    ) : (
                                        <button className="folder-item" onClick={() => {
                                            // Select folder to view artifacts (not implemented yet, just showing all for now)
                                        }}>
                                            <FolderIcon /> {f.name}
                                        </button>
                                    )}
                                    <button className="delete-folder-btn" style={{color: 'var(--text-primary)', background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.2)'}} onClick={() => {
                                        setRenamingFolderId(f.id);
                                        setRenamingFolderName(f.name);
                                    }}>Rename</button>
                                    <button className="delete-folder-btn" onClick={() => {
                                        setFolders(prev => prev.filter(folder => folder.id !== f.id));
                                        setSavedArtifacts(prev => prev.map(art => art.folderId === f.id ? { ...art, folderId: null } : art));
                                    }}>Delete</button>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="library-artifacts">
                        <h3>Saved Artifacts</h3>
                        <div className="sexy-grid">
                            {savedArtifacts.map(art => (
                                <div key={art.id} className="sexy-card" onClick={() => {
                                    // Load artifact logic
                                    const newSession: Session = {
                                        id: generateId(),
                                        kind: 'initial',
                                        prompt: art.name,
                                        timestamp: Date.now(),
                                        artifacts: [{
                                            id: art.id,
                                            styleName: 'Loaded from Vault',
                                            html: art.html,
                                            status: 'complete'
                                        }]
                                    };
                                    setSessions(prev => [...prev, newSession]);
                                    setCurrentSessionIndex(sessions.length);
                                    setFocusedArtifactIndex(0);
                                    setDrawerState(s => ({...s, isOpen: false}));
                                }}>
                                    <div className="sexy-preview">
                                        <iframe srcDoc={art.html} title={art.name} sandbox="allow-scripts allow-same-origin" />
                                    </div>
                                    <div className="sexy-label">{art.name}</div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </SideDrawer>

        <div className="immersive-app">
            {isBooting && <BootSequence onComplete={() => setIsBooting(false)} />}
            <StarfieldBackground 
                amount={1500}
                speed={40}
                maxDepth={1000}
                maxSize={2.5}
                followMouse={true}
            />

            <header className="app-header">
                <div className="header-actions">
                    <button className="library-nav-button" onClick={() => { playTechSound('click'); setDrawerState({ isOpen: true, mode: 'history', title: 'Neural Logs', data: null }); }}>
                        <ClockIcon /> History
                    </button>
                    <button className="library-nav-button" onClick={() => { playTechSound('click'); setDrawerState({ isOpen: true, mode: 'library', title: 'Data Vault', data: null }); }}>
                        <LibraryIcon /> Vault
                    </button>
                </div>
            </header>

            {notification && (
                <div className={`global-error-toast type-${notification.type}`} onClick={() => setNotification(null)}>
                    <div className="error-content">
                        {notification.type === 'protocol' && (
                            <div className="protocol-sidebar">
                                <SparklesIcon />
                            </div>
                        )}
                        {notification.type !== 'protocol' && (notification.type === 'error' ? <InfoIcon /> : <SparklesIcon />)}
                        <span>{notification.message}</span>
                    </div>
                    <button className="close-error" onClick={() => setNotification(null)}>×</button>
                </div>
            )}

            <div className={`stage-container ${focusedArtifactIndex !== null ? 'mode-focus' : 'mode-split'}`}>
                 <div className={`empty-state ${hasStarted ? 'fade-out' : ''}`}>
                     <div className="empty-content">
                         <h1>UI/UX FLASH BY BOO</h1>
                         <p>Compile prompts into bleeding-edge interfaces</p>
                         <button 
                             className="surprise-button" 
                             onClick={(e) => { 
                                 e.stopPropagation(); 
                                 playTechSound('click'); 
                                 handleSurpriseMe(); 
                             }} 
                             disabled={isLoading}
                         >
                             <SparklesIcon /> Execute Random Protocol
                         </button>
                     </div>
                 </div>

                {sessions.map((session, sIndex) => {
                    let positionClass = 'hidden';
                    if (sIndex === currentSessionIndex) positionClass = 'active-session';
                    else if (sIndex < currentSessionIndex) positionClass = 'past-session';
                    else if (sIndex > currentSessionIndex) positionClass = 'future-session';
                    
                    return (
                        <div key={session.id} className={`session-group ${positionClass}`}>
                            <div className="artifact-grid" ref={sIndex === currentSessionIndex ? gridScrollRef : null}>
                                {session.artifacts.map((artifact, aIndex) => {
                                    const isFocused = focusedArtifactIndex === aIndex;
                                    const isBase = baseRef?.sessionId === session.id && baseRef?.artifactIndex === aIndex;
                                    
                                    return (
                                        <ArtifactCard 
                                            key={artifact.id}
                                            artifact={artifact}
                                            isFocused={isFocused}
                                            isBase={isBase}
                                            index={aIndex}
                                            onClick={() => { playTechSound('click'); setFocusedArtifactIndex(aIndex); }}
                                            onRetry={() => { playTechSound('click'); handleRetryArtifact(session.id, artifact.id); }}
                                        />
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
            </div>

             {canGoBack && (
                <button className="nav-handle left" onClick={() => { playTechSound('click'); prevItem(); }} aria-label="Previous">
                    <ArrowLeftIcon />
                </button>
             )}
             {canGoForward && (
                <button className="nav-handle right" onClick={() => { playTechSound('click'); nextItem(); }} aria-label="Next">
                    <ArrowRightIcon />
                </button>
             )}

            <div className={`action-bar ${focusedArtifactIndex !== null ? 'visible' : ''}`}>
                 <div className="active-prompt-label">
                    {currentSession?.prompt}
                 </div>
                 <div className="action-buttons">
                    <button 
                        className={`base-button ${baseRef?.sessionId === currentSession?.id && baseRef?.artifactIndex === focusedArtifactIndex ? 'is-active' : ''}`}
                        onClick={() => { playTechSound('click'); commitFocusedAsBase(); }} 
                        disabled={currentSession?.artifacts[focusedArtifactIndex || 0]?.status !== 'complete'}
                    >
                        {baseRef?.sessionId === currentSession?.id && baseRef?.artifactIndex === focusedArtifactIndex ? <LockIcon /> : <CheckIcon />}
                        {baseRef?.sessionId === currentSession?.id && baseRef?.artifactIndex === focusedArtifactIndex ? 'Base DNA Locked' : 'Use as Base'}
                    </button>
                    {(baseRef || baseHistory.length > 0) && (
                        <button onClick={() => { playTechSound('click'); undoBase(); }}>
                            <RotateCcwIcon /> Undo
                        </button>
                    )}
                    <button onClick={() => { playTechSound('click'); setFocusedArtifactIndex(null); }}>
                        <GridIcon /> Grid View
                    </button>
                    <button onClick={() => { playTechSound('click'); setIsVariationsModalOpen(true); }} disabled={isLoading}>
                        <SparklesIcon /> Variations
                    </button>
                    <button onClick={() => { playTechSound('click'); handleExplain(); }} disabled={isLoading}>
                        <InfoIcon /> Explain
                    </button>
                    <button onClick={() => {
                        playTechSound('click');
                        const art = currentSession.artifacts[focusedArtifactIndex || 0];
                        setDrawerState({ isOpen: true, mode: 'save-to-folder', title: 'Save to Vault', data: art });
                    }}>
                        <HeartIcon /> Vault
                    </button>
                    <button onClick={() => { playTechSound('click'); handleShowCode(); }}>
                        <CodeIcon /> Source
                    </button>
                    <button onClick={() => {
                        playTechSound('click');
                        const art = currentSession.artifacts[focusedArtifactIndex || 0];
                        handleCopyCode(art.html, true);
                    }}>
                        {isActionBarCopied ? <CheckIcon /> : <CopyIcon />} {isActionBarCopied ? 'Copied' : 'Copy'}
                    </button>
                    <button onClick={() => {
                        playTechSound('click');
                        const art = currentSession.artifacts[focusedArtifactIndex || 0];
                        handleDownload(art.html, `flash-ui-${art.id}.html`);
                    }}>
                        <DownloadIcon /> Download
                    </button>
                 </div>
            </div>

            <div className="floating-input-container">
                <button className="lcars-surprise-btn" onClick={handleSurpriseMe} disabled={isLoading}>
                    <SparklesIcon />
                </button>
                <div className={`input-wrapper ${isLoading ? 'loading' : ''}`}>
                    {(!inputValue && !isLoading) && (
                        <div className="animated-placeholder" key={placeholderIndex}>
                            <span className="placeholder-text">{placeholders[placeholderIndex]}</span>
                            <span className="tab-hint">Tab</span>
                        </div>
                    )}
                    {!isLoading ? (
                        <input 
                            ref={inputRef}
                            type="text" 
                            value={inputValue} 
                            onChange={handleInputChange} 
                            onKeyDown={handleKeyDown} 
                            disabled={isLoading} 
                        />
                    ) : (
                        <div className="input-generating-label">
                            <span className="generating-prompt-text">{currentSession?.prompt}</span>
                            <ThinkingIcon />
                        </div>
                    )}
                    <button className="send-button" onClick={() => { playTechSound('click'); handleSendMessage(); }} disabled={isLoading || !inputValue.trim()}>
                        <ArrowUpIcon />
                    </button>
                </div>
            </div>
        </div>

        {isVariationsModalOpen && (
            <div className="modal-overlay">
                <div className="modal-content variations-modal">
                    <h2>Variation Settings</h2>
                    
                    <div className="form-group">
                        <label>What style do you want the variations in?</label>
                        <select value={variationStyle} onChange={e => setVariationStyle(e.target.value)}>
                            <option value="Custom">Custom...</option>
                            <option value="Cyberpunk">Cyberpunk</option>
                            <option value="Minimalist">Minimalist</option>
                            <option value="Neumorphic">Neumorphic</option>
                            <option value="Glassmorphism">Glassmorphism</option>
                            <option value="Retro/Synthwave">Retro/Synthwave</option>
                        </select>
                        {variationStyle === 'Custom' && (
                            <input 
                                type="text" 
                                placeholder="Describe your custom style..." 
                                value={customVariationStyle} 
                                onChange={e => setCustomVariationStyle(e.target.value)}
                                className="custom-input"
                            />
                        )}
                    </div>

                    <div className="form-group">
                        <label>What theme do you want?</label>
                        <select value={variationTheme} onChange={e => setVariationTheme(e.target.value)}>
                            <option value="Custom">Custom...</option>
                            <option value="Dark">Dark</option>
                            <option value="Light">Light</option>
                            <option value="High Contrast">High Contrast</option>
                        </select>
                        {variationTheme === 'Custom' && (
                            <input 
                                type="text" 
                                placeholder="Describe your custom theme..." 
                                value={customVariationTheme} 
                                onChange={e => setCustomVariationTheme(e.target.value)}
                                className="custom-input"
                            />
                        )}
                    </div>

                    <div className="modal-actions">
                        <button className="btn-secondary" onClick={() => setIsVariationsModalOpen(false)}>Cancel</button>
                        <button className="btn-primary" onClick={() => {
                            setIsVariationsModalOpen(false);
                            handleGenerateVariations(
                                variationStyle === 'Custom' ? customVariationStyle : variationStyle,
                                variationTheme === 'Custom' ? customVariationTheme : variationTheme
                            );
                        }}>Generate Variations</button>
                    </div>
                </div>
            </div>
        )}
    </>
  );
}

const rootElement = document.getElementById('root');
if (rootElement) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>
  );
}
