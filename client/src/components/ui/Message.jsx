import Button from './Button.jsx';

/** An error or empty state that takes the place of content. */
export default function Message({ title, children, onRetry }) {
  return (
    <div role={onRetry ? 'alert' : undefined} className="max-w-prose py-8">
      <h2 className="font-serif text-xl font-semibold">{title}</h2>
      <div className="mt-2 text-faded">{children}</div>
      {onRetry && (
        <Button className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
