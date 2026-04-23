import { useState, useCallback } from 'react';
import { Session, Artifact } from '../../types';

export const useBaseDNA = (sessions: Session[]) => {
    const [baseRef, setBaseRef] = useState<{ sessionId: string; artifactIndex: number } | null>(null);
    const [baseHistory, setBaseHistory] = useState<{ sessionId: string; artifactIndex: number }[]>([]);

    const setBase = useCallback((sessionId: string, artifactIndex: number) => {
        if (baseRef) {
            setBaseHistory(prev => [...prev, baseRef]);
        }
        setBaseRef({ sessionId, artifactIndex });
    }, [baseRef]);

    const clearBase = useCallback(() => {
        setBaseRef(null);
        setBaseHistory([]);
    }, []);

    const undoBase = useCallback(() => {
        if (baseHistory.length > 0) {
            const prevBase = baseHistory[baseHistory.length - 1];
            setBaseHistory(prev => prev.slice(0, -1));
            setBaseRef(prevBase);
            return prevBase;
        } else {
            setBaseRef(null);
            return null;
        }
    }, [baseHistory]);

    const getBaseArtifact = useCallback((): { session: Session; artifact: Artifact } | null => {
        if (!baseRef) return null;
        const session = sessions.find(s => s.id === baseRef.sessionId);
        if (!session) return null;
        const artifact = session.artifacts[baseRef.artifactIndex];
        return artifact ? { session, artifact } : null;
    }, [baseRef, sessions]);

    return { baseRef, baseHistory, setBase, clearBase, undoBase, getBaseArtifact };
};
