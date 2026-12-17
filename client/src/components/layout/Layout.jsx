import { Link, Outlet, ScrollRestoration } from 'react-router';

export default function Layout() {
  return (
    <div className="mx-auto min-h-dvh max-w-6xl px-4 pb-16 sm:px-6 lg:px-8">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-sheet focus:p-3"
      >
        Skip to content
      </a>
      <header className="py-5">
        <Link to="/" className="inline-flex min-h-11 items-center gap-2.5 font-semibold">
          <img src="/favicon.svg" alt="" className="size-7" />
          Bookwarm
        </Link>
      </header>
      <main id="main" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
      <ScrollRestoration />
    </div>
  );
}
