import { FilterX, NotebookPen } from 'lucide-react';

interface EmptyStateProps {
  kind: 'first-run' | 'no-results';
  onPrimary: () => void;
  description?: string;
}

export function EmptyState({ kind, onPrimary, description }: EmptyStateProps) {
  if (kind === 'first-run') {
    return (
      <div className="empty-state">
        <div className="empty-icon" aria-hidden>
          <NotebookPen size={22} />
        </div>
        <h3>The log starts here.</h3>
        <p>
          Capture the first useful detail from site. It saves to this device even without signal.
        </p>
        <button type="button" className="button button-primary" onClick={onPrimary}>
          Write the first note
        </button>
      </div>
    );
  }

  return (
    <div className="empty-state">
      <div className="empty-icon" aria-hidden>
        <FilterX size={22} />
      </div>
      <h3>No notes match.</h3>
      <p>{description ?? 'Try another search term or a different trade.'}</p>
      <button type="button" className="button button-secondary" onClick={onPrimary}>
        Clear search &amp; filters
      </button>
    </div>
  );
}
