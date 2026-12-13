interface ArtisanLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

export function ArtisanLogo({ variant = 'light', compact = false }: ArtisanLogoProps) {
  const src = variant === 'dark' ? '/assets/cruzelectric/logo-white.png' : '/assets/cruzelectric/logo-mark-og.png';
  const size = compact ? 'h-12 sm:h-14 w-auto' : 'h-14 sm:h-16 lg:h-[4.5rem] w-auto';

  return (
    <span className="inline-flex items-center justify-center shrink-0">
      <img src={src} alt="CruzElectric" className={`${size} object-contain object-center`} />
    </span>
  );
}
