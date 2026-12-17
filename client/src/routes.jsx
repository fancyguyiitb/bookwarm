import Layout from './components/layout/Layout.jsx';
import BookPage from './pages/BookPage.jsx';
import ErrorPage from './pages/ErrorPage.jsx';
import LibraryPage from './pages/LibraryPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export const routes = [
  {
    element: <Layout />,
    errorElement: <ErrorPage />,
    children: [
      { path: '/', element: <LibraryPage /> },
      { path: '/books/:id', element: <BookPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
