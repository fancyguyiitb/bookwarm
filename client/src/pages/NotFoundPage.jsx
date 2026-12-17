import { Link } from 'react-router';
import Message from '../components/ui/Message.jsx';

export default function NotFoundPage() {
  return (
    <>
      <title>Page not found | Bookwarm</title>
      <Message title="There is no page at this address">
        <Link to="/" className="font-semibold text-cobalt underline">
          Go to the library
        </Link>
      </Message>
    </>
  );
}
