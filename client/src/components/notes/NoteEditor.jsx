import { NOTE_MAX_LENGTH } from './note-content.js';

const COUNTER_FROM = NOTE_MAX_LENGTH - 200;

/** The text box shared by new and existing notes, with its length and save errors. */
export default function NoteEditor({ id, label, error, value, ...props }) {
  const { length } = value.trim();
  const tooLong = length > NOTE_MAX_LENGTH;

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
        aria-describedby={`${id}-hint`}
        className="block w-full resize-y rounded-lg border border-faded/60 bg-sheet p-3 font-serif leading-relaxed placeholder:text-faded read-only:opacity-60"
        {...props}
      />
      <div id={`${id}-hint`}>
        {length > COUNTER_FROM && (
          <p className={`mt-1 text-sm ${tooLong ? 'font-semibold text-danger' : 'text-faded'}`}>
            {length.toLocaleString('en')} of {NOTE_MAX_LENGTH.toLocaleString('en')} characters
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm font-medium text-danger">
            {error}
          </p>
        )}
      </div>
    </>
  );
}
