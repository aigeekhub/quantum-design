/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

export interface QuickBrief {
    type: 'screen' | 'section' | 'form' | 'popup' | 'navigation' | 'card' | 'not_sure';
    goal: string;
    vibes: string[];
    colors: string[];
    includes: string[];
}

export interface Artifact {
  id: string;
  styleName: string;
  html: string;
  status: 'streaming' | 'complete' | 'error';
  error?: string;
  isFavorite?: boolean;
}

export interface Session {
    id: string;
    kind: 'initial' | 'revision';
    prompt: string;
    timestamp: number;
    artifacts: Artifact[];
    parentSessionId?: string;
    revisionNote?: string;
    selectedArtifactIndex?: number;
    brief?: QuickBrief;
}

export interface ComponentVariation { name: string; html: string; }
export interface LayoutOption { name: string; css: string; previewHtml: string; }

export interface SavedArtifact {
    id: string;
    name: string;
    html: string;
    folderId: string | null;
    timestamp: number;
    isFavorite?: boolean;
}

export interface Folder {
    id: string;
    name: string;
    color?: string;
}
