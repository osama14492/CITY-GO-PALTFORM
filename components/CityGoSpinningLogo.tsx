'use client';

import Image from 'next/image';
import { CITYGO_BRAND_ASSETS } from '@/lib/citygo-media-config';

interface CityGoSpinningLogoProps {
  size?: number;
  variant?: 'icon-dark' | 'full';
  mode?: '3d-y' | '2d';
  className?: string;
}

/**
 * شعار CITY GO الرئيسي المتحرك (يدور بسلاسة ويتوقف عند تمرير الماوس)
 * مناسب للهيدر العلوي فوق الخلفيات الفاتحة أو الداكنة
 */
export function CityGoSpinningLogo({
  size = 42,
  variant = 'icon-dark',
  mode = CITYGO_BRAND_ASSETS.headerSpinMode,
  className = '',
}: CityGoSpinningLogoProps) {
  const src =
    variant === 'icon-dark'
      ? CITYGO_BRAND_ASSETS.logoIconDark
      : CITYGO_BRAND_ASSETS.logoFull;

  const animationName = mode === '3d-y' ? 'citygoSpinY' : 'citygoSpin2D';
  const duration = `${CITYGO_BRAND_ASSETS.headerSpinDurationSec}s`;

  return (
    <span
      className={`citygo-spin-wrapper inline-flex items-center justify-center rounded-xl overflow-hidden ${className}`}
      style={{
        width: size,
        height: size,
        perspective: '600px',
      }}
      aria-label={CITYGO_BRAND_ASSETS.name}
    >
      <style jsx>{`
        @keyframes citygoSpinY {
          0% {
            transform: rotateY(0deg);
          }
          100% {
            transform: rotateY(360deg);
          }
        }
        @keyframes citygoSpin2D {
          0% {
            transform: rotate(0deg);
          }
          100% {
            transform: rotate(360deg);
          }
        }
        .citygo-spin-img {
          animation: ${animationName} ${duration} linear infinite;
          transform-style: preserve-3d;
          will-change: transform;
        }
        .citygo-spin-wrapper:hover .citygo-spin-img {
          animation-play-state: paused;
        }
      `}</style>
      <Image
        src={src}
        alt={CITYGO_BRAND_ASSETS.altAr}
        width={size}
        height={size}
        priority
        className="citygo-spin-img h-full w-full object-cover"
      />
    </span>
  );
}
