import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { WitnessCard } from '../api/review';
import { againstIds, correctionHasNote, goesAgainst, KEEPS_ESCAPE, type NoteEdit, type PairNote } from '../notes';
import { formatNumber } from '../utils';
import AnswerNotes, { NotesToSave } from './AnswerNotes';
import { SourceBadge } from './SourceBadge';

// After "Same work": the plan's preferred access witness (§6.5, Screen 3). Not "which
// reads better", which can reward OCR clean-up. Saved as partner_payload.preferred_mw_id
// (null = no preference). Notes on the whole pair can be added first, above the choices:
// picking a copy saves the answer at once.

export type PreferredChoice = string | null;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  a: WitnessCard;
  b: WitnessCard;
  current?: PreferredChoice;
  /** `notes`: written here, saved with the answer; `removed`: the pair's notes removed here;
   * `edited`: the pair's notes changed here (an admin's correction), in their new form. */
  onPick: (mwId: PreferredChoice, notes: PairNote[], removed: string[], edited: PairNote[]) => Promise<void>;
  /** The person's notes already on the pair, saved with the answer: shown before it. */
  pairNotes?: PairNote[];
  /** Whether `pairNotes` can be removed here: a removal takes effect with the answer, so
   * closing without answering keeps every note. */
  canRemoveNotes?: boolean;
  /** An admin's correction: notes whose type goes against "same" start removed (listed
   * struck through, so they can be kept), and a copy can only be picked once at least
   * one note that fits "same" goes with the answer. */
  correcting?: boolean;
  /** Left out where notes cannot be written. */
  makeNote?: (edit: NoteEdit) => Promise<PairNote>;
  /** An admin's correction: one of the pair's notes after a change made here. */
  reviseNote?: (note: PairNote, edit: NoteEdit) => Promise<PairNote>;
  /** Closed without picking: the notes written here are kept on the pair, not lost. */
  onKeepNotes?: (notes: PairNote[]) => void;
};

