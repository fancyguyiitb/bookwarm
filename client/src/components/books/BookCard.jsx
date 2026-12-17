import { Link } from 'react-router';
import BookCover from './BookCover.jsx';

export default function BookCard({ book }) {
  return (
    <article className="relative flex h-full gap-5 rounded-xl border border-rule bg-sheet p-4 shadow-xs hover:border-cobalt has-focus-visible:border-cobalt sm:p-5">
      <BookCover book={book} className="w-24 self-start sm:w-32" />
      <div className="min-w-0 py-1">
        <h2 className="font-serif text-xl leading-tight font-semibold text-balance sm:text-2xl">
          {/* The link stretches over the card, so all of it can be clicked. */}
          <Link to={`/books/${book._id}`} className="after:absolute after:inset-0 after:rounded-xl">
            {book.title}
          </Link>
        </h2>
        <p className="mt-1.5 text-sm text-faded">by {book.author}</p>
        {book.category && <p className="text-sm text-faded">{book.category}</p>}
        <p className="mt-3 leading-relaxed">{book.description}</p>
      </div>
    </article>
  );
}
