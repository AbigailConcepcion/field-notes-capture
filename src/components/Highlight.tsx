import { Fragment } from 'react';

interface HighlightProps {
  text: string;
  regex: RegExp | null;
}

/** Wraps every search-term match in <mark>. */
export function Highlight({ text, regex }: HighlightProps) {
  if (!regex) return <>{text}</>;

  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark key={index}>{part}</mark>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  );
}
