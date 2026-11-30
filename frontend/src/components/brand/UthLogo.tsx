import React from 'react';

export interface UthLogoProps {
  variant?: 'horizontal' | 'cuadrado' | 'vertical';
  className?: string;
  width?: number;
  alt?: string;
}

export const UthLogo: React.FC<UthLogoProps> = ({
  variant = 'horizontal',
  className = '',
  width,
  alt = 'Universidad Tecnológica de Huejotzingo',
}) => {
  const isHorizontal = variant === 'horizontal';
  const logoSrc = isHorizontal
    ? '/logos/Logo_UTH_Horizontal.svg'
    : '/logos/Logo_UTH_Cuadrado.svg';

  // Regla del Manual (pp. 4, 8, 9): fijar SIEMPRE width en px + height: 'auto'.
  // Límites (clamp): horizontal [190px, 320px] (default 200px); cuadrado/vertical [115px, 240px] (default 160px).
  const clampedWidth = isHorizontal
    ? Math.min(320, Math.max(190, width ?? 200))
    : Math.min(240, Math.max(115, width ?? 160));

  const minWidthVar = isHorizontal
    ? 'var(--logo-horizontal-min-width)'
    : 'var(--logo-vertical-min-width)';

  return (
    <div className={`inline-flex shrink-0 items-center justify-center select-none ${className}`.trim()}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logoSrc}
        alt={alt}
        style={{
          width: `${clampedWidth}px`,
          minWidth: minWidthVar,
          height: 'auto',
        }}
        className="block h-auto max-w-none shrink-0 object-contain"
        loading="eager"
      />
    </div>
  );
};
