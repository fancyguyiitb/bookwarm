/** Shown if rendering fails unexpectedly. The link reloads the app to start clean. */
export default function ErrorPage() {
  return (
    <main className="mx-auto max-w-prose px-4 py-16" role="alert">
      <h1 className="font-serif text-2xl font-semibold">This page stopped working</h1>
      <p className="mt-2 text-faded">Notes you have already saved are safe.</p>
      <a href="/" className="mt-5 inline-block font-semibold text-cobalt underline">
        Go to the library
      </a>
    </main>
  );
}
