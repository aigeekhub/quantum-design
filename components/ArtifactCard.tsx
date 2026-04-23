/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useEffect, useRef } from 'react';
import { Artifact } from '../types';
import { HeartIcon } from './Icons';

interface ArtifactCardProps {
    artifact: Artifact;
    isFocused: boolean;
    isBase?: boolean;
    index: number;
    onClick: () => void;
    onRetry?: () => void;
    onToggleFavorite?: (e: React.MouseEvent) => void;
}

const ArtifactCard = React.memo(({ 
    artifact, 
    isFocused, 
    isBase,
    index,
    onClick,
    onRetry,
    onToggleFavorite
}: ArtifactCardProps) => {
    const codeRef = useRef<HTMLPreElement>(null);

    // Auto-scroll logic for this specific card
    useEffect(() => {
        if (codeRef.current) {
            codeRef.current.scrollTop = codeRef.current.scrollHeight;
        }
    }, [artifact.html]);

    const isBlurring = artifact.status === 'streaming';
    const colorIndex = index % 3;
    const colorClass = colorIndex === 0 ? 'color-purple' : colorIndex === 1 ? 'color-blue' : 'color-pink';

    return (
        <div 
            className={`artifact-card ${isFocused ? 'focused' : ''} ${isBlurring ? 'generating' : ''} ${isBase ? 'is-base' : ''} ${colorClass}`}
            onClick={onClick}
        >
            <div className="artifact-header">
                <span className="artifact-style-tag">{artifact.styleName}</span>
                <div className="header-badges">
                    {isBase && <span className="base-badge">BASE</span>}
                    {onToggleFavorite && (
                        <button 
                            className={`favorite-toggle-btn ${artifact.isFavorite ? 'active' : ''}`}
                            onClick={(e) => { e.stopPropagation(); onToggleFavorite(e); }}
                        >
                            <HeartIcon filled={artifact.isFavorite} />
                        </button>
                    )}
                </div>
            </div>
            <div className="artifact-card-inner">
                {isBlurring && (
                    <div className="generating-overlay">
                        <div className="neural-grid-bg"></div>
                        <div className="granular-loading-indicator">
                            <div className="tech-spinner">
                                <div className="inner-ring"></div>
                                <div className="outer-ring"></div>
                            </div>
                            <span>Neural Protocol Initiated...</span>
                        </div>
                        {artifact.html ? (
                            <pre ref={codeRef} className="code-stream-preview">
                                {artifact.html}
                            </pre>
                        ) : (
                            <div className="skeleton-loader">
                                <div className="skeleton-line"></div>
                                <div className="skeleton-line" style={{ width: '80%' }}></div>
                                <div className="skeleton-line" style={{ width: '60%' }}></div>
                                <div className="skeleton-line" style={{ width: '90%' }}></div>
                            </div>
                        )}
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
                    <>
                        {artifact.html.length < 100 ? (
                            <div className="redo-overlay">
                                <div className="lcars-header-accent-small" style={{ color: '#ff4444', marginBottom: '10px' }}>SYSTEM_FAILURE</div>
                                <button className="redo-button" onClick={(e) => { e.stopPropagation(); onRetry?.(); }}>
                                    RE-DO PROTOCOL
                                </button>
                            </div>
                        ) : (
                            <>
                                <iframe 
                                    srcDoc={artifact.html + `
        <script>
          window.addEventListener('mousemove', (e) => {
            const isClickable = e.target.closest('button, a, input, select, textarea');
            window.parent.postMessage({
              type: 'iframe_mousemove',
              artifactId: ${JSON.stringify(artifact.id)},
              clientX: e.clientX,
              clientY: e.clientY,
              isClickable: !!isClickable
            }, '*');
          });
          window.addEventListener('mouseout', (e) => {
            if (e.relatedTarget === null) {
              window.parent.postMessage({ type: 'iframe_mouseout' }, '*');
            }
          });
        </script>
                                `} 
                                    title={artifact.id} 
                                    sandbox="allow-scripts"
                                    className="artifact-iframe"
                                />
                                {!isFocused && (
                                    <div 
                                        className="iframe-click-shield"
                                        style={{ position: 'absolute', inset: 0, zIndex: 10, cursor: 'pointer', background: 'transparent' }} 
                                    />
                                )}
                            </>
                        )}
                    </>
                )}
            </div>
        </div>
    );
});

export default ArtifactCard;