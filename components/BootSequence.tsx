import React, { useEffect, useState } from 'react';
import { playTechSound } from '../utils';

export const BootSequence: React.FC<{ onComplete: () => void }> = ({ onComplete }) => {
    const [lines, setLines] = useState<string[]>([]);
    const [isFading, setIsFading] = useState(false);

    const bootLogs = [
        "INITIALIZING NEURAL PROTOCOL...",
        "CONNECTING TO QUANTUM GRID...",
        "LOADING CORE ARCHITECT MODULES...",
        "SYNCHRONIZING TEMPORAL DATA...",
        "ESTABLISHING SECURE UPLINK...",
        "SYSTEM READY."
    ];

    useEffect(() => {
        let currentLine = 0;
        const interval = setInterval(() => {
            if (currentLine < bootLogs.length) {
                setLines(prev => [...prev, bootLogs[currentLine]]);
                currentLine++;
            } else {
                clearInterval(interval);
                setTimeout(() => {
                    setIsFading(true);
                    setTimeout(onComplete, 1000);
                }, 500);
            }
        }, 150);

        playTechSound('boot');

        return () => clearInterval(interval);
    }, []);

    return (
        <div className={`fixed inset-0 z-[9999] bg-black flex flex-col items-center justify-center font-mono transition-opacity duration-1000 ${isFading ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
            <div className="w-full max-w-md px-8">
                <div className="mb-8 flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full border-2 border-[#FF5F1F] border-t-transparent animate-spin" />
                    <div className="text-[#FF5F1F] text-xl font-bold tracking-widest">FLASH BY BOO</div>
                </div>
                <div className="space-y-2">
                    {lines.map((line, i) => (
                        <div key={i} className="text-[#FF5F1F]/80 text-xs flex items-center gap-2">
                            <span className="w-1 h-1 bg-[#FF5F1F] rounded-full animate-pulse" />
                            {line}
                        </div>
                    ))}
                </div>
                <div className="mt-12 h-1 w-full bg-[#FF5F1F]/10 rounded-full overflow-hidden">
                    <div className="h-full bg-[#FF5F1F] animate-[loading_2s_ease-in-out_infinite]" style={{ width: '30%' }} />
                </div>
            </div>
            
            <style>{`
                @keyframes loading {
                    0% { transform: translateX(-100%); }
                    100% { transform: translateX(400%); }
                }
            `}</style>
        </div>
    );
};
