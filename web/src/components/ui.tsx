// The shared pieces of the interface. Menus, selects, dialogs, popovers,
// tooltips and switches are Radix UI; calendars are React Day Picker.
import * as Dialog from '@radix-ui/react-dialog';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Popover from '@radix-ui/react-popover';
import * as SelectPrimitive from '@radix-ui/react-select';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, LoaderCircle, X, type LucideIcon } from 'lucide-react';
import { animate, AnimatePresence, motion, useReducedMotion, type HTMLMotionProps } from 'motion/react';
import {
  createContext, forwardRef, useCallback, useContext, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes,
} from 'react';
import { DayPicker, type DateRange, type Matcher } from 'react-day-picker';
import { toast } from 'sonner';
import { errorText } from '../lib/api';
import { addMonths, cx, fmtDate, fmtMonth, fmtRange, toDate, toISO } from '../lib/format';
import { CURRENCY } from '../lib/meta';

// ------------------------------------------------------------------ motion presets

export const spring = { type: 'spring', stiffness: 420, damping: 32 } as const;
export const softSpring = { type: 'spring', stiffness: 260, damping: 28 } as const;

/**
 * A page's opening sequence: the blocks that are there when the page opens rise
 * into place one after the other.
 *
 * Every block animates ITSELF. It never waits for a parent to reveal it, because
 * a block that arrives later (the content of a tab, another month, loaded data)
 * would wait for a reveal that already happened and stay invisible.
 */
const PageOpening = createContext<(() => number) | null>(null);
const OPENING_MS = 350;
const STEP_SECONDS = 0.055;

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  const opened = useRef<number | null>(null);
  const count = useRef(0);
  /** The place of a block in the opening sequence; 0 for anything that arrives after it. */
  const place = useCallback(() => {
    const now = performance.now();
    if (opened.current === null) opened.current = now;
    if (now - opened.current > OPENING_MS) return 0;
    count.current += 1;
    return count.current - 1;
  }, []);
  return (
    <PageOpening.Provider value={place}>
      <div className={cx('mx-auto w-full max-w-[1240px]', className)}>{children}</div>
    </PageOpening.Provider>
  );
}

/** The rise-in of one block, with its delay inside the opening sequence of the page. */
function useRiseIn() {
  const place = useContext(PageOpening);
  const [delay] = useState(() => (place ? Math.min(place(), 8) * STEP_SECONDS : 0));
  return {
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { type: 'spring', stiffness: 320, damping: 30, delay },
  } as const;
}

export function Rise({ className, ...props }: HTMLMotionProps<'div'>) {
  return <motion.div {...useRiseIn()} className={className} {...props} />;
}

/**
 * Shows new content the moment `id` changes (another tab, another page, another
 * month). The old content is gone at once and the new one is on the page
 * immediately, with a short rise. Nothing waits for an exit animation to finish,
 * so a slow display can never leave the place empty.
 * The very first content appears without any animation.
 */
export function Swap({ id, children, className, y = 8 }: { id: string; children: ReactNode; className?: string; y?: number }) {
  const first = useRef(true);
  useEffect(() => { first.current = false; }, []);
  return (
    <motion.div
      key={id}
      initial={first.current ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// ------------------------------------------------------------------ buttons

type Variant = 'primary' | 'outline' | 'ghost' | 'danger' | 'white';
interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  icon?: LucideIcon;
  loading?: boolean;
  full?: boolean;
  /** take the free space of a row, next to other buttons */
  grow?: boolean;
  children?: ReactNode;
}

const VARIANT: Record<Variant, string> = {
  primary: 'bg-leaf-600 text-white hover:bg-leaf-700 border border-leaf-600 hover:border-leaf-700 shadow-[0_1px_0_rgb(255_255_255/0.2)_inset]',
  outline: 'bg-white text-leaf-700 border border-leaf-600 hover:bg-leaf-50',
  ghost: 'bg-transparent text-ink-2 border border-transparent hover:bg-fog hover:text-ink',
  danger: 'bg-white text-rose border border-rose/60 hover:bg-rose/8',
  white: 'bg-white/14 text-white border border-white/40 hover:bg-white/24',
};
const SIZE = { sm: 'h-8 px-3.5 text-[13px] gap-1.5', md: 'h-10 px-5 text-sm gap-2', lg: 'h-12 px-7 text-[15px] gap-2' };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'outline', size = 'md', icon: Icon, loading, full, grow, children, className, disabled, type = 'button', ...props }, ref,
) {
  return (
    <motion.button
      ref={ref}
      type={type}
      whileTap={disabled || loading ? undefined : { scale: 0.96 }}
      transition={spring}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap transition-colors',
        'disabled:opacity-50', VARIANT[variant], SIZE[size], full ? 'w-full' : grow ? 'min-w-0 flex-1' : 'shrink-0', className,
      )}
      {...props}
    >
      {loading ? <LoaderCircle size={size === 'sm' ? 14 : 16} className="animate-spin" /> : Icon && <Icon size={size === 'sm' ? 14 : 16} strokeWidth={2.2} />}
      {children}
    </motion.button>
  );
});