export default function PreferredCopyDialog({
  open,
  onOpenChange,
  a,
  b,
  current,
  onPick,
  makeNote,
  reviseNote,
  onKeepNotes,
  pairNotes = [],
  canRemoveNotes = false,
  correcting = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<PairNote[]>([]);
  // The pair's notes removed here: left out of the answer when it is saved; closing
  // without answering keeps them.
  const [removed, setRemoved] = useState<string[]>([]);
  // The pair's notes changed here, by id: saved with the answer, dropped on closing.
  const [edited, setEdited] = useState<Record<string, PairNote>>({});
  useEffect(() => {
    if (!open) return;
    setEdited({});
    setRemoved(correcting ? againstIds(pairNotes, 'same') : []);
    // Only on opening: what the admin keeps or removes afterwards stays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const remove = canRemoveNotes ? (id: string) => setRemoved((r) => [...r, id]) : undefined;
  const shown = pairNotes.map((n) => edited[n.id] ?? n);
  const kept = shown.filter((n) => !removed.includes(n.id));
  // A note saying why the texts are different cannot go with "Same": it must be removed
  // first, or the answer changed. Only where it can be removed (not in an admin's
  // correction, where the warning on the note is all there is).
  // An admin may keep such a note on purpose: it is pointed out, but does not block.
  const contradicted = canRemoveNotes && !correcting && kept.some((n) => goesAgainst(n, 'same'));
  // While a note is being written, a copy cannot be picked: it would save the answer
  // without it.
  const [writingNew, setWriting] = useState(false);
  // Changing one of the pair's notes counts as writing too.
  const [changing, setChanging] = useState(false);
  const writing = writingNew || changing;
  useEffect(() => {
    if (open) setNotes([]);
  }, [open]);
  // An admin's correction needs a note that fits "same", kept or written here.
  const noteMissing = correcting && !correctionHasNote([...kept, ...notes], 'same');
  const blocked = busy || writing || contradicted || noteMissing;
  // Closed without an answer (Cancel, ×, Esc, a click outside).
  const close = () => {
    if (busy) return;
    if (notes.length > 0) onKeepNotes?.(notes);
    setNotes([]);
    onOpenChange(false);
  };

  const pick = async (mwId: PreferredChoice) => {
    if (blocked) return;
    setBusy(true);
    try {
      await onPick(mwId, notes, removed, Object.values(edited));
      onOpenChange(false);
    } catch {
      // The caller already reported the error; keep the dialog open to retry.
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Typing a note: A, B and N are letters, not choices.
      const el = e.target as HTMLElement | null;
      if (writing || el?.closest('input, textarea, [contenteditable="true"], [role="menu"]')) return;
      const k = e.key.toLowerCase();
      if (k === 'a') pick(a.mw_id);
      else if (k === 'b') pick(b.mw_id);
      else if (k === 'n') pick(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, a.mw_id, b.mw_id, blocked, writing, notes, removed, edited]);

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl" {...{ [KEEPS_ESCAPE]: '' }}>
        <DialogHeader>
          <DialogTitle>{t('dedup.preferred.title')}</DialogTitle>
          <DialogDescription>{t('dedup.preferred.description')}</DialogDescription>
        </DialogHeader>

        {correcting ? (
          <NotesToSave
            notes={shown}
            verdict="same"
            onRemove={remove}
            removed={removed}
            onKeep={(id) => setRemoved((r) => r.filter((x) => x !== id))}
            onEdit={reviseNote ? async (note, change) => {
              const next = await reviseNote(note, change);
              setEdited((e) => ({ ...e, [note.id]: next }));
            } : undefined}
            onWriting={setChanging}
          />
        ) : (
          <NotesToSave notes={kept} verdict="same" onRemove={remove} />
        )}
        {contradicted && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-800">
            {t('dedup.answerNotes.sameBlocked')}
          </p>
        )}
        {makeNote && <AnswerNotes notes={notes} group="same" onChange={setNotes} makeNote={makeNote} onWriting={setWriting} />}
        {writing && <p className="text-xs text-amber-700">{t('dedup.answerNotes.finishFirst')}</p>}
        {noteMissing && !writing && <p className="text-xs font-medium text-red-700">{t('dedup.answerNotes.noteNeeded')}</p>}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CopyOption tag="A" card={a} selected={current === a.mw_id} disabled={blocked} onClick={() => pick(a.mw_id)} />
          <CopyOption tag="B" card={b} selected={current === b.mw_id} disabled={blocked} onClick={() => pick(b.mw_id)} />
        </div>

        <button
          onClick={() => pick(null)}
          disabled={blocked}
          className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-4 py-3 text-left text-sm transition-colors disabled:cursor-wait disabled:opacity-60 ${
            current === null ? 'border-gray-800 bg-gray-50' : 'border-gray-200 hover:border-gray-400 hover:bg-gray-50'
          }`}
        >
          <span>
            <span className="block font-medium text-gray-900">{t('dedup.preferred.noPreference')}</span>
            <span className="block text-xs text-gray-500">{t('dedup.preferred.noPreferenceHelp')}</span>
          </span>
          <Kbd>N</Kbd>
        </button>

        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={close} disabled={busy}>
            {t('dedup.common.cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CopyOption({
  tag,
  card,
  selected,
  disabled,
  onClick,
}: Readonly<{ tag: 'A' | 'B'; card: WitnessCard; selected: boolean; disabled: boolean; onClick: () => void }>) {
  const { t } = useTranslation();
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex min-w-0 cursor-pointer flex-col gap-2 rounded-lg border p-4 text-left transition-colors disabled:cursor-wait disabled:opacity-60 ${
        selected ? 'border-gray-800 bg-gray-50' : 'border-gray-200 hover:border-gray-400 hover:bg-gray-50'
      }`}
    >
      <span className="flex items-center justify-between">
        <span className="flex h-7 w-7 items-center justify-center rounded bg-gray-100 text-sm font-semibold text-gray-700">
          {tag}
        </span>
        <Kbd>{tag}</Kbd>
      </span>
      <span className="break-words font-monlam text-base leading-relaxed text-gray-900">
        {card.title_bo || <span className="font-sans text-sm italic text-gray-400">{t('dedup.witness.noTitle')}</span>}
      </span>
      <span className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
        <SourceBadge source={card.etext_source} />
        <span className="tabular-nums">{t('dedup.witness.characters', { n: formatNumber(card.text_length ?? 0) })}</span>
      </span>
    </button>
  );
}

function Kbd({ children }: Readonly<{ children: string }>) {
  return (
    <kbd className="hidden rounded border border-gray-300 px-1.5 font-mono text-[10px] text-gray-500 sm:inline">
      {children}
    </kbd>
  );
}
