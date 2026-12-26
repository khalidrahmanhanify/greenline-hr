import { cx } from '../lib/format';

/** The leaf of Greenline: one stem, one vein. */
export function LeafMark({ size = 28, className, vein = '#fff' }: { size?: number; className?: string; vein?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={className} aria-hidden="true">
      <path d="M6 26C6 13.5 13.5 6 27 5c0 13.500-7.500 21-19.500 21H6z" fill="currentColor" />
      <path d="M5 27.500c5-8 10-12.500 17-16" fill="none" stroke={vein} strokeWidth="2.200" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ white, size = 26 }: { white?: boolean; size?: number }) {
  return (
    <span className={cx('inline-flex items-center gap-2 select-none', white ? 'text-white' : 'text-leaf-600')}>
      <LeafMark size={size} />
      <span className="flex items-baseline" style={{ fontSize: size * 0.86 }}>
        <span className="font-sans font-extrabold tracking-[-0.03em]">greenline</span>
        <span className={cx('ml-1 font-sans font-light tracking-wide', white ? 'text-white/80' : 'text-leaf-500')} style={{ fontSize: '0.8em' }}>HR</span>
      </span>
    </span>
  );
}
