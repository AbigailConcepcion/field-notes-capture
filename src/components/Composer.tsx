import { useId, useMemo, useState } from 'react';
import type { FormEvent, KeyboardEvent, Ref } from 'react';
import { CornerDownLeft, HardDrive, MapPin, Send, X } from 'lucide-react';
import { TRADES, type TradeType } from '../types';
import { tradeSlug } from '../lib/format';

export interface Draft {
  text: string;
  trade: TradeType;
  location: string;
}

export const TEXT_LIMIT = 2000;
export const LOCATION_LIMIT = 160;

interface ComposerProps {
  variant: 'inline' | 'sheet';
  draft: Draft;
  onDraftChange: (next: Draft) => void;
  recentLocations: string[];
  isOnline: boolean;
  onSubmit: (draft: Draft) => Promise<boolean>;
  onClose?: () => void;
  textareaRef?: Ref<HTMLTextAreaElement>;
}

type Errors = Partial<Record<'text' | 'location', string>>;

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

export function Composer({
  variant,
  draft,
  onDraftChange,
  recentLocations,
  isOnline,
  onSubmit,
  onClose,
  textareaRef,
}: ComposerProps) {
  const uid = useId();
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const update = (patch: Partial<Draft>) => {
    onDraftChange({ ...draft, ...patch });
    if (patch.text !== undefined && errors.text) setErrors((e) => ({ ...e, text: undefined }));
    if (patch.location !== undefined && errors.location) {
      setErrors((e) => ({ ...e, location: undefined }));
    }
  };

  const locationSuggestions = useMemo(() => {
    const typed = draft.location.trim().toLowerCase();
    return recentLocations
      .filter((loc) => loc.toLowerCase() !== typed && (!typed || loc.toLowerCase().includes(typed)))
      .slice(0, 4);
  }, [recentLocations, draft.location]);

  const handleSubmit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (saving) return;

    const nextErrors: Errors = {};
    if (!draft.text.trim()) nextErrors.text = 'Write a note before saving.';
    if (!draft.location.trim()) {
      nextErrors.location = 'Add a location so the next crew can find this.';
    }
    setErrors(nextErrors);

    if (nextErrors.text) {
      document.getElementById(`${uid}-text`)?.focus();
      return;
    }
    if (nextErrors.location) {
      document.getElementById(`${uid}-location`)?.focus();
      return;
    }

    setSaving(true);
    try {
      await onSubmit(draft);
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void handleSubmit();
    }
  };

  const textLength = draft.text.length;
  const counterTone =
    textLength >= TEXT_LIMIT ? 'is-limit' : textLength > TEXT_LIMIT * 0.9 ? 'is-warn' : '';
  const hasDraft = Boolean(draft.text || draft.location);

  return (
    <form
      className={`composer composer-${variant}`}
      onSubmit={(event) => void handleSubmit(event)}
      onKeyDown={handleKeyDown}
      noValidate
      aria-labelledby={`${uid}-title`}
    >
      <div className="composer-head">
        <div>
          <p className="eyebrow eyebrow-dark">
            <span className="eyebrow-line" aria-hidden />
            New entry
          </p>
          <h2 id={`${uid}-title`} className="composer-title">
            Add a field note<span className="brand-period">.</span>
          </h2>
        </div>
        {variant === 'sheet' && onClose ? (
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} aria-hidden />
          </button>
        ) : (
          <span className="composer-hint" aria-hidden>
            Press <kbd>N</kbd> to write
          </span>
        )}
      </div>

      <fieldset className="field">
        <legend className="field-label">Trade</legend>
        <div className="trade-picker">
          {TRADES.map((trade) => (
            <label key={trade} className="trade-option" data-trade={tradeSlug(trade)}>
              <input
                type="radio"
                name={`${uid}-trade`}
                value={trade}
                checked={draft.trade === trade}
                onChange={() => update({ trade })}
              />
              <span>
                <i className="trade-dot" aria-hidden />
                {trade}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="field">
        <label className="field-label" htmlFor={`${uid}-location`}>
          Location
        </label>
        <div className={`input-with-icon${errors.location ? ' is-invalid' : ''}`}>
          <MapPin size={16} aria-hidden />
          <input
            id={`${uid}-location`}
            value={draft.location}
            onChange={(event) => update({ location: event.target.value })}
            maxLength={LOCATION_LIMIT}
            placeholder="e.g. Building B, Level 2 east corridor"
            autoComplete="off"
            enterKeyHint="next"
            aria-invalid={Boolean(errors.location)}
            aria-describedby={errors.location ? `${uid}-location-error` : undefined}
          />
          {draft.location && (
            <button
              type="button"
              className="input-clear"
              onClick={() => update({ location: '' })}
              aria-label="Clear location"
            >
              <X size={14} aria-hidden />
            </button>
          )}
        </div>
        {errors.location && (
          <p className="field-error" id={`${uid}-location-error`}>
            {errors.location}
          </p>
        )}
        {locationSuggestions.length > 0 && (
          <div className="suggestions" role="group" aria-label="Recent locations">
            <span className="suggestions-label">Recent</span>
            {locationSuggestions.map((loc) => (
              <button
                key={loc}
                type="button"
                className="suggestion"
                onClick={() => update({ location: loc })}
              >
                {loc}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${uid}-text`}>
          What happened?
        </label>
        <textarea
          id={`${uid}-text`}
          ref={textareaRef}
          value={draft.text}
          onChange={(event) => update({ text: event.target.value })}
          maxLength={TEXT_LIMIT}
          rows={variant === 'sheet' ? 5 : 6}
          placeholder="Work completed, blockers, material checks, inspection details — whatever the next shift needs to know."
          className={errors.text ? 'is-invalid' : undefined}
          aria-invalid={Boolean(errors.text)}
          aria-describedby={`${uid}-count${errors.text ? ` ${uid}-text-error` : ''}`}
        />
        <div className="field-meta">
          {errors.text ? (
            <p className="field-error" id={`${uid}-text-error`}>
              {errors.text}
            </p>
          ) : (
            <span className="draft-state">{hasDraft ? 'Draft kept on this device' : ''}</span>
          )}
          <span id={`${uid}-count`} className={`char-count ${counterTone}`}>
            {textLength.toLocaleString()} / {TEXT_LIMIT.toLocaleString()}
          </span>
        </div>
      </div>

      <p className="composer-note">
        <HardDrive size={15} aria-hidden />
        <span>
          {isOnline
            ? 'Saved to this device first, then synced to the server.'
            : 'You’re offline. This note stays on this device and syncs when you reconnect.'}
        </span>
      </p>

      <div className="composer-actions">
        {hasDraft && (
          <button
            type="button"
            className="button button-ghost"
            onClick={() => {
              onDraftChange({ ...draft, text: '', location: '' });
              setErrors({});
            }}
          >
            Clear
          </button>
        )}
        <button type="submit" className="button button-primary composer-submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save note'}
          <Send size={15} aria-hidden />
          <kbd className="kbd-on-primary" aria-hidden>
            {IS_MAC ? '⌘' : 'Ctrl'}
            <CornerDownLeft size={11} />
          </kbd>
        </button>
      </div>
    </form>
  );
}
