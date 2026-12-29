import { useEffect, useMemo, useState, type CSSProperties, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Loader2, Search } from 'lucide-react';
import AvatarWrapper from '@/components/AvatarWrapper';
import { Input } from '@/components/ui/input';
import InfoTip from '@/features/dedup/admin/InfoTip';
import PeriodFilter from '@/features/dedup/admin/PeriodFilter';
import { usePeriod } from '@/features/dedup/hooks/usePeriod';
import type { PersonProgress } from '../api/admin';
import { useAnnotators } from '../hooks';
import { useT } from '../i18n';
import { FIELD } from '../utils';
import { spent, tone, utc } from './adminFormat';

type Role = 'all' | 'annotator' | 'admin';
type Status = 'all' | 'working' | 'notStarted';
type SortKey =
  | 'name' | 'given' | 'in_progress' | 'answered' | 'extra_names'
  | 'skipped' | 'minutes' | 'perText' | 'last_activity';

const ROLES: Role[] = ['all', 'annotator', 'admin'];
const STATUSES: Status[] = ['all', 'working', 'notStarted'];

const TH = 'px-3 py-3 text-xs font-medium uppercase tracking-wider text-gray-500';
const TD = 'px-3 py-3 align-middle';
const TD_NUM = `${TD} text-right tabular-nums`;

const started = (p: PersonProgress) => p.given + p.answered + p.skipped > 0;
/** Minutes per text answered or skipped; null before the first one. */
const perText = (p: PersonProgress) => (p.answered + p.skipped ? Math.round(p.minutes / (p.answered + p.skipped)) : null);

/** Every name after the 1st one of each text, together. */
const extraTotal = (p: PersonProgress) => p.extra_names.reduce((sum, n) => sum + n, 0);

function valueOf(p: PersonProgress, key: SortKey): number | string {
  if (key === 'name') return (p.name || p.email).toLowerCase();
  if (key === 'perText') return perText(p) ?? -1;
  if (key === 'last_activity') return p.last_activity ?? '';
  if (key === 'extra_names') return extraTotal(p);
  return p[key];
}

