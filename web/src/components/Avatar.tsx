// A small illustrated portrait for every employee, drawn from the employee
// number so the same person always looks the same. No photos are stored.
import { memo } from 'react';
import { cx } from '../lib/format';
import type { Gender } from '../lib/types';

const BACKGROUNDS = ['#2e7918', '#b9e37a', '#e8566c', '#f3d2a6', '#dff0cc', '#3f8f2a', '#f6b7a8', '#cfe8f2'];
const SKIN = ['#f1c9a5', '#e0ac7e', '#c98e62', '#a87147', '#f6d7bb'];
const HAIR = ['#1f1a17', '#33241b', '#4a3120', '#2a2422', '#6b4a2f'];
const GREY_HAIR = '#8f8b86';
const SHIRTS = ['#ffffff', '#f4f1e8', '#1c5010', '#b9e37a', '#2b2a28', '#e8566c', '#f1b24a', '#4f86e8'];
const SCARVES = ['#f4f1e8', '#1c5010', '#b0559f', '#2b2a28', '#e9c46a', '#7aa7d9'];

/** A tiny deterministic generator: the same id always gives the same picks. */
function picker(seed: number) {
  let state = (seed * 2654435761) >>> 0;
  return <T,>(list: T[]): T => {
    state = (Math.imul(state ^ (state >>> 15), 2246822507) + 0x9e3779b9) >>> 0;
    return list[state % list.length];
  };
}

function darken(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const part = (shift: number) => Math.max(0, Math.round(((n >> shift) & 255) * (1 - amount)));
  return `rgb(${part(16)} ${part(8)} ${part(0)})`;
}

function Portrait({ id, gender }: { id: number; gender: Gender }) {
  const pick = picker(id);
  const bg = pick(BACKGROUNDS);
  const skin = pick(SKIN);
  let shirt = pick(SHIRTS);
  if (shirt === bg) shirt = '#ffffff';
  const hair = id % 9 === 0 ? GREY_HAIR : pick(HAIR);
  const style = gender === 'F' ? pick(['long', 'scarf', 'bun', 'scarf', 'bob']) : pick(['crop', 'beard', 'side', 'crop', 'beard-full']);
  const scarf = pick(SCARVES.filter((c) => c !== bg));
  const neck = darken(skin, 0.1);

  return (
    <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
      <rect width="64" height="64" fill={bg} />

      {/* hair that falls behind the shoulders */}
      {style === 'long' && <path d="M15.5 31C13 13.5 23.5 8 32 8s19 5.5 16.5 23l1.3 17.500c-4 2.3-9.3.500-9.8-2.500H24c-.5 3-5.8 4.8-9.8 2.500z" fill={hair} />}
      {style === 'bob' && <path d="M17 30C15 14 24 9 32 9s17 5 15 21l.5 9.500c-3 1.8-7 .8-8-1.500H24.500c-1 2.3-5 3.3-8 1.500z" fill={hair} />}

      {/* shoulders */}
      <path d="M6 64c0-12.5 11.5-19 26-19s26 6.5 26 19z" fill={style === 'scarf' ? darken(scarf, 0.06) : shirt} />
      {style !== 'scarf' && <path d="M25.5 45.5 32 54l6.5-8.500c-2-.4-4.2-.5-6.5-.5s-4.5.1-6.5.5z" fill={neck} />}

      {/* neck and head */}
      {style !== 'scarf' && <rect x="27" y="35" width="10" height="13" rx="4.5" fill={neck} />}
      {style === 'scarf' && <path d="M14.5 35C11.5 14.5 23 7.5 32 7.500S52.5 14.5 49.5 35c-.3 6.5 2.5 11 6 14.500L32 56 8.5 49.500c3.5-3.5 6.3-8 6-14.500z" fill={scarf} />}
      <ellipse cx="32" cy={style === 'scarf' ? 28 : 27} rx={style === 'scarf' ? 9.6 : 11} ry={style === 'scarf' ? 11.2 : 12.6} fill={skin} />

      {/* hair on top */}
      {style === 'crop' && <path d="M20.7 26C19 14.5 26 10.5 32 10.500S45 14.5 43.3 26c-1.3-5-4.8-7.3-11.3-7.300S22 21 20.7 26z" fill={hair} />}
      {style === 'side' && <path d="M20.7 27C18.5 14 26 10 33 10.500c6.5.4 12 4.5 10.3 16-1-4.3-3.3-6.8-6.8-7.8-4.5 2.8-10.3 3.3-13.5 2.5-1.2 1.5-2 3.5-2.3 5.800z" fill={hair} />}
      {(style === 'beard' || style === 'beard-full') && <>
        <path d="M20.7 25.500C19.5 14.5 26 10.8 32 10.800s12.5 3.7 11.3 14.700c-1.5-4.5-5-6.5-11.3-6.500s-9.8 2-11.3 6.500z" fill={hair} />
        <path d={style === 'beard-full'
          ? 'M21 27.500c0 9.5 5.5 14 11 14s11-4.5 11-14c-1.8 4.5-4.3 6.3-7.3 6.5-1.2-1.2-2.4-1.7-3.7-1.700s-2.5.5-3.7 1.700c-3-.2-5.5-2-7.3-6.500z'
          : 'M22.5 31c1 6.5 5 10.5 9.5 10.500s8.5-4 9.5-10.500c-2 3.5-4 4.5-6 4.7-1-1-2.2-1.4-3.5-1.400s-2.5.4-3.5 1.400c-2-.2-4-1.2-6-4.700z'} fill={hair} />
      </>}
      {(style === 'long' || style === 'bob') && <path d="M20.8 27C19.5 15.5 26 11.5 32 11.500s12.5 4 11.2 15.500c-2-5.5-6.2-8.8-11.7-9-3.5 3.8-7.2 6-10.7 9z" fill={hair} />}
      {style === 'bun' && <>
        <circle cx="32" cy="9.5" r="5.8" fill={hair} />
        <path d="M20.8 27C19.3 15.5 26 12 32 12s12.7 3.5 11.2 15c-1.7-4.8-5.2-7.5-11.2-7.500S22.5 22.2 20.8 27z" fill={hair} />
      </>}
      {style === 'scarf' && <path d="M22.4 26c0-7.5 4.6-10.8 9.6-10.800s9.6 3.3 9.6 10.800c-2.5-3.8-5.6-5.5-9.6-5.500s-7.1 1.7-9.6 5.500z" fill={darken(scarf, 0.1)} />}
    </svg>
  );
}

const Memo = memo(Portrait);

export function Avatar({ id, gender, name, size = 40, className, ring }: {
  id: number;
  gender: Gender;
  name?: string;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  return (
    <span
      title={name}
      className={cx('inline-block shrink-0 overflow-hidden', ring && 'ring-[3px] ring-white', className)}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.3) }}
    >
      <Memo id={id} gender={gender} />
    </span>
  );
}

/** A few overlapping portraits, with "+3" when there are more. */
export function AvatarStack({ people, max = 5, size = 32 }: { people: { empId: number; gender: Gender; fullName: string }[]; max?: number; size?: number }) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <span className="inline-flex items-center">
      {shown.map((p, i) => (
        <span key={p.empId} style={{ marginLeft: i ? -size * 0.28 : 0 }}>
          <Avatar id={p.empId} gender={p.gender} name={p.fullName} size={size} ring />
        </span>
      ))}
      {rest > 0 && (
        <span
          className="grid place-items-center bg-fog text-[12px] font-bold text-ink-2 ring-[3px] ring-white"
          style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), marginLeft: -size * 0.28 }}
        >+{rest}</span>
      )}
    </span>
  );
}