export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; tone?: 'plain' | 'outline'; size?: number }>(
  function IconButton({ icon: Icon, label, tone = 'plain', size = 36, className, ...props }, ref) {
    const button = (
      <button
        ref={ref}
        type="button"
        aria-label={label}
        style={{ width: size, height: size }}
        className={cx(
          'inline-grid shrink-0 place-items-center rounded-full transition-colors disabled:opacity-40',
          tone === 'outline' ? 'border border-leaf-600 text-leaf-700 hover:bg-leaf-50' : 'text-ink-2 hover:bg-fog hover:text-ink',
          className,
        )}
        {...props}
      >
        <Icon size={Math.round(size * 0.48)} strokeWidth={2} />
      </button>
    );
    return <Tip text={label}>{button}</Tip>;
  },
);

// ------------------------------------------------------------------ surfaces

export function Card({ children, className, pad = true, ...props }: HTMLMotionProps<'div'> & { pad?: boolean; children?: ReactNode }) {
  return (
    <motion.div {...useRiseIn()} className={cx('rounded-2xl bg-white shadow-card', pad && 'p-5', className)} {...props}>
      {children}
    </motion.div>
  );
}

/** The small green heading at the top of a home card. */
export function CardTitle({ icon: Icon, children, action }: { icon: LucideIcon; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex min-h-7 items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 text-[14.5px] font-semibold text-leaf-700">
        <Icon size={16} strokeWidth={2.3} />
        {children}
      </h3>
      {action}
    </div>
  );
}

/** The serif heading of a section on a profile or a page. */
export function SectionTitle({ icon: Icon, children, action, className }: { icon?: LucideIcon; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('mb-4 flex items-center justify-between gap-3', className)}>
      <h2 className="display flex items-center gap-2.5 text-[21px] text-leaf-700">
        {Icon && <Icon size={20} strokeWidth={2.3} />}
        {children}
      </h2>
      {action}
    </div>
  );
}

export function PageHeader({ title, sub, children, back }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; back?: ReactNode }) {
  return (
    <Rise className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {back}
        <h1 className="display text-[34px] text-leaf-700">{title}</h1>
        {sub && <p className="mt-1 text-ink-2">{sub}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2.5">{children}</div>
    </Rise>
  );
}

export function IconTile({ icon: Icon, size = 40, tone = 'mist', className }: { icon: LucideIcon; size?: number; tone?: 'mist' | 'leaf' | 'solid' | 'white'; className?: string }) {
  const tones = {
    mist: 'bg-mist text-leaf-700',
    leaf: 'bg-leaf-50 text-leaf-700',
    solid: 'bg-leaf-600 text-white',
    white: 'bg-white text-leaf-700 shadow-card',
  };
  return (
    <span className={cx('inline-grid shrink-0 place-items-center rounded-xl', tones[tone], className)} style={{ width: size, height: size }}>
      <Icon size={Math.round(size * 0.46)} strokeWidth={2.1} />
    </span>
  );
}

const TONES = {
  green: 'bg-leaf-50 text-leaf-700 ring-leaf-200',
  amber: 'bg-[#fdf3dc] text-[#8a5a00] ring-[#f3dca4]',
  rose: 'bg-[#fdecef] text-[#b3283f] ring-[#f6c5cd]',
  sky: 'bg-[#eaf1fd] text-[#285fc4] ring-[#c8dafa]',
  plum: 'bg-[#f7ebf5] text-[#8a3a7b] ring-[#e8c9e2]',
  grey: 'bg-fog text-ink-2 ring-line',
};
export type Tone = keyof typeof TONES;

export function Pill({ tone = 'grey', children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold whitespace-nowrap ring-1 ring-inset', TONES[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Money({ value, className, cents }: { value: number | null | undefined; className?: string; cents?: boolean }) {
  if (value == null) return <span className={className}>—</span>;
  const text = new Intl.NumberFormat('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 }).format(value);
  return (
    <span className={cx('num whitespace-nowrap', className)}>
      <span className="mr-1 text-[0.72em] font-medium opacity-60">{CURRENCY}</span>
      {text}
    </span>
  );
}

/** A number that counts up to its value when it appears or changes. */
export function CountUp({ value, decimals = 0, duration = 0.9, className }: { value: number; decimals?: number; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const fmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    if (reduce) {
      node.textContent = fmt.format(value);
      return;
    }
    const controls = animate(from.current, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => { node.textContent = fmt.format(v); },
    });
    from.current = value;
    return () => controls.stop();
  }, [value, decimals, duration, reduce]);
  return <span ref={ref} className={cx('num', className)}>0</span>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} />;
}

