import { useId, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, CircleDashed, Gavel, Hourglass, Inbox, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { AdminBatch, DoubleReviewCounts, ReviewMode, SyncHealth } from '../api/review';
import { useAdminOverview, useDedupSettings, useUpdateReviewMode } from '../hooks/useReview';
import { NOTE_KINDS, type NoteKind } from '../notes';
import { abstentionLabel, answerLabel, formatDateTime, formatNumber, issueLabel, resolutionLabel, verdictLabel } from '../utils';
import InfoTip from './InfoTip';
import PeriodFilter from './PeriodFilter';
import { usePeriod } from '../hooks/usePeriod';


export default function AdminOverview() {
  const { t } = useTranslation();
  const period = usePeriod();
  const overview = useAdminOverview(period.period);
  const o = overview.data;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-semibold text-gray-900">{t('dedup.admin.overview.title')}</h1>
      <p className="mt-1 text-sm text-gray-600">{t('dedup.admin.overview.subtitle')}</p>

      <ReviewModeSwitch />

      <div className="mt-6">
        <PeriodFilter state={period} />
        {period.filtered && <p className="mt-2 text-xs text-gray-500">{t('dedup.admin.period.overviewHint')}</p>}
      </div>

      {overview.isLoading && <div className="mt-6 h-40 animate-pulse rounded-xl bg-gray-100" />}
      {overview.error && (
        <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Could not load progress: {overview.error.message}
        </div>
      )}

      {o && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat icon={<Inbox className="h-4 w-4" />} label={t('dedup.admin.overview.stat.givenOut')} value={o.totals.assigned}
              tip={t('dedup.admin.overview.stat.givenOutTip')} />
            <Stat icon={<CheckCircle2 className="h-4 w-4" />} label={t('dedup.admin.overview.stat.answered')} value={o.totals.done} tone="green"
              tip={t('dedup.admin.overview.stat.answeredTip')} />
            <Stat icon={<Hourglass className="h-4 w-4" />} label={t('dedup.admin.overview.stat.opened')} value={o.totals.in_progress} tone="amber"
              tip={t('dedup.admin.overview.stat.openedTip')} />
            <Stat icon={<CircleDashed className="h-4 w-4" />} label={t('dedup.admin.overview.stat.notOpened')} value={o.totals.not_started}
              tip={t('dedup.admin.overview.stat.notOpenedTip')} />
          </div>

          <DoubleReview d={o.double_review} />

          <Section
            eyebrow={t('dedup.admin.overview.section.batchesEyebrow')}
            title={t('dedup.admin.overview.section.batches')}
            tip={t('dedup.admin.overview.section.batchesTip')}
          >
            {o.batches.length === 0 ? (
              <p className="text-sm text-gray-500">{t('dedup.admin.overview.noBatches')}</p>
            ) : (
              <BatchTable batches={o.batches} />
            )}
          </Section>

          <Section title={t('dedup.admin.overview.section.finalAnswers')} className="mt-4" tip={t('dedup.admin.overview.section.finalAnswersTip')}>
            <FinalAnswers verdicts={o.verdicts} categories={o.verdict_categories ?? {}} />
          </Section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Section title={t('dedup.admin.overview.section.couldntAnswer')} className="mt-4" tip={t('dedup.admin.overview.section.couldntAnswerTip')}>
              <Counts rows={o.abstention_reasons} label={abstentionLabel} empty={t('dedup.admin.overview.noneSoFar')} />
            </Section>
            <Section title={t('dedup.admin.overview.section.dataProblems')} className="mt-4" tip={t('dedup.admin.overview.section.dataProblemsTip')}>
              <Counts rows={o.issues} label={issueLabel} empty={t('dedup.admin.overview.noneSoFar')} />
            </Section>
          </div>

          <SyncLine sync={o.sync} />
        </>
      )}
    </div>
  );
}

// Labels: dedup.admin.mode.<mode>.label / .help.
const MODES: ReviewMode[] = ['single', 'double'];

