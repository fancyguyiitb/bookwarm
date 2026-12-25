import { useEffect, useRef, useState } from 'react';

/**
 * One printed page: the PDF drawn on a canvas, with its words alongside for screen
 * readers. `side` decides which edge meets the spine, for the shadow and the corners.
 * `motion` is the class of the page-turn animation it plays when it comes into view.
 */
export default function ReaderPage({ pdf, pageNumber, width, side, motion = '' }) {
  const canvasRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  const height = Math.round(width / pdf.aspectRatio);

  useEffect(() => {
    if (!width) return undefined;
    const render = pdf.renderPage(pageNumber, canvasRef.current, width);
    render.promise.then(
      () => setFailed(false),
      () => setFailed(true),
    );
    return () => render.cancel();
  }, [pdf, pageNumber, width]);

  useEffect(() => {
    let current = true;
    pdf.getPageText(pageNumber).then(
      (words) => current && setText(words),
      () => current && setText(''),
    );
    return () => {
      current = false;
    };
  }, [pdf, pageNumber]);

  const spine = side === 'left' ? 'spine-left rounded-l-sm' : 'spine-right rounded-r-sm';

  return (
    <div
      className={`relative overflow-hidden bg-[#fbf9f4] ${spine} ${motion}`}
      style={{ width, height }}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="block size-full" />
      {failed && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-faded">
          Page {pageNumber} couldn’t be drawn. Turn the page and back to try again.
        </p>
      )}
      <div className="sr-only">
        <p>Page {pageNumber}</p>
        <p className="whitespace-pre-line">{text}</p>
      </div>
    </div>
  );
}
