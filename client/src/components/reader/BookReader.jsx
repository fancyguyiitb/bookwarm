import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useToast } from '../../context/toast-context.js';
import { useBookPdf } from '../../hooks/use-book-pdf.js';
import { describeError } from '../../utils/error-message.js';
import { readPage, writePage } from '../../utils/reading-position.js';
import {
  clampPage,
  describePages,
  nextPage,
  pagesShownWith,
  previousPage,
} from '../../utils/spreads.js';
import ReaderPage from './ReaderPage.jsx';

/** Below this width two pages would be too small to read, so one is shown at a time. */
const SPREAD_MIN_WIDTH = 720;
/** The thickest the stacked page edges get, at the very start or end of the book. */
const MAX_EDGE = { spread: 10, single: 6 };

/** The width of an element's content, kept up to date. 0 until it has been measured. */
function useWidth(ref) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    setWidth(element.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

function Chevron({ direction }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
      <path
        d={direction === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TurnButton({ label, direction, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="grid size-11 shrink-0 place-items-center rounded-lg text-white hover:bg-white/15 focus-visible:outline-white disabled:opacity-30"
      {...props}
    >
      <Chevron direction={direction} />
    </button>
  );
}

/**
 * The pages already read, or still to come, seen from the side. Their thickness shows how
 * far through the book the reader is; clicking them turns a page.
 */
function PageEdges({ thickness, side, height, onClick, disabled }) {
  if (thickness === 0) return null;
  return (
    <div
      className={`page-edges self-center ${side === 'left' ? 'rounded-l-sm' : 'rounded-r-sm'} ${disabled ? '' : 'cursor-pointer'}`}
      style={{ width: thickness, height: height - 4 }}
      onClick={disabled ? undefined : onClick}
      aria-hidden="true"
    />
  );
}

/** The inside of the cover, opposite the first page or the last. */
function Endpaper({ width, height, side }) {
  return (
    <div
      aria-hidden="true"
      className={`bg-cobalt-deep ${side === 'left' ? 'rounded-l-sm' : 'rounded-r-sm'}`}
      style={{ width, height }}
    />
  );
}

function Book({ pdf, bookId, stageWidth }) {
  const { pageCount } = pdf;
  const [page, setPage] = useState(() => clampPage(readPage(bookId), pageCount));
  // Which way the last turn went, so the page that comes into view moves the right way.
  const [turn, setTurn] = useState(null);

  const mode = stageWidth >= SPREAD_MIN_WIDTH ? 'spread' : 'single';
  const maxEdge = MAX_EDGE[mode];
  const shown = pagesShownWith(page, pageCount, mode);
  const next = nextPage(page, pageCount, mode);
  const previous = previousPage(page, pageCount, mode);

  // Fits the pages to the width, but never taller than most of the window.
  const available = Math.max(stageWidth - maxEdge * 2, 0);
  const maxHeight = Math.max(Math.round(window.innerHeight * 0.8), 420);
  const pageWidth = Math.floor(
    Math.min(mode === 'spread' ? available / 2 : available, maxHeight * pdf.aspectRatio),
  );
  const pageHeight = Math.round(pageWidth / pdf.aspectRatio);

  useEffect(() => writePage(bookId, page), [bookId, page]);

  function goTo(target, direction) {
    if (target === null || target === page) return;
    setTurn(direction);
    setPage(clampPage(target, pageCount));
  }

  /**
   * The motion for a page that has just come into view. Turning forward, the leaf lands
   * on the left and opens out from the spine; turning back, it lands on the right. On a
   * phone there is no facing page, so a forward turn slides the next page in.
   */
  function motionFor(side) {
    if (mode === 'single') {
      if (turn === 'forward') return 'turn-slide-in';
      return turn === 'back' ? 'turn-open-right' : '';
    }
    if (turn === 'forward' && side === 'left') return 'turn-open-left';
    if (turn === 'back' && side === 'right') return 'turn-open-right';
    return '';
  }
  const goNext = () => goTo(next, 'forward');
  const goPrevious = () => goTo(previous, 'back');

  function handleKeyDown(event) {
    // The slider moves itself with the arrow keys.
    if (event.target.type === 'range') return;
    const actions = {
      ArrowRight: goNext,
      PageDown: goNext,
      ArrowLeft: goPrevious,
      PageUp: goPrevious,
      Home: () => goTo(1, 'back'),
      End: () => goTo(pageCount, 'forward'),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }

  const firstShown = shown.find(Boolean);
  const lastShown = shown.filter(Boolean).at(-1);
  const spanned = Math.max(pageCount - 1, 1);
  const before = Math.round((maxEdge * (firstShown - 1)) / spanned);
  const after = Math.round((maxEdge * (pageCount - lastShown)) / spanned);

  const slots = mode === 'spread' ? ['left', 'right'] : ['right'];
  const progress = pageCount > 1 ? ((page - 1) / (pageCount - 1)) * 100 : 100;

  return (
    // Arrow keys turn pages while the focus is anywhere in the reader.
    <div onKeyDown={handleKeyDown}>
      <div
        role="group"
        aria-roledescription="book"
        aria-label="Pages. Use the arrow keys to turn them."
        tabIndex={0}
        className="flex justify-center rounded-lg py-2 outline-offset-4 focus-visible:outline-white"
      >
        <div className="book-shadow flex">
          <PageEdges
            thickness={before}
            side="left"
            height={pageHeight}
            onClick={goPrevious}
            disabled={previous === null}
          />
          {slots.map((side, index) => {
            const number = mode === 'spread' ? shown[index] : shown[0];
            if (number === null) {
              return <Endpaper key={side} side={side} width={pageWidth} height={pageHeight} />;
            }
            return (
              <ReaderPage
                // Keyed by page, so a page that comes into view mounts and plays its motion.
                key={`${side}-${number}`}
                pdf={pdf}
                pageNumber={number}
                width={pageWidth}
                side={side}
                motion={motionFor(side)}
              />
            );
          })}
          <PageEdges
            thickness={after}
            side="right"
            height={pageHeight}
            onClick={goNext}
            disabled={next === null}
          />
        </div>
      </div>

      <div className="mx-auto mt-3 flex max-w-xl items-center gap-2">
        <TurnButton
          label="Previous page"
          direction="left"
          onClick={goPrevious}
          disabled={previous === null}
        />
        <p aria-live="polite" className="grow text-center text-sm text-white tabular-nums">
          {describePages(shown, pageCount)}
        </p>
        <TurnButton label="Next page" direction="right" onClick={goNext} disabled={next === null} />
      </div>
      <input
        type="range"
        aria-label="Go to page"
        aria-valuetext={describePages(shown, pageCount)}
        min="1"
        max={pageCount}
        step="1"
        value={page}
        onChange={(event) => {
          const target = Number(event.target.value);
          goTo(target, target > page ? 'forward' : 'back');
        }}
        className="slider mx-auto block w-full max-w-xl"
        style={{ '--fill': `${progress}%` }}
      />
    </div>
  );
}

/** A book's reading copy, laid out as an open book. The file loads with the book page. */
export default function BookReader({ bookId }) {
  const stageRef = useRef(null);
  const stageWidth = useWidth(stageRef);
  const { status, data: pdf, error, retry } = useBookPdf(bookId);
  const showToast = useToast();

  useEffect(() => {
    if (error) showToast(`The book didn’t open. ${describeError(error)}`, 'error');
  }, [error, showToast]);

  return (
    <section aria-labelledby="reader-heading" className="mt-8">
      <h2 id="reader-heading" className="mb-3 font-serif text-2xl font-semibold">
        Read
      </h2>
      <div className="overflow-hidden rounded-xl bg-ink px-3 pt-4 pb-2 sm:px-6 sm:pt-6 sm:pb-3">
        {/* Measured inside the padding: this is the room the pages have. */}
        <div ref={stageRef}>
          {status === 'loading' && (
            <div role="status" className="grid min-h-80 place-items-center text-white/80">
              Opening the book…
            </div>
          )}
          {status === 'error' && (
            <div role="alert" className="grid min-h-80 place-items-center text-center text-white">
              <div>
                <p className="font-medium">The book didn’t open.</p>
                <p className="mt-1 text-sm text-white/75">{describeError(error)}</p>
                <button
                  type="button"
                  onClick={retry}
                  className="mt-4 min-h-11 rounded-lg bg-white px-4 text-sm font-semibold text-ink"
                >
                  Open the book again
                </button>
              </div>
            </div>
          )}
          {status === 'ready' && <Book pdf={pdf} bookId={bookId} stageWidth={stageWidth} />}
        </div>
      </div>
    </section>
  );
}
