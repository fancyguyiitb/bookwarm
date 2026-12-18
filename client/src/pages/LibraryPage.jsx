import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import BookGrid, { BookGridSkeleton } from '../components/books/BookGrid.jsx';
import CategoryFilter from '../components/books/CategoryFilter.jsx';
import Message from '../components/ui/Message.jsx';
import { useResource } from '../hooks/use-resource.js';
import { getAllBooks, peekAllBooks } from '../services/books.js';
import { useToast } from '../context/toast-context.js';
import { describeError } from '../utils/error-message.js';

const CATEGORIES = ['Fiction', 'Nonfiction'];

export default function LibraryPage() {
  // Kept in the URL, so the filter survives a refresh and the Back button.
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('category');
  const category = CATEGORIES.includes(requested) ? requested : undefined;

  // Loaded once; switching category filters in memory without another request.
  const resource = useResource(getAllBooks);
  const allBooks = resource.data ?? peekAllBooks();
  const status = allBooks ? 'ready' : resource.status;
  const { error, retry } = resource;
  const showToast = useToast();

  useEffect(() => {
    if (error) showToast(`The books didn’t load. ${describeError(error)}`, 'error');
  }, [error, showToast]);
  const books = useMemo(
    () => allBooks?.filter((book) => !category || book.category === category),
    [allBooks, category],
  );

  return (
    <>
      <title>Library | Bookwarm</title>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 pt-4 pb-8 sm:pt-8">
        <div>
          <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">
            What the club is reading
          </h1>
          <p className="mt-3 max-w-prose text-lg text-faded">
            Open a book, watch its video, and pin notes to the moments worth discussing.
          </p>
        </div>
        <CategoryFilter
          selected={category}
          onSelect={(value) =>
            setSearchParams(value ? { category: value } : {}, {
              replace: true,
              preventScrollReset: true,
            })
          }
        />
      </div>

      {status === 'loading' && <BookGridSkeleton />}
      {status === 'error' && (
        <Message title="The books didn’t load" onRetry={retry}>
          {describeError(error)}
        </Message>
      )}
      {status === 'ready' && books.length === 0 && (
        <Message title={category ? `No ${category.toLowerCase()} yet` : 'The library is empty'}>
          {category
            ? 'Choose another category to see more books.'
            : 'Books appear here once they have been added.'}
        </Message>
      )}
      {status === 'ready' && books.length > 0 && <BookGrid books={books} />}
    </>
  );
}
