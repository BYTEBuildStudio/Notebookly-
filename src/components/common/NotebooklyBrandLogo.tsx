import React from 'react';

interface NotebooklyBrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  className?: string;
  subtitle?: string;
}

export const NotebooklyBrandLogo: React.FC<NotebooklyBrandLogoProps> = ({
  size = 'md',
  showText = true,
  className = '',
  subtitle,
}) => {
  const sizeMap = {
    sm: { icon: 'w-7 h-7', text: 'text-sm' },
    md: { icon: 'w-10 h-10', text: 'text-base sm:text-lg' },
    lg: { icon: 'w-14 h-14', text: 'text-2xl sm:text-3xl' },
    xl: { icon: 'w-20 h-20', text: 'text-3xl sm:text-4xl' },
  };

  const { icon: iconClass, text: textClass } = sizeMap[size];

  return (
    <div className={`flex flex-col items-center select-none ${className}`}>
      <div className="flex items-center gap-2.5">
        <img
          src="/icon.svg"
          alt="Notebookly Logo"
          className={`${iconClass} object-contain shrink-0`}
          loading="eager"
        />
        {showText && (
          <span className={`font-black tracking-tight text-slate-900 dark:text-slate-100 ${textClass}`}>
            Notebookly
          </span>
        )}
      </div>
      {subtitle && (
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 text-center font-medium">
          {subtitle}
        </p>
      )}
    </div>
  );
};
