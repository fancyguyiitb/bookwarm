import { useCallback, useEffect } from 'react';
import { Link, useParams } from 'react-router';
import BookWorkspace from '../components/books/BookWorkspace.jsx';
import Message from '../components/ui/Message.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import { useResource } from '../hooks/use-resource.js';
import { fetchBook } from '../services/books.js';
import { useToast } from '../context/toast-context.js';
import { describeError } from '../utils/error-message.js';

function BookSkeleton() {
  return (
    <div role="status" aria-label="Loading book">
      <Skeleton className="h-10 w-2/3 max-w-md" />
      <Skeleton className="mt-3 h-5 w-40" />
      <Skeleton className="mt-4 h-12 w-full max-w-prose" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Skeleton className="aspect-video w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    </div>
  );
}

export default function BookPage() {
  const { id } = useParams();
  const load = useCallback((signal) => fetchBook(id, { signal }), [id]);
  const { status, data: book, error, retry } = useResource(load);
  // A malformed ID gets a 400 and an unknown one a 404. To a reader they are the same.
  const isMissing = error?.status === 400 || error?.status === 404;
  const showToast = useToast();

  useEffect(() => {
    if (!error) return;
    showToast(
      isMissing ? 'That book doesn’t exist.' : `The book didn’t load. ${describeError(error)}`,
      'error',
    );
  }, [error, isMissing, showToast]);

  return (
    <>
      <title>{`${book?.title ?? (isMissing ? 'Book not found' : 'Book')} | Bookwarm`}</title>
      <nav className="mb-4">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center font-semibold text-cobalt hover:underline"
        >
          Back to the library
        </Link>
      </nav>

      {status === 'loading' && <BookSkeleton />}
      {isMissing && (
        <Message title="Book not found">
          The link may be incomplete, or the book may have been removed.
        </Message>
      )}
      {status === 'error' && !isMissing && (
        <Message title="The book didn’t load" onRetry={retry}>
          {describeError(error)}
        </Message>
      )}
      {status === 'ready' && <BookWorkspace key={book._id} book={book} />}
    </>
  );
}