// How pairs handed out from now on are reviewed. Single while only one person annotates,
// so answers still reach BDRC; double once there are two or more.
function ReviewModeSwitch() {
  const { t } = useTranslation();
  const settings = useDedupSettings();
  const update = useUpdateReviewMode();
  const s = settings.data;
  if (!s) return null;

  const choose = async (mode: ReviewMode) => {
    if (mode === s.review_mode) return;
    try {
      await update.mutateAsync(mode);
      toast.success(t(`dedup.admin.mode.${mode}.switched`));
    } catch (e) {
      toast.error(t('dedup.admin.mode.failed', { error: (e as Error).message }));
    }
  };

  return (
    <section
      className={`mt-6 rounded-xl border p-4 shadow-sm sm:p-5 ${
        s.review_mode === 'single' ? 'border-amber-200 bg-amber-50/60' : 'border-gray-200 bg-white'
      }`}
    >
      <h2 className="flex items-center gap-1 text-sm font-semibold text-gray-900">
        {t('dedup.admin.mode.title')}
        <InfoTip text={t('dedup.admin.mode.titleTip')} />
      </h2>
      {s.review_mode === 'single' && (
        <p className="mt-1 flex items-center gap-1.5 text-sm text-amber-900">
          <AlertTriangle className="h-4 w-4 text-amber-600" /> {t('dedup.admin.mode.singleWarning')}
        </p>
      )}
      <fieldset className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2" disabled={update.isPending}>
        <legend className="sr-only">{t('dedup.admin.mode.title')}</legend>
        {MODES.map((m) => (
          <label
            key={m}
            className={`flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-3 ${
              s.review_mode === m ? 'border-gray-900 ring-1 ring-gray-900' : 'border-gray-200 hover:border-gray-400'
            }`}
          >
            <input
              type="radio"
              name="review-mode"
              className="mt-1 cursor-pointer"
              checked={s.review_mode === m}
              onChange={() => choose(m)}
            />
            <span>
              <span className="block text-sm font-medium text-gray-900">{t(`dedup.admin.mode.${m}.label`)}</span>
              <span className="block text-xs text-gray-600">{t(`dedup.admin.mode.${m}.help`)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {s.updated_at && (
        <p className="mt-2 text-xs text-gray-500">
          {s.updated_by_name
            ? t('dedup.admin.mode.lastChangedBy', { when: formatDateTime(s.updated_at), who: s.updated_by_name })
            : t('dedup.admin.mode.lastChanged', { when: formatDateTime(s.updated_at) })}
        </p>
      )}
    </section>
  );
}

// Each pair goes to two annotators: the same answer is final, anything else goes to an
// adjudicator.
function DoubleReview({ d }: Readonly<{ d: DoubleReviewCounts }>) {
  const { t } = useTranslation();
  const rate = d.both_answered ? Math.round((d.agreed / d.both_answered) * 100) : null;
  return (
    <Section
      title={t('dedup.admin.overview.doubleReview')}
      tip={t('dedup.admin.overview.doubleReviewTip')}
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat icon={<Users className="h-4 w-4" />} label={t('dedup.admin.overview.stat.awaitingSecond')} value={d.awaiting_second}
          tip={t('dedup.admin.overview.stat.awaitingSecondTip')} />
        <Stat icon={<CheckCircle2 className="h-4 w-4" />} label={t('dedup.admin.overview.stat.agreed')} value={d.agreed} tone="green"
          tip={t('dedup.admin.overview.stat.agreedTip')} />
        <Stat icon={<Gavel className="h-4 w-4" />} label={t('dedup.admin.overview.stat.adjudicationWaiting')} value={d.adjudication_waiting} tone="amber"
          tip={t('dedup.admin.overview.stat.adjudicationWaitingTip')} />
        <Stat icon={<Hourglass className="h-4 w-4" />} label={t('dedup.admin.overview.stat.beingAdjudicated')} value={d.adjudication_in_progress} tone="amber"
          tip={t('dedup.admin.overview.stat.beingAdjudicatedTip')} />
        <Stat icon={<CheckCircle2 className="h-4 w-4" />} label={t('dedup.admin.overview.stat.adjudicated')} value={d.adjudicated} tone="green"
          tip={t('dedup.admin.overview.stat.adjudicatedTip')} />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 border-t border-gray-100 pt-4 lg:grid-cols-2">
        <div>
          <div className="flex items-center gap-1 text-xs text-gray-500">
            {t('dedup.admin.overview.agreement')}
            <InfoTip text={t('dedup.admin.overview.agreementTip')} />
          </div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-gray-900">{rate == null ? '—' : `${formatNumber(rate)}%`}</div>
          <div className="text-xs text-gray-500">
            {t('dedup.admin.overview.agreedOf', { n: formatNumber(d.agreed), total: formatNumber(d.both_answered) })}
          </div>
          <Link to="/dedup-admin/adjudications" className="mt-2 inline-block text-sm font-medium text-blue-700 hover:text-blue-800">
            {t('dedup.admin.overview.seeDisputed')} →
          </Link>
        </div>
        <div>
          <div className="mb-2 flex items-center gap-1 text-xs text-gray-500">
            {t('dedup.admin.overview.howSettled')}
            <InfoTip text={t('dedup.admin.overview.howSettledTip')} />
          </div>
          <Counts rows={d.resolutions} label={resolutionLabel} empty={t('dedup.admin.overview.noneSettled')} />
        </div>
      </div>
    </Section>
  );
}

// Shown only when a person is needed: answers are retried until BDRC takes them, and
// "failed" means BDRC rejected one, which a developer has to look at.
function SyncLine({ sync }: Readonly<{ sync: SyncHealth }>) {
  const { t } = useTranslation();
  const failed = sync.counts.failed ?? 0;
  if (failed > 0) {
    return (
      <div className="mt-6 flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-red-900">
            {t('dedup.admin.sync.failed', { count: failed, n: formatNumber(failed) })}
          </p>
          <p className="mt-0.5 text-sm text-red-800">
            {t('dedup.admin.sync.failedHelp')}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {sync.failed.map((f) => (
              <span
                key={f.decision_id}
                className="rounded-md border border-red-200 bg-white px-2 py-0.5 text-sm font-medium tabular-nums text-red-800"
              >
                {t('dedup.pairView.title', { id: f.item_id })}
              </span>
            ))}
          </div>
        </div>
      </div>
    );
  }
  return null;
}

// Like the Outliner's "Available Batches": per batch, how many pairs are left to hand out,
// being worked on, and done. Total and Done come from BDRC. Available is what "Assign me
// work" can still give: new in BDRC and not handed out here. Pairs BDRC sent already
// answered are Done, not Available.
function batchRow(b: AdminBatch) {
  const total = b.n_items;
  const done = b.status_counts.finalized ?? 0;
  const available = b.pairs_available;
  const inProgress = Math.max(0, total - available - done);
  return { total, available, inProgress, done };
}

function BatchTable({ batches }: Readonly<{ batches: AdminBatch[] }>) {
  const { t } = useTranslation();
  // Oldest first: the order "Assign me work" hands batches out in.
  const rows = [...batches]
    .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.batch_id.localeCompare(b.batch_id))
    .map((b, i) => ({ b, n: i + 1, ...batchRow(b) }));
  const sum = (k: 'total' | 'available' | 'inProgress' | 'done') => rows.reduce((n, r) => n + r[k], 0);
  const cols: { key: 'total' | 'available' | 'inProgress' | 'done'; tone?: string }[] = [
    { key: 'total' },
    { key: 'available', tone: 'text-blue-700' },
    { key: 'inProgress', tone: 'text-amber-700' },
    { key: 'done', tone: 'text-green-700' },
  ];
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200">
      <table className="w-full min-w-[560px] text-sm">
        <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
          <tr>
            <th className="px-4 py-3 font-medium">{t('dedup.admin.batch.table.batch')}</th>
            {cols.map((c) => (
              <th key={c.key} className="px-4 py-3 text-right font-medium">
                <span className="inline-flex items-center gap-1">
                  {t(`dedup.admin.batch.table.${c.key}`)}
                  <InfoTip text={t(`dedup.admin.batch.table.${c.key}Tip`)} />
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((r) => (
            <tr key={r.b.batch_id}>
              <td className="px-4 py-3">
                {/* Numbered like the Outliner's batches; the full id on hover. */}
                <span className="font-medium text-gray-900 tabular-nums" title={r.b.batch_id}>
                  {formatNumber(r.n)}
                </span>
              </td>
              {cols.map((c) => (
                <td key={c.key} className={`px-4 py-3 text-right tabular-nums ${r[c.key] ? c.tone ?? 'text-gray-900' : 'text-gray-400'}`}>
                  {formatNumber(r[c.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {rows.length > 1 && (
          <tfoot className="border-t border-gray-200 bg-gray-50 font-medium">
            <tr>
              <td className="px-4 py-3 text-gray-700">{t('dedup.admin.batch.table.allBatches')}</td>
              {cols.map((c) => (
                <td key={c.key} className="px-4 py-3 text-right tabular-nums text-gray-900">
                  {formatNumber(sum(c.key))}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
      {sum('available') === 0 && (
        <p className="border-t border-gray-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          {t('dedup.admin.batch.table.noneLeft')}
        </p>
      )}
    </div>
  );
}

const TONE = { green: 'text-green-700', amber: 'text-amber-700' };

function Stat({ icon, label, value, tone, tip }: Readonly<{
  icon: ReactNode;
  label: string;
  value: number;
  tone?: keyof typeof TONE;
  tip: string;
}>) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
        <span className="text-gray-400">{icon}</span>
        {label}
        <InfoTip text={tip} />
      </div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${tone ? TONE[tone] : 'text-gray-900'}`}>{formatNumber(value)}</div>
    </div>
  );
}

// `eyebrow`: small heading above the title, as on the Outliner overview ("BEC Volume Batches").
function Section({ title, tip, eyebrow, children, className = 'mt-6' }: Readonly<{
  title: string;
  tip?: string;
  eyebrow?: string;
  children: ReactNode;
  className?: string;
}>) {
  return (
    <section className={`${className} rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5`}>
      {eyebrow && <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-red-700">{eyebrow}</div>}
      <h2 className="mb-3 flex items-center gap-1 text-sm font-semibold text-gray-900">
        {title}
        {tip && <InfoTip text={tip} />}
      </h2>
      {children}
    </section>
  );
}

// Answers no longer offered, kept in the counts so the total still adds up.
const OLDER_VERDICTS = ['contains', 'part_of', 'source_dup'];
const CURRENT_VERDICTS = ['same', 'different', 'not_sure'];

/** The final answers: the three current ones and older answer types as one line, beside
 * a panel each for Same and Different showing their pairs' note categories. */
function FinalAnswers({
  verdicts,
  categories,
}: Readonly<{ verdicts: Record<string, number>; categories: Partial<Record<'same' | 'different', Record<string, number>>> }>) {
  const { t } = useTranslation();
  const total = Object.values(verdicts).reduce((a, n) => a + n, 0);
  if (total === 0) return <p className="text-sm text-gray-500">{t('dedup.admin.overview.noAnswers')}</p>;
  // Anything else the server counts goes with the older answers, so nothing is lost.
  const olderKeys = Object.keys(verdicts).filter((k) => !CURRENT_VERDICTS.includes(k));
  const older = olderKeys.reduce((a, k) => a + verdicts[k], 0);
  const olderSplit = [...OLDER_VERDICTS, ...olderKeys.filter((k) => !OLDER_VERDICTS.includes(k))]
    .filter((k) => verdicts[k])
    .map((k) => `${verdictLabel(k)}: ${formatNumber(verdicts[k])}`)
    .join(' · ');
  const rows = [
    ...CURRENT_VERDICTS.map((k) => ({ key: k, label: answerLabel(k), n: verdicts[k] ?? 0, split: undefined as string | undefined })),
    ...(older > 0 ? [{ key: '_older', label: t('dedup.admin.overview.olderAnswers'), n: older, split: olderSplit }] : []),
  ];
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.key}>
            <BarRow label={r.label} n={r.n} of={total} />
            {r.split && <p className="mt-1 text-xs text-gray-500">{r.split}</p>}
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <CategoryPanel verdict="same" pairs={verdicts.same ?? 0} rows={categories.same ?? {}} />
        <CategoryPanel verdict="different" pairs={verdicts.different ?? 0} rows={categories.different ?? {}} />
      </div>
    </div>
  );
}

// One hue per answer, as on the Same / Different buttons: darker for pairs with a
// category, lighter for notes without one, gray for no notes.
const HUE = {
  same: { dot: 'bg-green-600', strong: 'bg-green-600', light: 'bg-green-200' },
  different: { dot: 'bg-red-600', strong: 'bg-red-600', light: 'bg-red-200' },
} as const;

/** One answer's pairs: how many have notes with a category, notes without one, or no
 * notes (one bar split in three, the three adding up to the pairs), and behind a
 * "Categories" button every category of the answer with how many pairs have it. */
function CategoryPanel({ verdict, pairs, rows }: Readonly<{ verdict: 'same' | 'different'; pairs: number; rows: Record<string, number> }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const hue = HUE[verdict];
  const withCategory = rows._with_category ?? 0;
  const parts = [
    { key: 'with', n: withCategory, color: hue.strong, label: t('dedup.admin.overview.withCategory'), tip: t('dedup.admin.overview.withCategoryTip') },
    { key: 'without', n: rows._no_category ?? 0, color: hue.light, label: t('dedup.admin.overview.noCategory'), tip: t('dedup.admin.overview.noCategoryTip') },
    { key: 'none', n: rows._no_notes ?? 0, color: 'bg-gray-200', label: t('dedup.admin.overview.noNotes'), tip: t('dedup.admin.overview.noNotesTip') },
  ];
  // Every category of this answer, chosen or not, most chosen first; then, apart, any of
  // the other answer's categories found on these pairs (a note on a selected passage can
  // have either group's).
  const own = (NOTE_KINDS[verdict] as readonly string[]).map((k) => [k, rows[k] ?? 0] as const).sort((a, b) => b[1] - a[1]);
  const others = Object.entries(rows)
    .filter(([k]) => !k.startsWith('_') && !(NOTE_KINDS[verdict] as readonly string[]).includes(k))
    .sort((a, b) => b[1] - a[1]);
  // Of this answer's own categories: the other answer's ones are not on its list.
  const used = own.filter(([, n]) => n > 0).length;
  const listId = useId();

  return (
    <div className="rounded-lg border border-gray-200 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          <span className={`h-2.5 w-2.5 rounded-full ${hue.dot}`} aria-hidden />
          {answerLabel(verdict)}
        </h3>
        <span className="text-xs tabular-nums text-gray-500">{t('dedup.admin.overview.pairs', { count: pairs, n: formatNumber(pairs) })}</span>
      </div>

      {pairs === 0 ? (
        <p className="mt-3 text-sm text-gray-500">{t('dedup.admin.overview.noneSoFar')}</p>
      ) : (
        <>
          <div className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-gray-100" role="img" aria-label={parts.map((p) => `${p.label}: ${p.n}`).join(', ')}>
            {parts.filter((p) => p.n > 0).map((p) => (
              <span key={p.key} className={`h-full ${p.color}`} style={{ width: `${(p.n / pairs) * 100}%` }} title={`${p.label}: ${formatNumber(p.n)}`} />
            ))}
          </div>
          <ul className="mt-3 space-y-1.5 text-xs">
            {parts.map((p) => (
              <li key={p.key} className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-gray-700">
                  <span className={`h-2.5 w-2.5 rounded-sm ${p.color}`} aria-hidden />
                  {p.label}
                  <InfoTip text={p.tip} />
                </span>
                <span className="tabular-nums text-gray-900">
                  {formatNumber(p.n)} <span className="text-gray-400">({formatShare((p.n / pairs) * 100)})</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-3 border-t border-gray-100 pt-2">
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls={listId}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-1 py-1.5 text-left text-sm font-medium text-gray-800 hover:bg-gray-50"
            >
              <span className="inline-flex items-center gap-1.5">
                {open ? <ChevronDown className="h-4 w-4 text-gray-500" /> : <ChevronRight className="h-4 w-4 text-gray-500" />}
                {t('dedup.admin.overview.categories')}
              </span>
              <span className="text-xs font-normal text-gray-500">{t('dedup.admin.overview.categoriesUsed', { used, total: own.length })}</span>
            </button>
            {open && (
              <div id={listId} className="mt-2">
                <p className="mb-3 text-xs text-gray-500">{t('dedup.admin.overview.categoryShare', { count: withCategory, n: formatNumber(withCategory) })}</p>
                <KindBars kinds={own} verdict={verdict} of={withCategory} color={hue.strong} />
                {others.length > 0 && (
                  <div className="mt-4 border-t border-dashed border-gray-200 pt-3">
                    <h4 className="mb-2 flex items-center gap-1 text-xs font-medium text-gray-700">
                      {t(`dedup.admin.overview.otherHeading.${verdict}`)}
                      <InfoTip text={t(`dedup.admin.overview.otherTip.${verdict}`)} />
                    </h4>
                    <KindBars kinds={others} verdict={verdict} of={withCategory} color="bg-gray-400" />
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Categories as bars, each as long as its share of `of` (63% fills 63% of the line). */
function KindBars({ kinds, verdict, of, color }: Readonly<{ kinds: (readonly [string, number])[]; verdict: 'same' | 'different'; of: number; color: string }>) {
  const { t } = useTranslation();
  return (
    <ul className="space-y-2.5">
      {kinds.map(([k, n]) => {
        const share = of > 0 ? (n / of) * 100 : 0;
        const other = !(NOTE_KINDS[verdict] as readonly string[]).includes(k);
        const name = shortKindLabel(t(`dedup.notes.kind.options.${k as NoteKind}.label`, { defaultValue: k }), verdict, other);
        return (
          <li key={k}>
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className={n === 0 ? 'text-gray-500' : 'text-gray-800'}>{name}</span>
              <span className={`shrink-0 tabular-nums ${n === 0 ? 'text-gray-400' : 'text-gray-900'}`}>
                {formatNumber(n)} {n > 0 && <span className="text-gray-400">({formatShare(share)})</span>}
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
              {n > 0 && <span className={`block h-full rounded-full ${color}`} style={{ width: `${Math.max(share, 1)}%` }} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** "Different (commentary)" -> "Commentary" inside the Different panel, where the
 * answer is already the heading. Other labels as they are. */
function shortKindLabel(label: string, verdict: 'same' | 'different', other: boolean): string {
  if (verdict !== 'different' || other) return label;
  const inner = /^[^(]+\((.+)\)\s*$/.exec(label)?.[1];
  return inner ? inner.charAt(0).toUpperCase() + inner.slice(1) : label;
}

/** A share as "12%", and "<1%" for a share too small to round to 1. */
const formatShare = (pct: number) => (pct > 0 && pct < 1 ? '<1%' : `${formatNumber(Math.round(pct))}%`);

function BarRow({ label, n, of }: Readonly<{ label: ReactNode; n: number; of: number }>) {
  const share = of > 0 ? (n / of) * 100 : 0;
  return (
    <>
      <div className="flex justify-between gap-3 text-sm">
        <span className="min-w-0 text-gray-700">{label}</span>
        <span className="shrink-0 tabular-nums text-gray-900">
          {formatNumber(n)} <span className="text-xs text-gray-400">({formatNumber(Math.round(share))}%)</span>
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
        <span className="block h-full rounded-full bg-gray-700" style={{ width: `${Math.min(share, 100)}%` }} />
      </div>
    </>
  );
}

function Counts({ rows, label, empty }: Readonly<{ rows: Record<string, number>; label: (k: string) => string; empty: string }>) {
  const entries = Object.entries(rows).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((a, [, n]) => a + n, 0);
  if (entries.length === 0) return <p className="text-sm text-gray-500">{empty}</p>;
  return (
    <ul className="space-y-2.5">
      {entries.map(([k, n]) => (
        <li key={k}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="text-gray-700">{label(k)}</span>
            <span className="tabular-nums text-gray-900">
              {formatNumber(n)} <span className="text-xs text-gray-400">({formatNumber(Math.round((n / total) * 100))}%)</span>
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
            <span className="block h-full rounded-full bg-gray-700" style={{ width: `${(n / total) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
