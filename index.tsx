/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

//Vibe coded by ammaar@google.com

import { GoogleGenAI } from '@google/genai';
import React, { useState, useCallback, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom/client';

import { Artifact, Session, ComponentVariation, LayoutOption, QuickBrief, Folder, SavedArtifact } from './types';
import { INITIAL_PLACEHOLDERS } from './constants';
import { generateId } from './utils';

import DottedGlowBackground from './components/DottedGlowBackground';
import ArtifactCard from './components/ArtifactCard';
import SideDrawer from './components/SideDrawer';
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
    FolderIcon,
    TrashIcon,
    EditIcon,
    HistoryIcon,
    XIcon
} from './components/Icons';

function App() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [currentSessionIndex, setCurrentSessionIndex] = useState<number>(-1);
  const [focusedArtifactIndex, setFocusedArtifactIndex] = useState<number | null>(null);
  
  const [inputValue, setInputValue] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [placeholders, setPlaceholders] = useState<string[]>(INITIAL_PLACEHOLDERS);
  
  const [drawerState, setDrawerState] = useState<{
      isOpen: boolean;
      mode: 'code' | 'variations' | 'explain' | 'library' | 'history' | null;
      title: string;
      data: any; 
  }>({ isOpen: false, mode: null, title: '', data: null });

  const [folders, setFolders] = useState<Folder[]>([{ id: 'uncategorized', name: 'Uncategorized' }]);
  const [savedArtifacts, setSavedArtifacts] = useState<SavedArtifact[]>([]);

  const [inputMode, setInputMode] = useState<'prompt' | 'revise'>('prompt');
  const [baseRef, setBaseRef] = useState<{ sessionId: string; artifactIndex: number } | null>(null);
  const [composerMode, setComposerMode] = useState<'quick' | 'pro'>('pro');

  const [quickBrief, setQuickBrief] = useState<QuickBrief>({
      type: 'not_sure',
      goal: '',
      vibes: [],
      colors: [],
      includes: []
  });

  const toggleQuickArrayItem = (field: 'vibes' | 'colors' | 'includes', value: string) => {
      setQuickBrief(prev => {
          const arr = prev[field];
          if (arr.includes(value)) return { ...prev, [field]: arr.filter(v => v !== value) };
          return { ...prev, [field]: [...arr, value] };
      });
  };

  const [componentVariations, setComponentVariations] = useState<ComponentVariation[]>([]);
  const [isCopied, setIsCopied] = useState(false);
  const [isActionBarCopied, setIsActionBarCopied] = useState(false);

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
              const apiKey = process.env.API_KEY;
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
      try {
        await navigator.clipboard.writeText(text);
        if (isFromActionBar) {
            setIsActionBarCopied(true);
            setTimeout(() => setIsActionBarCopied(false), 2000);
        } else {
            setIsCopied(true);
            setTimeout(() => setIsCopied(false), 2000);
        }
      } catch (e) {
          console.error("Failed to copy", e);
      }
  };

  const handleGenerateVariations = useCallback(async () => {
    const currentSession = sessions[currentSessionIndex];
    if (!currentSession || focusedArtifactIndex === null) return;
    const currentArtifact = currentSession.artifacts[focusedArtifactIndex];

    setIsLoading(true);
    setComponentVariations([]);
    setDrawerState({ isOpen: true, mode: 'variations', title: 'Variations', data: currentArtifact.id });

    try {
        const apiKey = process.env.API_KEY;
        if (!apiKey) throw new Error("API_KEY is not configured.");
        const ai = new GoogleGenAI({ apiKey });

        const prompt = `
You are a master UI/UX designer. Generate 3 RADICAL CONCEPTUAL VARIATIONS of: "${currentSession.prompt}".

**STRICT IP SAFEGUARD:**
No names of artists. 
Instead, describe the *Physicality* and *Material Logic* of the UI.

**CREATIVE GUIDANCE (Use these as EXAMPLES of how to describe style, but INVENT YOUR OWN):**
1. Example: "Asymmetrical Primary Grid" (Heavy black strokes, rectilinear structure, flat primary pigments, high-contrast white space).
2. Example: "Suspended Kinetic Mobile" (Delicate wire-thin connections, floating organic primary shapes, slow-motion balance, white-void background).
3. Example: "Grainy Risograph Press" (Overprinted translucent inks, dithered grain textures, monochromatic color depth, raw paper substrate).
4. Example: "Volumetric Spectral Fluid" (Generative morphing gradients, soft-focus diffusion, bioluminescent light sources, spectral chromatic aberration).

**YOUR TASK:**
For EACH variation:
- Invent a unique design persona name based on a NEW physical metaphor.
- Rewrite the prompt to fully adopt that metaphor's visual language.
- Generate high-fidelity HTML/CSS.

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

  const applyVariation = (html: string) => {
      if (focusedArtifactIndex === null) return;
      setSessions(prev => prev.map((sess, i) => 
          i === currentSessionIndex ? {
              ...sess,
              artifacts: sess.artifacts.map((art, j) => 
                j === focusedArtifactIndex ? { ...art, html, status: 'complete' } : art
              )
          } : sess
      ));
      setDrawerState(s => ({ ...s, isOpen: false }));
  };

  const commitFocusedAsBase = () => {
      const currentSession = sessions[currentSessionIndex];
      if (!currentSession || focusedArtifactIndex === null) return;
      
      const artifact = currentSession.artifacts[focusedArtifactIndex];
      if (artifact.status !== 'complete') return;

      setSessions(prev => prev.map((sess, i) => 
          i === currentSessionIndex ? { ...sess, selectedArtifactIndex: focusedArtifactIndex } : sess
      ));
      
      setBaseRef({ sessionId: currentSession.id, artifactIndex: focusedArtifactIndex });
      setInputMode('revise');
      setFocusedArtifactIndex(null); // Optional: close focus mode to show grid, or keep it open. Let's close it to show the badge.
      setTimeout(() => inputRef.current?.focus(), 100);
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
          { name: 'Refine', guidance: 'Minimal change, polish hierarchy/spacing/type/micro-interactions.' },
          { name: 'Reimagine', guidance: 'Bolder restyle (palette/type/materiality) while keeping purpose/content.' },
          { name: 'Restructure', guidance: 'Rework layout and information hierarchy while keeping purpose/content.' }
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
          const apiKey = process.env.API_KEY;
          if (!apiKey) throw new Error("API_KEY is not configured.");
          const ai = new GoogleGenAI({ apiKey });

          const generateRevisionArtifact = async (artifact: Artifact, approach: {name: string, guidance: string}) => {
              try {
                  const prompt = `
You are Flash UI. Revise an existing UI component.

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
- Output ONLY HTML. No markdown or commentary.
- Complete HTML document starting with <!doctype html>.
- All CSS inside one <style> block.
- No external assets/libs, no network calls.
- Preserve purpose; apply the revision instructions faithfully.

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
    let finalBrief: any = undefined;

    if (composerMode === 'quick' && !manualPrompt) {
        if (!quickBrief.goal.trim()) return;
        setIsLoading(true);
        try {
            const apiKey = process.env.API_KEY;
            if (!apiKey) throw new Error("API_KEY is not configured.");
            const ai = new GoogleGenAI({ apiKey });

            const interpreterPrompt = `
You are Flash UI’s UX translator. Convert beginner-friendly inputs into a clear UI brief and a single generation prompt.

Beginner inputs:
- What they are making: "${quickBrief.type}" (screen/section/form/popup/navigation/card/not_sure)
- Goal: "${quickBrief.goal}"
- Vibe words: "${quickBrief.vibes.join(', ') || 'none'}" (comma-separated)
- Color hints: "${quickBrief.colors.join(', ') || 'none'}" (comma-separated or "none")
- Must-include items: "${quickBrief.includes.join(', ') || 'none'}" (comma-separated or "none")

Hard rules:
- Use plain language. Avoid developer jargon.
- Do NOT mention brand names, trademarks, famous artists, studios, or trademarked style labels.
- Make the prompt specific and actionable: layout, content, hierarchy, and interaction states (as appropriate).
- Keep it to ONE component/screen/section as requested.

Return ONLY valid JSON with exactly this structure:
{
  "brief": {
    "component": "plain description",
    "key_sections": ["..."],
    "must_include": ["..."],
    "tone": ["..."],
    "interaction_states": ["..."],
    "accessibility": ["..."]
  },
  "prompt": "A single natural-language prompt used to generate the UI."
}
No extra text.
            `.trim();

            const response = await ai.models.generateContent({
                model: 'gemini-3-flash-preview',
                contents: { role: 'user', parts: [{ text: interpreterPrompt }] }
            });

            const text = response.text || '';
            const jsonMatch = text.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                const parsed = JSON.parse(jsonMatch[0]);
                if (parsed.prompt && parsed.brief) {
                    finalPrompt = parsed.prompt;
                    finalBrief = parsed.brief;
                } else {
                    throw new Error("Invalid JSON structure returned by interpreter.");
                }
            } else {
                throw new Error("No JSON found in interpreter response.");
            }
        } catch (e) {
            console.error("Quick mode interpreter failed, falling back to raw goal.", e);
            finalPrompt = quickBrief.goal; // Fallback
        }
    }

    const trimmedInput = finalPrompt.trim();
    
    if (!trimmedInput || isLoading) return;
    if (!manualPrompt && composerMode === 'pro') setInputValue('');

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
        artifacts: placeholderArtifacts,
        brief: finalBrief
    };

    setSessions(prev => [...prev, newSession]);
    setCurrentSessionIndex(sessions.length); 
    setFocusedArtifactIndex(null); 

    try {
        const apiKey = process.env.API_KEY;
        if (!apiKey) throw new Error("API_KEY is not configured.");
        const ai = new GoogleGenAI({ apiKey });

        const stylePrompt = `
You are Flash UI’s Style Director.

Create EXACTLY 3 distinct conceptual design direction NAMES for the UI request below.

Hard rules:
- STRICT IP safeguard: do NOT use brand names, product names, famous artists, studios, or trademarked style labels.
- Use physical/material/process metaphors.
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
                "Primary Pigment Gridwork",
                "Tactile Risograph Layering",
                "Kinetic Silhouette Balance"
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
You are Flash UI’s Lead Engineer. Create a stunning, high-fidelity UI component for the request below.

UI REQUEST:
"${trimmedInput}"

CONCEPTUAL DIRECTION:
"${styleInstruction}"

VISUAL EXECUTION RULES:
1. Materiality: Use the specified conceptual direction to drive every CSS choice (e.g., shadows, borders, gradients, blend modes).
2. Typography: Use system fonts only (-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif). Pair a bold sans-serif with a refined monospace for data if needed.
3. Motion: Include subtle, high-performance CSS animations (hover transitions, entry reveals).
4. Layout: Be bold with negative space and hierarchy. Avoid generic cards.
5. IP SAFEGUARD: No artist names or trademarks.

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

    } catch (e) {
        console.error("Fatal error in generation process", e);
    } finally {
        setIsLoading(false);
        setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [inputValue, isLoading, sessions.length, composerMode, quickBrief, inputMode, generateRevisionSession]);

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
          const apiKey = process.env.API_KEY;
          if (!apiKey) throw new Error("API_KEY is not configured.");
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
You are Flash UI. Revise an existing UI component.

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

Return the revised HTML only.
              `.trim();
          } else {
              prompt = `
You are Flash UI’s Lead Engineer. Create a stunning, high-fidelity UI component for the request below.

UI REQUEST:
"${session.prompt}"

CONCEPTUAL DIRECTION:
"${styleName}"

VISUAL EXECUTION RULES:
1. Materiality: Use the specified conceptual direction to drive every CSS choice (e.g., shadows, borders, gradients, blend modes).
2. Typography: Use system fonts only (-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif). Pair a bold sans-serif with a refined monospace for data if needed.
3. Motion: Include subtle, high-performance CSS animations (hover transitions, entry reveals).
4. Layout: Be bold with negative space and hierarchy. Avoid generic cards.
5. IP SAFEGUARD: No artist names or trademarks.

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
          const apiKey = process.env.API_KEY;
          if (!apiKey) throw new Error("API_KEY is not configured.");
          const ai = new GoogleGenAI({ apiKey });

          const prompt = `
You are Flash UI's UX Explainer. Explain this UI to a beginner.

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
              config: { responseMimeType: 'application/json' }
          });

          const jsonText = response.text?.trim() || '{}';
          let parsed = {};
          try {
              parsed = JSON.parse(jsonText);
          } catch (e) {
              console.error("Failed to parse explain JSON", e);
          }
          setDrawerState(s => ({ ...s, data: parsed }));
      } catch (e) {
          console.error("Error explaining UI:", e);
          setDrawerState(s => ({ ...s, data: { error: "Failed to explain UI." } }));
      } finally {
          setIsLoading(false);
      }
  }, [sessions, currentSessionIndex, focusedArtifactIndex]);

  const handleSaveArtifact = useCallback((folderId: string) => {
      const currentSession = sessions[currentSessionIndex];
      if (!currentSession || focusedArtifactIndex === null) return;
      const artifact = currentSession.artifacts[focusedArtifactIndex];
      if (artifact.status !== 'complete') return;

      const newSaved: SavedArtifact = {
          id: generateId(),
          folderId,
          html: artifact.html,
          prompt: currentSession.prompt,
          timestamp: Date.now()
      };
      setSavedArtifacts(prev => [...prev, newSaved]);
      setDrawerState({ isOpen: true, mode: 'library', title: 'Alchemy Vault', data: null });
  }, [sessions, currentSessionIndex, focusedArtifactIndex]);

  const handleCreateFolder = useCallback((name: string) => {
      if (!name.trim()) return;
      setFolders(prev => [...prev, { id: generateId(), name: name.trim() }]);
  }, []);

  const handleRenameFolder = useCallback((id: string, newName: string) => {
      if (!newName.trim() || id === 'uncategorized') return;
      setFolders(prev => prev.map(f => f.id === id ? { ...f, name: newName.trim() } : f));
  }, []);

  const handleDeleteFolder = useCallback((id: string) => {
      if (id === 'uncategorized') return;
      setFolders(prev => prev.filter(f => f.id !== id));
      setSavedArtifacts(prev => prev.map(sa => sa.folderId === id ? { ...sa, folderId: 'uncategorized' } : sa));
  }, []);

  const handleSurpriseMe = () => {
      const currentPrompt = placeholders[placeholderIndex];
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

  const isLoadingDrawer = isLoading && drawerState.mode === 'variations' && componentVariations.length === 0;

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
        <div className={`top-nav ${hasStarted ? 'visible' : 'hidden'}`}>
            <button className="icon-button" onClick={() => setDrawerState({ isOpen: true, mode: 'history', title: 'Thread History', data: null })} aria-label="History">
                <HistoryIcon /> History
            </button>
        </div>
        <a href="https://x.com/ammaar" target="_blank" rel="noreferrer" className={`creator-credit ${hasStarted ? 'hide-on-mobile' : ''}`}>
            created by @ammaar
        </a>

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
                <div className="history-view-container">
                    {sessions.length === 0 ? (
                        <div className="empty-history">No generations yet.</div>
                    ) : (
                        <div className="history-timeline">
                            {sessions.map((session, index) => (
                                <div 
                                    key={session.id} 
                                    className={`history-item ${index === currentSessionIndex ? 'active' : ''}`}
                                    onClick={() => {
                                        setCurrentSessionIndex(index);
                                        setFocusedArtifactIndex(null);
                                        setDrawerState(s => ({...s, isOpen: false}));
                                    }}
                                >
                                    <div className="history-item-marker"></div>
                                    <div className="history-item-content">
                                        <div className="history-prompt">{session.prompt}</div>
                                        <div className="history-meta">
                                            {session.artifacts.length} variant{session.artifacts.length !== 1 ? 's' : ''} • {new Date(session.timestamp).toLocaleTimeString()}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {drawerState.mode === 'library' && (
                <div className="library-view-container">
                    <div className="library-header-actions">
                        <button className="create-folder-btn" onClick={() => {
                            const name = prompt("New folder name:");
                            if (name) handleCreateFolder(name);
                        }}>+ New Folder</button>
                    </div>
                    <div className="folders-list">
                        {folders.map(folder => (
                            <div key={folder.id} className="folder-item">
                                <div className="folder-header">
                                    <div className="folder-title">
                                        <FolderIcon /> {folder.name}
                                    </div>
                                    {folder.id !== 'uncategorized' && (
                                        <div className="folder-actions">
                                            <button onClick={() => {
                                                const newName = prompt("Rename folder:", folder.name);
                                                if (newName) handleRenameFolder(folder.id, newName);
                                            }}><EditIcon /></button>
                                            <button onClick={() => {
                                                if (confirm("Delete this folder? Artifacts will be moved to Uncategorized.")) {
                                                    handleDeleteFolder(folder.id);
                                                }
                                            }}><TrashIcon /></button>
                                        </div>
                                    )}
                                </div>
                                <div className="folder-artifacts">
                                    {savedArtifacts.filter(sa => sa.folderId === folder.id).map(sa => (
                                        <div key={sa.id} className="saved-artifact-card" onClick={() => {
                                            // Handle opening saved artifact
                                        }}>
                                            <div className="saved-preview">
                                                <iframe srcDoc={sa.html} title={sa.id} sandbox="allow-scripts allow-same-origin" />
                                            </div>
                                            <div className="saved-label">{sa.prompt}</div>
                                        </div>
                                    ))}
                                    {savedArtifacts.filter(sa => sa.folderId === folder.id).length === 0 && (
                                        <div className="empty-folder">Empty</div>
                                    )}
                                </div>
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
                         <div key={i} className="sexy-card" onClick={() => applyVariation(v.html)}>
                             <div className="sexy-preview">
                                 <iframe srcDoc={v.html} title={v.name} sandbox="allow-scripts allow-same-origin" />
                             </div>
                             <div className="sexy-label">{v.name}</div>
                         </div>
                    ))}
                </div>
            )}
        </SideDrawer>

        <div className="immersive-app">
            <DottedGlowBackground 
                gap={24} 
                radius={1.5} 
                color="rgba(255, 255, 255, 0.02)" 
                glowColor="rgba(255, 255, 255, 0.15)" 
                speedScale={0.5} 
            />

            <div className={`stage-container ${focusedArtifactIndex !== null ? 'mode-focus' : 'mode-split'}`}>
                 <div className={`empty-state ${hasStarted ? 'fade-out' : ''}`}>
                     <div className="empty-content">
                         <h1>Flash UI</h1>
                         <p>Creative UI generation in a flash</p>
                         <button className="surprise-button" onClick={handleSurpriseMe} disabled={isLoading}>
                             <SparklesIcon /> Surprise Me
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
                                            onClick={() => setFocusedArtifactIndex(aIndex)}
                                            onRetry={() => handleRetryArtifact(session.id, artifact.id)}
                                        />
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
            </div>

             {canGoBack && (
                <button className="nav-handle left" onClick={prevItem} aria-label="Previous">
                    <ArrowLeftIcon />
                </button>
             )}
             {canGoForward && (
                <button className="nav-handle right" onClick={nextItem} aria-label="Next">
                    <ArrowRightIcon />
                </button>
             )}

            <div className={`action-bar ${focusedArtifactIndex !== null ? 'visible' : ''}`}>
                 <div className="active-prompt-label">
                    {currentSession?.prompt}
                 </div>
                 <div className="action-buttons">
                    <button 
                        className="base-button"
                        onClick={commitFocusedAsBase} 
                        disabled={currentSession?.artifacts[focusedArtifactIndex || 0]?.status !== 'complete'}
                    >
                        <CheckIcon /> Use as Base
                    </button>
                    <button onClick={() => setFocusedArtifactIndex(null)}>
                        <GridIcon /> Grid View
                    </button>
                    <button onClick={handleGenerateVariations} disabled={isLoading}>
                        <SparklesIcon /> Variations
                    </button>
                    <button onClick={handleExplain} disabled={isLoading}>
                        <InfoIcon /> Explain
                    </button>
                    <button onClick={() => {
                        const folderId = prompt("Enter folder ID to save to (or leave blank for Uncategorized):", "uncategorized");
                        if (folderId !== null) handleSaveArtifact(folderId || 'uncategorized');
                    }} disabled={isLoading}>
                        <FolderIcon /> Save
                    </button>
                    <button onClick={handleShowCode}>
                        <CodeIcon /> Source
                    </button>
                    <button onClick={() => {
                        const art = currentSession.artifacts[focusedArtifactIndex || 0];
                        handleCopyCode(art.html, true);
                    }}>
                        {isActionBarCopied ? <CheckIcon /> : <CopyIcon />} {isActionBarCopied ? 'Copied' : 'Copy'}
                    </button>
                    <button onClick={() => {
                        const art = currentSession.artifacts[focusedArtifactIndex || 0];
                        handleDownload(art.html, `flash-ui-${art.id}.html`);
                    }}>
                        <DownloadIcon /> Download
                    </button>
                 </div>
            </div>

            <div className="floating-input-container">
                {(!isLoading && hasStarted) && (
                    <div className="composer-mode-toggle">
                        <button className={composerMode === 'quick' ? 'active' : ''} onClick={() => setComposerMode(composerMode === 'quick' ? 'pro' : 'quick')}>Quick</button>
                        <button className={composerMode === 'pro' ? 'active' : ''} onClick={() => setComposerMode('pro')}>Pro</button>
                    </div>
                )}

                {composerMode === 'quick' && !isLoading && hasStarted && (
                    <div className="quick-composer-madlibs">
                        <button className="madlibs-close-btn" onClick={() => setComposerMode('pro')} title="Close Quick Mode">
                            <XIcon />
                        </button>
                        <div className="madlibs-sentence">
                            I want to build a 
                            <span className="madlibs-dropdown-wrapper">
                                <select 
                                    className="madlibs-select" 
                                    value={quickBrief.type} 
                                    onChange={e => setQuickBrief({...quickBrief, type: e.target.value as any})}
                                >
                                    <option value="screen">screen</option>
                                    <option value="section">section</option>
                                    <option value="form">form</option>
                                    <option value="popup">popup</option>
                                    <option value="navigation">navigation</option>
                                    <option value="card">card</option>
                                    <option value="not_sure">something</option>
                                </select>
                            </span>
                            for 
                            <input 
                                className="madlibs-input" 
                                value={quickBrief.goal} 
                                onChange={e => setQuickBrief({...quickBrief, goal: e.target.value})} 
                                placeholder="e.g. a sneaker store" 
                            />.
                            <br />
                            It should feel 
                            <span className="madlibs-dropdown-wrapper">
                                <select 
                                    className="madlibs-select" 
                                    value={quickBrief.vibes[0] || ''} 
                                    onChange={e => setQuickBrief({...quickBrief, vibes: e.target.value ? [e.target.value] : []})}
                                >
                                    <option value="">(any vibe)</option>
                                    <option value="Clean & calm">clean & calm</option>
                                    <option value="Bold">bold</option>
                                    <option value="Futuristic">futuristic</option>
                                    <option value="Playful">playful</option>
                                    <option value="Luxury">luxurious</option>
                                    <option value="Cozy">cozy</option>
                                    <option value="Serious">serious</option>
                                    <option value="Minimal">minimal</option>
                                </select>
                            </span>
                            with 
                            <span className="madlibs-dropdown-wrapper">
                                <select 
                                    className="madlibs-select" 
                                    value={quickBrief.colors[0] || ''} 
                                    onChange={e => setQuickBrief({...quickBrief, colors: e.target.value ? [e.target.value] : []})}
                                >
                                    <option value="">(any colors)</option>
                                    <option value="Monochrome">monochrome</option>
                                    <option value="Neon">neon</option>
                                    <option value="Pastel">pastel</option>
                                    <option value="Earth tones">earth tones</option>
                                    <option value="High contrast">high contrast</option>
                                    <option value="Brand colors">brand colors</option>
                                </select>
                            </span>
                            colors, and must include 
                            <span className="madlibs-dropdown-wrapper">
                                <select 
                                    className="madlibs-select" 
                                    value={quickBrief.includes[0] || ''} 
                                    onChange={e => setQuickBrief({...quickBrief, includes: e.target.value ? [e.target.value] : []})}
                                >
                                    <option value="">(nothing specific)</option>
                                    <option value="big title">a big title</option>
                                    <option value="main button">a main button</option>
                                    <option value="list">a list</option>
                                    <option value="tabs">tabs</option>
                                    <option value="search">search</option>
                                    <option value="pricing">pricing</option>
                                    <option value="stats">stats</option>
                                </select>
                            </span>.
                        </div>
                        <div className="madlibs-footer">
                            <button className="madlibs-generate-btn" onClick={() => handleSendMessage()} disabled={!quickBrief.goal.trim()}>
                                Generate Design <ArrowUpIcon />
                            </button>
                        </div>
                    </div>
                )}

                {(composerMode === 'pro' || !hasStarted || isLoading) && (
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
                        <button className="send-button" onClick={() => handleSendMessage()} disabled={isLoading || !inputValue.trim()}>
                            <ArrowUpIcon />
                        </button>
                    </div>
                )}
            </div>
        </div>
    </>
  );
}

const rootElement = document.getElementById('root');
if (rootElement) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(<React.StrictMode><App /></React.StrictMode>);
}