export default function BookDetails({ book }) {
  return (
    <div>
      <h1 className="font-serif text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
        {book.title}
      </h1>
      <p className="mt-2 text-faded">
        by {book.author}
        {book.category && <span className="ml-3 text-sm">{book.category}</span>}
      </p>
      {book.description && (
        <p className="mt-3 max-w-prose text-lg leading-relaxed">{book.description}</p>
      )}
    </div>
  );
}
