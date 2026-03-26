/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useEffect, useRef } from 'react';
import { Artifact } from '../types';

interface ArtifactCardProps {
    artifact: Artifact;
    isFocused: boolean;
    isBase?: boolean;
    index?: number;
    onClick: () => void;
    onRetry?: () => void;
}

const ArtifactCard = React.memo(({ 
    artifact, 
    isFocused, 
    isBase,
    index,
    onClick,
    onRetry
}: ArtifactCardProps) => {
    const codeRef = useRef<HTMLPreElement>(null);

    // Auto-scroll logic for this specific card
    useEffect(() => {
        if (codeRef.current) {
            codeRef.current.scrollTop = codeRef.current.scrollHeight;
        }
    }, [artifact.html]);

    const isBlurring = artifact.status === 'streaming';

    // Define theme colors for the 3 variations
    const themeColors = [
        { main: '#9D00FF', contrast: '#CCFF00' }, // 0: Electric Purple (Left) -> Yellow-Green
        { main: '#00E5FF', contrast: '#FF5500' }, // 1: Turquoise Blue (Middle) -> Red-Orange
        { main: '#FF007F', contrast: '#00FFCC' }, // 2: Neon Pink (Right) -> Cyan-Green
    ];
    const theme = index !== undefined ? themeColors[index % themeColors.length] : { main: '#27272a', contrast: '#ffffff' };

    return (
        <div 
            className={`artifact-card ${isFocused ? 'focused' : ''} ${isBlurring ? 'generating' : ''} ${isBase ? 'is-base' : ''}`}
            onClick={onClick}
            style={{ 
                '--card-theme-color': theme.main,
                '--card-contrast-color': theme.contrast
            } as React.CSSProperties}
        >
            <div className="artifact-header">
                <span className="artifact-style-tag">{artifact.styleName}</span>
                {isBase && <span className="base-badge">BASE</span>}
            </div>
            <div className="artifact-card-inner">
                {isBlurring && (
                    <div className="generating-overlay">
                        <div className="transmuting-indicator">
                            <div className="skeleton-line"></div>
                            <div className="skeleton-line short"></div>
                            <div className="skeleton-line"></div>
                            <div className="pulse-text">Transmuting...</div>
                        </div>
                        <pre ref={codeRef} className="code-stream-preview">
                            {artifact.html}
                        </pre>
                    </div>
                )}
                {artifact.status === 'error' && (
                    <div className="error-overlay">
                        <div className="error-message">Generation failed</div>
                        {onRetry && (
                            <button className="retry-button" onClick={(e) => { e.stopPropagation(); onRetry(); }}>
                                Retry
                            </button>
                        )}
                    </div>
                )}
                {artifact.status === 'complete' && (
                    <iframe 
                        srcDoc={artifact.html} 
                        title={artifact.id} 
                        sandbox="allow-scripts"
                        className="artifact-iframe"
                    />
                )}
            </div>
        </div>
    );
});

export default ArtifactCard;