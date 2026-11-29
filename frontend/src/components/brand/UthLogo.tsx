import React from 'react';

export interface UthLogoProps {
  variant?: 'horizontal' | 'cuadrado' | 'vertical';
  className?: string;
  imgClassName?: string;
  width?: number;
  alt?: string;
}

export const UthLogo: React.FC<UthLogoProps> = ({
  variant = 'horizontal',
  className = '',
  imgClassName = '',
  width,
  alt = 'Universidad Tecnológica de Huejotzingo',
}) => {
  const isHorizontal = variant === 'horizontal';
  const logoSrc = isHorizontal
    ? '/logos/Logo_UTH_Horizontal.svg'
    : '/logos/Logo_UTH_Cuadrado.svg';

  // Regla del Manual (pp. 4, 8, 9): fijar únicamente el ancho y dejar el alto
  // automático para preservar sin deformación la retícula 18X×4X o 17X×11X.
  const resolvedWidth = width
    ? `${width}px`
    : isHorizontal
      ? 'var(--logo-horizontal-width)'
      : '160px';

  const minWidthVar = isHorizontal
    ? 'var(--logo-horizontal-min-width)'
    : 'var(--logo-vertical-min-width)';

  return (
    <div className={`inline-flex shrink-0 items-center justify-center select-none ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logoSrc}
        alt={alt}
        style={
          imgClassName
            ? { minWidth: minWidthVar, height: 'auto' }
            : { width: resolvedWidth, minWidth: minWidthVar, height: 'auto' }
        }
        className={`block h-auto max-w-none shrink-0 object-contain ${imgClassName}`.trim()}
        loading="eager"
      />
    </div>
  );
};