export function LoadingCards({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="rounded-2xl bg-white p-5 shadow-card">
          <Skeleton className="mb-4 h-4 w-28" />
          <Skeleton className="mb-3 h-9 w-40" />
          <Skeleton className="h-3 w-full" />
        </div>
      ))}
    </div>
  );
}

export function Empty({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-leaf-50 text-leaf-600">
        <Icon size={26} strokeWidth={1.8} />
      </span>
      <p className="display text-lg text-ink">{title}</p>
      {children && <p className="mt-1 max-w-sm text-ink-2">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Shows what Oracle answered when it refused a request. */
export function Problem({ error }: { error: unknown }) {
  const code = (error as { code?: string })?.code;
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-rose/30 bg-[#fdecef] p-4 text-[#8f1f33]">
      <X size={18} className="mt-0.5 shrink-0" />
      <div>
        <p className="font-semibold">{errorText(error)}</p>
        {code && <p className="mt-0.5 text-[13px] opacity-80">{code}</p>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ tooltip, switch, menu

export const TooltipProvider = TooltipPrimitive.Provider;

export function Tip({ text, children, side = 'top' }: { text: ReactNode; children: ReactNode; side?: 'top' | 'right' | 'bottom' | 'left' }) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={8}
          className="z-[70] rounded-lg bg-ink px-2.5 py-1.5 text-[12.5px] font-medium text-white shadow-lift animate-pop-in"
        >
          {text}
          <TooltipPrimitive.Arrow className="fill-ink" width={10} height={5} />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  const id = useId();
  return (
    <div className="flex items-center gap-2.5">
      <SwitchPrimitive.Root
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        className="relative h-6 w-11 rounded-full bg-[#c9c7c1] transition-colors data-[state=checked]:bg-leaf-600"
      >
        <SwitchPrimitive.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow transition-transform duration-200 data-[state=checked]:translate-x-[22px]" />
      </SwitchPrimitive.Root>
      <label htmlFor={id} className="cursor-pointer text-[13.5px] font-semibold">{label}</label>
    </div>
  );
}

export interface MenuEntry {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
}

export function Menu({ trigger, items, align = 'end', header }: { trigger: ReactNode; items: MenuEntry[]; align?: 'start' | 'end'; header?: ReactNode }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align={align} sideOffset={8} className="popover min-w-52 p-1.5">
          {header}
          {items.map((item) => (
            <div key={item.label}>
              {item.separatorBefore && <DropdownMenu.Separator className="my-1.5 h-px bg-line" />}
              <DropdownMenu.Item
                disabled={item.disabled}
                onSelect={item.onSelect}
                className={cx('menu-item', item.danger && 'text-rose data-[highlighted]:!bg-[#fdecef] data-[highlighted]:!text-[#b3283f]')}
              >
                {item.icon && <item.icon size={16} strokeWidth={2} />}
                {item.label}
              </DropdownMenu.Item>
            </div>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

// ------------------------------------------------------------------ form fields

export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-[12.5px] text-rose">{error}</span>
             : hint && <span className="mt-1 block text-[12.5px] text-ink-3">{hint}</span>}
    </label>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cx('field', className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} rows={3} className={cx('field', className)} {...props} />;
});

export interface Option {
  value: string;
  label: string;
  hint?: string;
  icon?: LucideIcon;
}

export function Select({ value, onChange, options, placeholder = 'Choose…', disabled, className, size = 'md' }: {
  value: string | undefined;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <SelectPrimitive.Root value={value || undefined} onValueChange={onChange} disabled={disabled}>
      <SelectPrimitive.Trigger
        className={cx('field flex items-center justify-between gap-2 text-left data-[placeholder]:text-ink-3',
          size === 'sm' && '!h-9 !rounded-full !px-4 text-[13.5px]', className)}
      >
        <span className="truncate"><SelectPrimitive.Value placeholder={placeholder} /></span>
        <SelectPrimitive.Icon><ChevronDown size={16} className="text-ink-2" /></SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content position="popper" sideOffset={6} className="popover max-h-80 min-w-[var(--radix-select-trigger-width)] overflow-hidden">
          <SelectPrimitive.Viewport className="p-1.5">
            {options.map((o) => (
              <SelectPrimitive.Item key={o.value} value={o.value} className="menu-item justify-between">
                <span className="flex items-center gap-2.5">
                  {o.icon && <o.icon size={16} className="text-leaf-600" />}
                  <span>
                    <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                    {o.hint && <span className="block text-[12px] text-ink-3">{o.hint}</span>}
                  </span>
                </span>
                <SelectPrimitive.ItemIndicator><Check size={15} strokeWidth={2.6} className="text-leaf-600" /></SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

const WEEK_STARTS = 6; // Saturday; Friday is the day off
const FRIDAY: Matcher = { dayOfWeek: [5] };

export function DateField({ value, onChange, placeholder = 'Pick a date', min, max, noFridays, disabled }: {
  value: string | null | undefined;
  onChange: (value: string) => void;
  placeholder?: string;
  min?: string;
  max?: string;
  noFridays?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? toDate(value) : undefined;
  const blocked: Matcher[] = [];
  if (min) blocked.push({ before: toDate(min) });
  if (max) blocked.push({ after: toDate(max) });
  if (noFridays) blocked.push(FRIDAY);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild disabled={disabled}>
        <button type="button" className={cx('field flex items-center justify-between gap-2 text-left', !value && 'text-ink-3')}>
          {value ? fmtDate(value, 'EEE, MMM d, yyyy') : placeholder}
          <CalendarDays size={16} className="text-leaf-600" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} className="popover p-3">
          <DayPicker
            mode="single"
            selected={selected}
            defaultMonth={selected ?? (min ? toDate(min) : undefined)}
            onSelect={(day) => { if (day) { onChange(toISO(day)); setOpen(false); } }}
            weekStartsOn={WEEK_STARTS}
            disabled={blocked}
            captionLayout="dropdown"
            startMonth={new Date(1950, 0)}
            endMonth={new Date(2035, 11)}
            showOutsideDays
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function DateRangeField({ start, end, onChange, placeholder = 'First day – last day' }: {
  start: string | null;
  end: string | null;
  onChange: (start: string | null, end: string | null) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const range: DateRange | undefined = start ? { from: toDate(start), to: end ? toDate(end) : undefined } : undefined;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" className={cx('field flex items-center justify-between gap-2 text-left', !start && 'text-ink-3')}>
          {start ? (end ? fmtRange(start, end) : `${fmtDate(start)} – …`) : placeholder}
          <CalendarDays size={16} className="text-leaf-600" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} className="popover p-3">
          <DayPicker
            mode="range"
            numberOfMonths={2}
            selected={range}
            defaultMonth={range?.from}
            onSelect={(r) => onChange(r?.from ? toISO(r.from) : null, r?.to ? toISO(r.to) : null)}
            weekStartsOn={WEEK_STARTS}
            disabled={FRIDAY}
            showOutsideDays
          />
          <div className="mt-1 flex items-center justify-between border-t border-line px-1 pt-3">
            <span className="text-[12.5px] text-ink-3">Fridays are the weekly day off.</span>
            <Button size="sm" variant="primary" disabled={!start || !end} onClick={() => setOpen(false)}>Done</Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 'YYYY-MM' with arrows on both sides and a month grid in the middle. */
export function MonthPicker({ value, onChange, max, min }: { value: string; onChange: (m: string) => void; max?: string; min?: string }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(value.slice(0, 4)));
  useEffect(() => { if (open) setYear(Number(value.slice(0, 4))); }, [open, value]);
  const allowed = (m: string) => (!max || m <= max) && (!min || m >= min);
  const step = (n: number) => { const next = addMonths(value, n); if (allowed(next)) onChange(next); };
  return (
    <div className="inline-flex items-center rounded-full border border-line bg-white p-0.5 shadow-card">
      <button type="button" aria-label="Previous month" onClick={() => step(-1)} disabled={!allowed(addMonths(value, -1))}
        className="grid size-8 place-items-center rounded-full text-ink-2 hover:bg-fog disabled:opacity-30"><ChevronLeft size={17} /></button>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button type="button" className="min-w-36 rounded-full px-3 py-1.5 text-center font-semibold hover:bg-fog">{fmtMonth(value)}</button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content sideOffset={8} className="popover w-64 p-3">
            <div className="mb-2 flex items-center justify-between">
              <button type="button" aria-label="Previous year" onClick={() => setYear(year - 1)} className="grid size-8 place-items-center rounded-full hover:bg-fog"><ChevronLeft size={16} /></button>
              <span className="display text-base text-leaf-700">{year}</span>
              <button type="button" aria-label="Next year" onClick={() => setYear(year + 1)} className="grid size-8 place-items-center rounded-full hover:bg-fog"><ChevronRight size={16} /></button>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {MONTH_NAMES.map((name, i) => {
                const key = `${year}-${String(i + 1).padStart(2, '0')}`;
                return (
                  <button
                    key={key} type="button" disabled={!allowed(key)}
                    onClick={() => { onChange(key); setOpen(false); }}
                    className={cx('rounded-lg py-2 text-[13.5px] font-medium transition-colors disabled:opacity-30',
                      key === value ? 'bg-leaf-600 text-white' : 'hover:bg-leaf-50')}
                  >{name}</button>
                );
              })}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <button type="button" aria-label="Next month" onClick={() => step(1)} disabled={!allowed(addMonths(value, 1))}
        className="grid size-8 place-items-center rounded-full text-ink-2 hover:bg-fog disabled:opacity-30"><ChevronRight size={17} /></button>
    </div>
  );
}

// ------------------------------------------------------------------ tabs

export interface TabItem<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  count?: number;
}

/** Rounded tabs whose white pill slides to the chosen one. */
export function Segmented<T extends string>({ value, onChange, items, id }: { value: T; onChange: (v: T) => void; items: TabItem<T>[]; id: string }) {
  return (
    <div role="tablist" className="inline-flex flex-wrap gap-1 rounded-full bg-fog p-1">
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value} role="tab" aria-selected={active} type="button" onClick={() => onChange(item.value)}
            className={cx('relative flex h-9 items-center gap-2 rounded-full px-4 text-[13.5px] font-semibold transition-colors',
              active ? 'text-leaf-700' : 'text-ink-2 hover:text-ink')}
          >
            {active && <motion.span layoutId={`seg-${id}`} transition={spring} className="absolute inset-0 rounded-full bg-white shadow-card" />}
            <span className="relative flex items-center gap-2">
              {item.icon && <item.icon size={15} strokeWidth={2.2} />}
              {item.label}
              {item.count != null && item.count > 0 && (
                <span className={cx('grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11.5px] font-bold',
                  active ? 'bg-leaf-600 text-white' : 'bg-[#d9d7d1] text-ink')}>{item.count}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ dialog

export function Modal({ open, onClose, title, sub, icon: Icon, children, footer, width = 560 }: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  sub?: ReactNode;
  icon?: LucideIcon;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="no-print fixed inset-0 z-50 bg-[#1d2a17]/45 backdrop-blur-[3px]"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
              />
            </Dialog.Overlay>
            <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center p-4 sm:p-6">
              <Dialog.Content asChild forceMount aria-describedby={undefined}>
                <motion.div
                  className="pointer-events-auto flex max-h-[calc(100dvh-48px)] w-full flex-col rounded-3xl bg-white shadow-pop"
                  style={{ maxWidth: width }}
                  initial={{ opacity: 0, y: 28, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 14, scale: 0.97, transition: { duration: 0.14 } }}
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                >
                  <div className="no-print flex items-start gap-3.5 px-7 pt-6 pb-4">
                    {Icon && <IconTile icon={Icon} tone="leaf" size={44} />}
                    <div className="min-w-0 flex-1">
                      <Dialog.Title className="display text-[22px] text-leaf-700">{title}</Dialog.Title>
                      {sub && <p className="mt-0.5 text-ink-2">{sub}</p>}
                    </div>
                    <Dialog.Close asChild>
                      <button type="button" aria-label="Close" className="-mr-2 grid size-9 place-items-center rounded-full text-ink-2 hover:bg-fog">
                        <X size={18} />
                      </button>
                    </Dialog.Close>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-6">{children}</div>
                  {footer && <div className="no-print flex items-center justify-end gap-2.5 rounded-b-3xl border-t border-line bg-mist/60 px-7 py-4">{footer}</div>}
                </motion.div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

/** A small "are you sure?" for the few actions that cannot be undone. */
export function Confirm({ open, onClose, onConfirm, title, children, confirmLabel, danger, loading }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; children: ReactNode;
  confirmLabel: string; danger?: boolean; loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} width={440}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
      </>}
    >
      <div className="text-ink-2">{children}</div>
    </Modal>
  );
}

// ------------------------------------------------------------------ notifications

export const notify = {
  done: (message: string, description?: string) => toast.success(message, { description }),
  failed: (err: unknown) => {
    const code = (err as { code?: string })?.code;
    toast.error(errorText(err), { description: code });
  },
};
