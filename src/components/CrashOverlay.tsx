import React from 'react';

interface CrashOverlayProps {
  onContinue: () => void;
}

export const CrashOverlay: React.FC<CrashOverlayProps> = ({ onContinue }) => {
  return (
    <button
      type="button"
      onClick={onContinue}
      data-continue="true"
      className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#281e2c]/18 cursor-pointer text-center px-6 focus:outline-none"
    >
      <div
        className="font-display text-2xl sm:text-3xl font-medium text-[#1c161f]"
        style={{ textShadow: '0 1px 10px rgba(255,255,255,0.45)' }}
      >
        Don&apos;t worry, crashes happen!
      </div>
      <div className="mt-6 font-display text-lg text-[#2c2330] animate-pulse-soft">
        tap to continue
      </div>
    </button>
  );
};
