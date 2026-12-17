import Skeleton from '../ui/Skeleton.jsx';
import BookCard from './BookCard.jsx';

const GRID = 'grid gap-4 md:grid-cols-2 md:gap-6';

export default function BookGrid({ books }) {
  return (
    <ul className={GRID}>
      {books.map((book) => (
        <li key={book._id}>
          <BookCard book={book} />
        </li>
      ))}
    </ul>
  );
}

export function BookGridSkeleton() {
  return (
    <div role="status" aria-label="Loading books" className={GRID}>
      {[1, 2, 3, 4].map((key) => (
        <div key={key} className="flex gap-5 rounded-xl border border-rule bg-sheet p-4 sm:p-5">
          <Skeleton className="aspect-2/3 w-24 shrink-0 sm:w-32" />
          <div className="grow space-y-3 py-1">
            <Skeleton className="h-7 w-4/5" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-16 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