/** Each person's work, with filters by role, status and period. Read-only. */
export default function AdminAnnotators() {
  const t = useT();
  const period = usePeriod();
  const annotators = useAnnotators(period.period);
  const [role, setRole] = useState<Role>('all');
  const [status, setStatus] = useState<Status>('all');
  const [search, setSearch] = useState('');
  // No sort chosen: the backend's order, the busiest first.
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (annotators.data ?? []).filter(
      (p) =>
        (role === 'all' || p.role === role) &&
        (status === 'all' || (status === 'working') === started(p)) &&
        (!q || `${p.name ?? ''} ${p.email}`.toLowerCase().includes(q)),
    );
    if (!sort) return list;
    return [...list].sort((a, b) => {
      const order = String(valueOf(a, sort.key)).localeCompare(String(valueOf(b, sort.key)), undefined, { numeric: true });
      return sort.desc ? -order : order;
    });
  }, [annotators.data, role, status, search, sort]);

  const mostExtra = Math.max(0, ...(annotators.data ?? []).map(extraTotal));

  // Numbers start from the largest, names from A.
  const sortBy = (key: SortKey) =>
    setSort((s) => (s?.key === key ? { key, desc: !s.desc } : { key, desc: key !== 'name' }));

  const ariaSort = (key: SortKey) => {
    if (sort?.key !== key) return 'none';
    return sort.desc ? 'descending' : 'ascending';
  };

  const header = (key: SortKey, right = true, tip?: string) => (
    <th className={`${TH} ${right ? 'text-right' : 'text-left'}`} aria-sort={ariaSort(key)}>
      <span className="inline-flex items-center gap-1">
        <button type="button" onClick={() => sortBy(key)} className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-gray-800">
          {t(`annotators.col.${key}`)}
          {sort?.key === key && (sort.desc ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
        </button>
        {tip && <InfoTip text={tip} />}
      </span>
    </th>
  );

  return (
    <div className="space-y-4 py-6">
      <p className="text-sm text-gray-600">{t('annotators.intro')} {t('annotators.clickName')}</p>

      <div className="flex flex-wrap items-center gap-3">
        <Segments label={t('annotators.role')} options={ROLES} value={role} onChange={setRole} text={(r) => t(`annotators.roles.${r}`)} />
        <Segments label={t('annotators.status')} options={STATUSES} value={status} onChange={setStatus} text={(s) => t(`annotators.statuses.${s}`)} />
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('annotators.search')}
            aria-label={t('annotators.search')}
            className={`h-9 pl-8 ${FIELD}`}
          />
        </div>
      </div>
      <div>
        <PeriodFilter state={period} />
        {period.filtered && <p className="mt-2 text-xs text-gray-500">{t('annotators.periodHint')}</p>}
      </div>

      {annotators.isLoading && (
        <p className="flex items-center gap-2 py-8 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> {t('common.loading')}
        </p>
      )}
      {annotators.isError && (
        <p className="py-8 text-sm text-red-700">{t('overview.loadFailed', { error: (annotators.error as Error).message })}</p>
      )}

      {annotators.data && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="w-full min-w-[1120px] text-sm">
            <thead className="bg-gray-50">
              <tr>
                {header('name', false)}
                {header('given', true, t('annotators.col.givenTip'))}
                {header('in_progress', true, t('annotators.col.in_progressTip'))}
                {header('answered', true, t('annotators.col.answeredTip'))}
                {header('extra_names', true, t('annotators.col.extra_namesTip'))}
                {header('skipped')}
                {header('minutes', true, t('annotators.col.minutesTip'))}
                {header('perText', true, t('annotators.col.perTextTip'))}
                {header('last_activity', false)}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className={`${TD} py-8 text-center text-gray-500`}>
                    {annotators.data.length === 0 ? t('overview.nobody') : t('annotators.noMatch')}
                  </td>
                </tr>
              ) : (
                rows.map((p) => <PersonRow key={p.user_id} person={p} mostExtra={mostExtra} />)
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// The 2nd, 3rd, 4th, 5th, and 6th or later names, in the order of extra_names.
const PLACES = [
  { key: 'second', color: 'bg-blue-600' },
  { key: 'third', color: 'bg-orange-600' },
  { key: 'fourth', color: 'bg-teal-600' },
  { key: 'fifth', color: 'bg-purple-600' },
  { key: 'later', color: 'bg-gray-500' },
] as const;

/** Each place's count (2nd, 3rd...) and all the extra names together, above a bar split by
 * place, as the counts on the Overview; the longest bar is the person with the most. */
function ExtraNames({ person, most }: Readonly<{ person: PersonProgress; most: number }>) {
  const t = useT();
  const [box, setBox] = useState<CSSProperties | null>(null);

  // The box is drawn on top of the page at a fixed place, so it goes when the page moves.
  useEffect(() => {
    if (!box) return;
    const hide = () => setBox(null);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [box]);

  const total = extraTotal(person);
  const number = <span className={`min-w-6 text-right tabular-nums ${tone(total)}`}>{total}</span>;
  if (total === 0) return <div className="flex justify-end">{number}</div>;

  const places = PLACES.map((p, i) => ({ ...p, n: person.extra_names[i] ?? 0 })).filter((p) => p.n > 0);
  const show = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // Below the bar; above it when there is no room left at the bottom of the screen.
    const below = r.bottom + 150 < window.innerHeight;
    setBox({ left: r.left, ...(below ? { top: r.bottom + 6 } : { bottom: window.innerHeight - r.top + 6 }) });
  };
  return (
    <div className="ml-auto w-40" onMouseEnter={show} onMouseLeave={() => setBox(null)}>
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex flex-wrap gap-x-2.5 text-xs text-gray-500">
          {places.map((p) => (
            <span key={p.key} className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className={`h-1.5 w-1.5 rounded-full ${p.color}`} aria-hidden="true" />
              {t(`annotators.place.${p.key}`)} <span className="tabular-nums text-gray-700">{p.n}</span>
            </span>
          ))}
        </div>
        {number}
      </div>
      <div className="mt-1 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
        {places.map((p) => (
          <span key={p.key} className={`h-full min-w-1 ${p.color}`} style={{ width: `${(p.n / most) * 100}%` }} />
        ))}
      </div>
      {box &&
        createPortal(
          <div
            role="tooltip"
            style={box}
            className="pointer-events-none fixed z-[100] w-44 rounded-md bg-gray-900 px-3 py-2 text-xs text-white shadow-lg"
          >
            <div className="flex justify-between gap-4 border-b border-gray-700 pb-1.5 font-medium">
              {t('annotators.col.extra_names')} <span className="tabular-nums">{total}</span>
            </div>
            {places.map((p) => (
              <div key={p.key} className="mt-1.5 flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${p.color}`} aria-hidden="true" />
                {t('annotators.placeName', { place: t(`annotators.place.${p.key}`) })}
                <span className="ml-auto tabular-nums">{p.n}</span>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}

function PersonRow({ person: p, mostExtra }: Readonly<{ person: PersonProgress; mostExtra: number }>) {
  const t = useT();
  const each = perText(p);
  return (
    <tr>
      <td className={TD}>
        <div className="flex items-center gap-3">
          <div className="shrink-0">{p.picture && <AvatarWrapper src={p.picture} alt={p.name || p.email} />}</div>
          <div className="min-w-0">
            <Link
              to={`/author-identification-admin/annotators/${encodeURIComponent(p.user_id)}`}
              title={t('annotators.seeTasks')}
              className={`block truncate font-medium hover:text-blue-700 hover:underline ${started(p) ? 'text-gray-900' : 'text-gray-500'}`}
            >
              {p.name || p.email}
            </Link>
            <div className="truncate text-xs text-gray-500">{t(`roles.${p.role}`)}</div>
          </div>
        </div>
      </td>
      <td className={`${TD_NUM} ${tone(p.given)}`}>{p.given}</td>
      <td className={`${TD_NUM} ${tone(p.in_progress, 'text-amber-700')}`}>{p.in_progress}</td>
      <td className={`${TD_NUM} ${tone(p.answered, 'text-green-700')}`}>{p.answered}</td>
      <td className={TD}><ExtraNames person={p} most={mostExtra} /></td>
      <td className={`${TD_NUM} ${tone(p.skipped)}`}>{p.skipped}</td>
      <td className={`${TD_NUM} ${tone(p.minutes)}`}>{started(p) ? spent(p.minutes) : '–'}</td>
      <td className={`${TD_NUM} ${tone(each ?? 0)}`}>{each === null ? '–' : spent(each)}</td>
      <td className={`${TD} whitespace-nowrap text-gray-600`}>
        {p.last_activity ? (
          utc(p.last_activity).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
        ) : (
          <span className="text-gray-400">{t('overview.notStarted')}</span>
        )}
      </td>
    </tr>
  );
}

export function Segments<K extends string>({ label, options, value, onChange, text }: Readonly<{
  label: string;
  options: K[];
  value: K;
  onChange: (k: K) => void;
  text: (k: K) => string;
}>) {
  // The label shows: two rows of bare buttons ("Everyone / Annotators", "All / Started")
  // do not say what each one filters.
  return (
    <div className="inline-flex items-center gap-2">
      <span className="text-xs font-medium uppercase tracking-wider text-gray-500">{label}</span>
      <SegmentButtons label={label} options={options} value={value} onChange={onChange} text={text} />
    </div>
  );
}

function SegmentButtons<K extends string>({ label, options, value, onChange, text }: Readonly<{
  label: string;
  options: K[];
  value: K;
  onChange: (k: K) => void;
  text: (k: K) => string;
}>) {
  return (
    <div className="inline-flex rounded-md bg-gray-100 p-1" role="group" aria-label={label}>
      {options.map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className={`cursor-pointer rounded px-3 py-1 text-sm font-medium transition-colors ${
            value === k ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          {text(k)}
        </button>
      ))}
    </div>
  );
}
