import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, AlertTriangle, ArrowRight } from 'lucide-react';

interface CandidateCelebrationProps {
  visible: boolean;
  signalId: string;
  probability: number;
  onClose: () => void;
  onOpenCaseFile: () => void;
}

export const CandidateCelebration: React.FC<CandidateCelebrationProps> = ({
  visible,
  signalId,
  probability,
  onClose,
  onOpenCaseFile,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!visible) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#22D3EE', '#10B981', '#F59E0B', '#E2E8F0', '#38BDF8'];
    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      color: string;
      rot: number;
      vr: number;
      alpha: number;
    }

    const particles: Particle[] = Array.from({ length: 110 }, () => ({
      x: Math.random() * canvas.width,
      y: canvas.height + Math.random() * 40,
      vx: (Math.random() - 0.5) * 6,
      vy: -(9 + Math.random() * 9),
      size: 4 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.18,
      alpha: 1,
    }));

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.22; // gravity
        p.rot += p.vr;
        if (elapsed > 2200) p.alpha = Math.max(0, p.alpha - 0.02);

        if (p.alpha > 0 && p.y < canvas.height + 60) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.55);
          ctx.restore();
        }
      }

      if (alive && elapsed < 4500) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05070B]/85 backdrop-blur-sm"
        >
          <canvas
            ref={canvasRef}
            className="pointer-events-none fixed inset-0 w-full h-full"
          />

          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 max-w-lg w-full glass-panel border-cyan-400/45 shadow-[0_25px_70px_-15px_rgba(6,182,212,0.35)] rounded-2xl p-6 sm:p-8 text-center"
          >
            <button
              onClick={onClose}
              aria-label="Close notification"
              className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-400/15 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Rising Exoplanet Visual */}
            <motion.div
              initial={{ y: 56, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
              className="mx-auto w-36 h-36 rounded-full overflow-hidden border border-cyan-300/50 shadow-[0_0_32px_-4px_rgba(34,211,238,0.45)] mb-5 bg-[#05070E]"
            >
              <img
                src="/src/assets/images/exoplanet_candidate_world_1796889083791.jpg"
                alt="Rising Exoplanet Candidate Visualization"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </motion.div>

            <p className="text-xs font-mono text-cyan-300 tracking-wider uppercase mb-1">
              {signalId} · AI Candidate Score {(probability * 100).toFixed(1)}%
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mb-3">
              A New World Detected!
            </h2>

            <div className="text-left glass-inset border-amber-400/35 rounded-xl p-3.5 mb-6 flex gap-3">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <p className="text-xs text-slate-200 leading-relaxed">
                This signal has been classified as a <strong className="text-white">Planet Candidate</strong> by the AI model. Further scientific validation and follow-up observations are required.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={onOpenCaseFile}
                className="btn-glow inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm whitespace-nowrap"
              >
                Open Planetary Case File
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={onClose}
                className="btn-glass px-4 py-2.5 rounded-lg text-slate-200 hover:text-white text-sm font-medium whitespace-nowrap"
              >
                Continue Inspection
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
