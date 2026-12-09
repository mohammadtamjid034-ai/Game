import React from 'react';
import { Settings, Users, Diamond } from 'lucide-react';
import { ModalView } from '../game/types';

interface TitleOverlayProps {
  isIntro?: boolean;
  onStart: () => void;
  onOpenModal: (view: ModalView) => void;
  coins: number;
  bestDistance: number;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  isIntro = false,
  onStart,
  onOpenModal,
  coins,
  bestDistance,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none px-6 py-5 sm:px-10 sm:py-7 overflow-hidden">
      {/* Top Bar: Menu (left) & Workshop (right) */}
      <div
        className={`flex items-center justify-between w-full transition-opacity duration-300 ${
          isIntro ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={() => onOpenModal('menu')}
          disabled={isIntro}
          className="pointer-events-auto inline-flex items-center gap-2.5 text-[#f4ebe6] hover:text-white transition-colors px-3 py-2 rounded-lg hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]"
        >
          <Settings className="w-5 h-5" strokeWidth={2.2} />
          <span className="font-display text-lg font-medium tracking-wide">Menu</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenModal('workshop')}
          disabled={isIntro}
          className="pointer-events-auto inline-flex items-center gap-2.5 text-[#f4ebe6] hover:text-white transition-colors px-3 py-2 rounded-lg hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]"
        >
          <span className="font-display text-lg font-medium tracking-wide">Workshop</span>
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#2b222c] text-[#f5d57a]">
            <Diamond className="w-3.5 h-3.5 fill-current" />
          </span>
        </button>
      </div>

      {/* Center: Iconic ALTO's ODYSSEY SVG Emblem (slides smoothly left as camera pans at intro start) */}
      <div className="flex flex-col items-center justify-center -mt-8 sm:-mt-12">
        <div
          className={`w-[min(82vw,460px)] select-none transition-all duration-700 ease-out ${
            isIntro ? '-translate-x-40 opacity-0' : 'translate-x-0 opacity-100'
          }`}
          aria-label="Alto's Odyssey"
        >
          <svg viewBox="0 0 460 156" className="w-full h-auto drop-shadow-[0_2px_12px_rgba(255,240,235,0.28)]">
            {/* A with iconic nomad/llama silhouette cutout */}
            <path
              d="M46 92 L46 30 Q46 12 64 12 L88 12 Q106 12 106 30 L106 92 L88 92 L88 60 L64 60 L64 92 Z"
              fill="#3b2833"
            />
            <path
              d="M64 32 L64 21 L70 21 L70 28 L82 28 L82 44 L69 44 L69 53 L64 53 Z"
              fill="#f8e8e0"
              opacity="0.92"
            />
            {/* L */}
            <path d="M124 14 L142 14 L142 76 L176 76 L176 92 L124 92 Z" fill="#3b2833" />
            {/* T */}
            <path d="M184 14 L246 14 L246 30 L224 30 L224 92 L206 92 L206 30 L184 30 Z" fill="#3b2833" />
            {/* O */}
            <path
              d="M286 12 C308 12 322 26 322 53 C322 80 308 94 286 94 C264 94 250 80 250 53 C250 26 264 12 286 12 Z M286 28 C274 28 268 37 268 53 C268 69 274 78 286 78 C298 78 304 69 304 53 C304 37 298 28 286 28 Z"
              fill="#3b2833"
            />
            {/* 's */}
            <text
              x="332"
              y="54"
              fill="#3b2833"
              fontFamily="Outfit, sans-serif"
              fontWeight="700"
              fontSize="36"
            >
              &apos;s
            </text>
            {/* ODYSSEY */}
            <text
              x="230"
              y="138"
              textAnchor="middle"
              fill="#3b2833"
              fontFamily="Outfit, sans-serif"
              fontWeight="700"
              fontSize="30"
              letterSpacing="16"
            >
              ODYSSEY
            </text>
          </svg>
        </div>

        <button
          type="button"
          data-start="true"
          disabled={isIntro}
          onClick={onStart}
          className={`pointer-events-auto mt-8 px-8 py-2 rounded-lg text-[#241a23] hover:text-[#120b14] font-display text-xl font-medium tracking-wide transition-all duration-300 animate-pulse-soft cursor-pointer focus-visible:outline-2 focus-visible:outline-white ${
            isIntro ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          style={{ textShadow: '0 1px 8px rgba(255, 224, 198, 0.45)' }}
        >
          tap to start
        </button>

        {bestDistance > 0 && !isIntro && (
          <div className="mt-2.5 text-xs font-medium tracking-wide text-[#2d212b]/85 tabular-nums">
            Best Run: {bestDistance.toLocaleString()}m · {coins.toLocaleString()} Coins
          </div>
        )}
      </div>

      {/* Bottom Bar: Controls hint + Players (right) */}
      <div
        className={`flex items-end justify-between w-full transition-opacity duration-300 ${
          isIntro ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="text-xs sm:text-sm text-[#f2e2da]/90 tracking-wide drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]">
          Space / Click to Jump · Hold in Air to Backflip · P Pause
        </div>

        <button
          type="button"
          onClick={() => onOpenModal('players')}
          disabled={isIntro}
          className="pointer-events-auto inline-flex items-center gap-2.5 text-[#f2e8e2] hover:text-white transition-colors px-3 py-2 rounded-lg hover:bg-black/25 focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="font-display text-lg font-medium tracking-wide drop-shadow-[0_1px_4px_rgba(0,0,0,0.5)]">
            Players
          </span>
          <Users className="w-5 h-5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.5)]" strokeWidth={2.2} />
        </button>
      </div>
    </div>
  );
};
