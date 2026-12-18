import { NOTE_MAX_LENGTH, countCharacters } from './note-content.js';

/** The counter turns red when this many characters or fewer are left. */
const WARN_WHEN_LEFT = 50;

/** The text box shared by new and existing notes, with a character counter below it. */
export default function NoteEditor({ id, label, value, ...props }) {
  const length = countCharacters(value);
  const left = NOTE_MAX_LENGTH - length;
  const tooLong = left < 0;

  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        id={id}
        rows={3}
        value={value}
        aria-invalid={tooLong || undefined}
        aria-describedby={`${id}-count`}
        className={`block w-full resize-y rounded-lg border bg-sheet p-3 font-serif leading-relaxed placeholder:text-faded read-only:opacity-60 ${tooLong ? 'border-danger' : 'border-faded/60'}`}
        {...props}
      />
      <p
        id={`${id}-count`}
        className={`mt-1 text-right text-sm tabular-nums ${left <= WARN_WHEN_LEFT ? 'text-danger' : 'text-faded'} ${tooLong ? 'font-semibold' : ''}`}
      >
        {`${length}/${NOTE_MAX_LENGTH} characters`}
        {tooLong && `. Remove ${-left} to save.`}
      </p>
    </>
  );
}
