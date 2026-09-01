import React, { useEffect, useState } from 'react';

interface SplashScreenProps {
  onFinish?: () => void;
  minDisplayDuration?: number;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onFinish,
  minDisplayDuration = 1400,
}) => {
  const [isVisible, setIsVisible] = useState(true);
  const [isFadingOut, setIsFadingOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsFadingOut(true);
      const finishTimer = setTimeout(() => {
        setIsVisible(false);
        if (onFinish) onFinish();
      }, 350);
      return () => clearTimeout(finishTimer);
    }, minDisplayDuration);

    return () => clearTimeout(timer);
  }, [minDisplayDuration, onFinish]);

  if (!isVisible) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between p-8 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white transition-opacity duration-300 ease-out select-none ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      aria-label="Notebookly Launch Screen"
    >
      {/* Top spacing */}
      <div className="w-full h-8" />

      {/* Center Brand Identity */}
      <div className="flex flex-col items-center text-center px-4 max-w-sm">
        {/* Animated App Icon */}
        <div className="w-20 h-20 sm:w-24 sm:h-24 mb-6 flex items-center justify-center animate-in zoom-in-75 duration-500">
          <img
            src="/icon.svg"
            alt="Notebookly"
            className="w-full h-full object-contain drop-shadow-[0_12px_28px_rgba(0,82,255,0.45)]"
          />
        </div>

        {/* Product Name */}
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white mb-2">
          Notebookly
        </h1>

        {/* Product Value Phrase */}
        <p className="text-sm sm:text-base font-medium text-slate-300 max-w-xs leading-relaxed">
          Simplifying the way teachers manage their classrooms.
        </p>
      </div>

      {/* Footer Brand Signature */}
      <div className="flex flex-col items-center text-center pb-safe-area pb-4">
        <div className="w-8 h-1 bg-slate-800 rounded-full mb-4" />
        <p className="text-xs font-semibold text-slate-400 tracking-wide">
          Built with care by{' '}
          <span className="text-blue-400 font-bold">ByteBuild</span>
        </p>
      </div>
    </div>
  );
};
