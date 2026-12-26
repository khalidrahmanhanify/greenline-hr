// Charts are Recharts, dressed in the colours and type of the app.
import type { ReactNode } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { COLORS } from '../lib/meta';

const AXIS = { fill: '#8b8884', fontSize: 12 };
const GRID = '#ebe9e4';

export interface Series {
  key: string;
  label: string;
  color: string;
}

type Formatter = (value: number) => string;
const plain: Formatter = (v) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(v);

interface TipProps {
  active?: boolean;
  label?: string | number;
  payload?: { name?: string; value?: number; color?: string; dataKey?: string | number; payload?: Record<string, unknown> }[];
  format: Formatter;
  labels?: Record<string, string>;
  total?: boolean;
}

function ChartTip({ active, label, payload, format, labels, total }: TipProps) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => p.value != null);
  const sum = rows.reduce((s, p) => s + (p.value ?? 0), 0);
  return (
    <div className="rounded-xl border border-line bg-white px-3.5 py-2.5 shadow-lift">
      {label != null && <p className="mb-1.5 text-[12.5px] font-semibold text-ink-2">{label}</p>}
      <div className="grid gap-1">
        {rows.map((p) => (
          <div key={String(p.dataKey ?? p.name)} className="flex items-center justify-between gap-5 text-[13px]">
            <span className="flex items-center gap-2 text-ink-2">
              <span className="size-2.5 rounded-[3px]" style={{ background: p.color ?? (p.payload?.color as string) }} />
              {labels?.[String(p.dataKey)] ?? p.name}
            </span>
            <span className="num font-semibold">{format(p.value ?? 0)}</span>
          </div>
        ))}
        {total && rows.length > 1 && (
          <div className="mt-1 flex items-center justify-between gap-5 border-t border-line pt-1.5 text-[13px]">
            <span className="text-ink-2">Total</span>
            <span className="num font-semibold">{format(sum)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function Legend({ items, className }: { items: { label: string; color: string; value?: ReactNode }[]; className?: string }) {
  return (
    <ul className={className ?? 'grid gap-2.5'}>
      {items.map((item) => (
        <li key={item.label} className="flex items-center justify-between gap-4 text-[13.5px]">
          <span className="flex items-center gap-2.5">
            <span className="size-3.5 rounded-[5px]" style={{ background: item.color }} />
            {item.label}
          </span>
          {item.value != null && <span className="num font-semibold text-ink-2">{item.value}</span>}
        </li>
      ))}
    </ul>
  );
}

/** A soft filled line: one value over time. */
export function TrendChart({ data, xKey, yKey, label, color = COLORS.leaf, height = 220, format = plain, yWidth = 36 }: {
  data: Record<string, unknown>[];
  xKey: string;
  yKey: string;
  label: string;
  color?: string;
  height?: number;
  format?: Formatter;
  yWidth?: number;
}) {
  const id = `trend-${yKey}-${color.replace('#', '')}`;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.22} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey={xKey} axisLine={false} tickLine={false} tick={AXIS} tickMargin={10} />
        <YAxis axisLine={false} tickLine={false} tick={AXIS} width={yWidth} tickFormatter={format} allowDecimals={false} />
        <Tooltip cursor={{ stroke: color, strokeOpacity: 0.25, strokeWidth: 2 }} content={<ChartTip format={format} labels={{ [yKey]: label }} />} />
        <Area
          type="monotone" dataKey={yKey} name={label} stroke={color} strokeWidth={2.5} fill={`url(#${id})`}
          dot={{ r: 3.5, fill: '#fff', stroke: color, strokeWidth: 2 }}
          activeDot={{ r: 6, fill: color, stroke: '#fff', strokeWidth: 2.5 }}
          animationDuration={1100} animationEasing="ease-out"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Several lines against each other. */
export function LinesChart({ data, xKey, series, height = 300, format = plain, yWidth = 44 }: {
  data: Record<string, unknown>[];
  xKey: string;
  series: Series[];
  height?: number;
  format?: Formatter;
  yWidth?: number;
}) {
  const labels = Object.fromEntries(series.map((s) => [s.key, s.label]));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey={xKey} axisLine={false} tickLine={false} tick={AXIS} tickMargin={10} />
        <YAxis axisLine={false} tickLine={false} tick={AXIS} width={yWidth} tickFormatter={format} />
        <Tooltip cursor={{ stroke: '#c9c7c1', strokeDasharray: '4 4' }} content={<ChartTip format={format} labels={labels} />} />
        {series.map((s, i) => (
          <Line
            key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2.5}
            dot={{ r: 3.5, fill: s.color, strokeWidth: 0 }} activeDot={{ r: 6, stroke: '#fff', strokeWidth: 2.5 }}
            animationDuration={1000} animationBegin={i * 160}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Stacked columns with rounded tops. */
export function StackedBars({ data, xKey, series, height = 300, format = plain, yWidth = 44, barSize = 34 }: {
  data: Record<string, unknown>[];
  xKey: string;
  series: Series[];
  height?: number;
  format?: Formatter;
  yWidth?: number;
  barSize?: number;
}) {
  const labels = Object.fromEntries(series.map((s) => [s.key, s.label]));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 8, bottom: 0, left: 0 }} barSize={barSize}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey={xKey} axisLine={false} tickLine={false} tick={AXIS} tickMargin={10} />
        <YAxis axisLine={false} tickLine={false} tick={AXIS} width={yWidth} tickFormatter={format} />
        <Tooltip cursor={{ fill: '#f1f0ec', radius: 8 }} content={<ChartTip format={format} labels={labels} total />} />
        {series.map((s, i) => (
          <Bar
            key={s.key} dataKey={s.key} name={s.label} stackId="stack" fill={s.color}
            radius={i === series.length - 1 ? [7, 7, 0, 0] : i === 0 ? [0, 0, 7, 7] : 0}
            animationDuration={900} animationBegin={i * 140} animationEasing="ease-out"
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Horizontal bars, one per row: good for a ranking. */
export function RankBars({ data, labelKey, valueKey, color = COLORS.leaf, format = plain, height }: {
  data: Record<string, unknown>[];
  labelKey: string;
  valueKey: string;
  color?: string;
  format?: Formatter;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height ?? data.length * 44 + 10}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }} barSize={18}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey={labelKey} axisLine={false} tickLine={false} width={150} tick={{ fill: '#5d5a57', fontSize: 13 }} />
        <Tooltip cursor={{ fill: '#f1f0ec', radius: 8 }} content={<ChartTip format={format} />} />
        <Bar dataKey={valueKey} fill={color} radius={9} background={{ fill: '#f1f0ec', radius: 9 }} animationDuration={1000} animationEasing="ease-out" />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** A ring of shares with something in the middle. */
export function Donut({ data, size = 190, thickness = 26, center, format = plain }: {
  data: { label: string; value: number; color: string }[];
  size?: number;
  thickness?: number;
  center?: ReactNode;
  format?: Formatter;
}) {
  const shown = data.filter((d) => d.value > 0);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Tooltip content={<ChartTip format={format} />} wrapperStyle={{ zIndex: 5 }} />
          <Pie
            data={shown} dataKey="value" nameKey="label"
            innerRadius={size / 2 - thickness} outerRadius={size / 2 - 2}
            startAngle={90} endAngle={-270} paddingAngle={shown.length > 1 ? 2.5 : 0} cornerRadius={6} stroke="none"
            animationDuration={1100} animationEasing="ease-out"
          >
            {shown.map((d) => <Cell key={d.label} fill={d.color} />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      {center && <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">{center}</div>}
    </div>
  );
}

/** A plain progress ring (used by the clock and the leave balances). */
export function Ring({ value, size = 120, stroke = 10, color = COLORS.leaf, track = '#ecebe6', children }: {
  value: number; // 0..1
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - clamped)}
          style={{ transition: 'stroke-dashoffset 0.9s cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center text-center">{children}</div>}
    </div>
  );
}
