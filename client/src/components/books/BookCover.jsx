import { useState } from 'react';

/** The cover, or the title on a plain cover if the image is missing or fails. */
export default function BookCover({ book, className = '' }) {
  const [failed, setFailed] = useState(false);
  const frame = `aspect-2/3 shrink-0 overflow-hidden rounded-l-sm rounded-r-md border border-ink/10 shadow-md ${className}`;

  // Decorative either way: the title is always next to the cover as text.
  if (!book.coverImage || failed) {
    return (
      <div aria-hidden="true" className={`${frame} flex items-end bg-cobalt p-3`}>
        <span className="font-serif text-sm leading-snug text-white">{book.title}</span>
      </div>
    );
  }
  return (
    <img
      src={book.coverImage}
      alt=""
      width="400"
      height="600"
      onError={() => setFailed(true)}
      className={`${frame} bg-rule object-cover`}
    />
  );
}
