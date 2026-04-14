import React, { useEffect, useRef } from 'react';

interface StarfieldProps {
    amount?: number;
    speed?: number;
    maxDepth?: number;
    maxSize?: number;
    followMouse?: boolean;
}

const StarfieldBackground: React.FC<StarfieldProps> = ({
    amount = 1500,
    speed = 150,
    maxDepth = 1000,
    maxSize = 2.5,
    followMouse = true
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        // Use alpha: false for better performance since we fill the background completely
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        let animationFrameId: number;
        let lastTime = performance.now();
        
        let width = window.innerWidth;
        let height = window.innerHeight;
        let originX = width / 2;
        let originY = height / 2;
        let targetOriginX = originX;
        let targetOriginY = originY;

        // Pre-allocate stars array for maximum performance (no object creation in loop)
        // [x, y, z, twinklePhase, x, y, z, twinklePhase, ...]
        const stars = new Float32Array(amount * 4);
        
        const initStars = () => {
            for (let i = 0; i < amount; i++) {
                stars[i * 4] = (Math.random() - 0.5) * width * 2;     // x
                stars[i * 4 + 1] = (Math.random() - 0.5) * height * 2; // y
                stars[i * 4 + 2] = Math.random() * maxDepth + 1;      // z
                stars[i * 4 + 3] = Math.random();                     // twinklePhase
            }
        };

        const resize = () => {
            width = window.innerWidth;
            height = window.innerHeight;
            canvas.width = width;
            canvas.height = height;
            // Smoothly update target origin on resize
            targetOriginX = width / 2;
            targetOriginY = height / 2;
        };

        window.addEventListener('resize', resize);
        resize();
        initStars();

        const handleMouseMove = (e: MouseEvent) => {
            if (followMouse) {
                targetOriginX = e.clientX;
                targetOriginY = e.clientY;
            }
        };

        window.addEventListener('mousemove', handleMouseMove);

        const render = (time: number) => {
            // Cap delta time to 0.1s to prevent huge jumps when tab is inactive
            let deltaTime = (time - lastTime) * 0.001;
            if (deltaTime > 0.1) deltaTime = 0.1;
            lastTime = time;

            // Smoothly interpolate origin for a premium feel
            originX += (targetOriginX - originX) * 0.05;
            originY += (targetOriginY - originY) * 0.05;

            const distance = speed * deltaTime;

            // Clear background with the app's deep dark color
            ctx.fillStyle = '#09090b';
            ctx.fillRect(0, 0, width, height);

            // Set fill style once for all stars
            ctx.fillStyle = '#ffffff';

            for (let i = 0; i < amount; i++) {
                const idx = i * 4;
                
                // Update Z
                stars[idx + 2] -= distance;

                // Reset star if it passes the camera
                if (stars[idx + 2] <= 0) {
                    stars[idx] = (Math.random() - 0.5) * width * 2;
                    stars[idx + 1] = (Math.random() - 0.5) * height * 2;
                    stars[idx + 2] = maxDepth;
                }

                const z = stars[idx + 2];
                const k = 256 / z;
                const px = stars[idx] * k + originX;
                const py = stars[idx + 1] * k + originY;

                // Only draw if within screen bounds
                if (px >= 0 && px <= width && py >= 0 && py <= height) {
                    const size = ((maxDepth - z) / maxDepth) * maxSize;
                    
                    // Simple twinkle: only apply to some stars (e.g., phase > 0.8)
                    const twinklePhase = stars[idx + 3];
                    if (twinklePhase > 0.8) {
                        const alpha = 0.3 + 0.7 * Math.abs(Math.sin(time * 0.002 + twinklePhase * 10));
                        ctx.globalAlpha = alpha;
                        ctx.fillRect(px, py, size, size);
                        ctx.globalAlpha = 1;
                    } else {
                        ctx.fillRect(px, py, size, size);
                    }
                }
            }
            
            ctx.globalAlpha = 1; // Reset alpha for next frame

            animationFrameId = requestAnimationFrame(render);
        };

        animationFrameId = requestAnimationFrame(render);

        return () => {
            window.removeEventListener('resize', resize);
            window.removeEventListener('mousemove', handleMouseMove);
            cancelAnimationFrame(animationFrameId);
        };
    }, [amount, speed, maxDepth, maxSize, followMouse]);

    return (
        <canvas
            ref={canvasRef}
            style={{
                position: 'fixed',
                top: 0,
                left: 0,
                width: '100vw',
                height: '100vh',
                zIndex: -1,
                pointerEvents: 'none',
                background: '#09090b'
            }}
        />
    );
};

export default StarfieldBackground;
