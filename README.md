# Book Club Notes

A full-stack web application for book clubs to keep their notes in one place.

**Status: Phase 4, Notes API.** Books can be read, and notes can be created, listed, edited and deleted through the API. There is no playback API and there are no frontend features yet.

## Tech stack

| Area         | Technology                               |
| ------------ | ---------------------------------------- |
| Frontend     | React 19, Vite 8, JavaScript             |
| Styling      | Tailwind CSS 4 (official Vite plugin)    |
| Backend      | Node.js (ES modules), Express 5          |
| Database     | MongoDB Atlas, Mongoose 9                |
| Validation   | Zod (requests), Mongoose (documents)     |
| Logging      | Pino                                     |
| Testing      | Vitest, Supertest, mongodb-memory-server |
| Code quality | ESLint 10, Prettier 3                    |

## Prerequisites

- Node.js 22.13 or later
- npm 10 or later
- A MongoDB Atlas cluster. The API does not start without a database.

## Installation

From the repository root:

```bash
npm run install:all
```

This installs three independent packages: the root (linting and formatting), `client` and `server`. To work on one application only, run `npm install` inside its folder.

## Environment configuration

Copy the template, then fill in your values:

```bash
cp server/.env.example server/.env
```

| Variable           | Required           | Default                                     | Purpose                         |
| ------------------ | ------------------ | ------------------------------------------- | ------------------------------- |
| `NODE_ENV`         | No                 | `production`                                | `development` or `production`   |
| `PORT`             | No                 | `4000`                                      | Port the API listens on         |
| `CLIENT_ORIGIN`    | Only in production | `http://localhost:5173` (development, test) | The browser origin CORS allows  |
| `MONGODB_URI`      | Yes                | None                                        | MongoDB Atlas connection string |
| `SAMPLE_VIDEO_URL` | No                 | An MDN sample clip                          | MP4 given to newly seeded books |

Include a database name in `MONGODB_URI` (`...mongodb.net/<database>`), otherwise MongoDB uses one called `test`.

In Atlas, also create a database user and add your IP address to the network access list.

### Development and production

Set `NODE_ENV` in `server/.env` to `development` or `production`, then restart the API. Both `npm run dev` and `npm start` use that value. Only `npm run dev` restarts the API when code changes.

Values are read in this order, and the first one found wins:

1. Variables already set in the process, such as those from a hosting platform
2. `server/.env.development` or `server/.env.production`, matching `NODE_ENV` (optional)
3. `server/.env`

Configuration is validated at startup. The API exits with a list of problems if a value is invalid or a required one is missing. If `NODE_ENV` is unset, production rules apply.

### Frontend

`client/.env.example` documents `VITE_API_BASE_URL`, which is reserved for the API client and not read yet. Vite puts every `VITE_*` value in the public bundle, so never store secrets there.

All `.env` files are ignored by Git. Only the `.env.example` templates are committed.

## Seeding the database

```bash
npm run seed
```

This adds five fictional books to the database in `MONGODB_URI`. It is safe to run again: it only adds books that are missing, and never changes or deletes existing books, notes, playback progress or AI usage. A seeded book that was deleted is added back.

Changing `SAMPLE_VIDEO_URL` later affects only books added after the change.

## Running locally

Use two terminals, from the repository root:

```bash
npm run dev:server   # http://localhost:4000
npm run dev:client   # http://localhost:5173
```

Check the API:

```bash
curl http://localhost:4000/api/health
```

```json
{
  "status": "ok",
  "database": "connected",
  "uptimeSeconds": 12,
  "timestamp": "2026-01-01T12:00:00.000Z"
}
```

At startup the API connects to MongoDB and creates any missing indexes before it opens the port. If either step fails, it logs the reason and exits with code 1.

## Scripts

Run these from the repository root:

| Command                | Purpose                                     |
| ---------------------- | ------------------------------------------- |
| `npm run dev:client`   | Start the Vite development server           |
| `npm run dev:server`   | Start the API and restart it on changes     |
| `npm run build`        | Build the frontend into `client/dist`       |
| `npm start`            | Start the API without restarting on changes |
| `npm run seed`         | Add the demo books to the database          |
| `npm run lint`         | Check the code with ESLint                  |
| `npm run lint:fix`     | Fix the lint problems that can be automated |
| `npm run format`       | Format all files with Prettier              |
| `npm run format:check` | Check formatting without changing files     |
| `npm test`             | Run the backend tests                       |
| `npm run check`        | Run linting, the formatting check and tests |

Each application also runs on its own. In `client`, use `npm run dev`, `npm run build` or `npm run preview`. In `server`, use `npm run dev`, `npm start`, `npm run seed`, `npm test` or `npm run test:watch`.

## API

| Endpoint                    | Purpose                     | Responses                                                  |
| --------------------------- | --------------------------- | ---------------------------------------------------------- |
| `GET /api/health`           | Liveness                    | 200 while the process is serving requests                  |
| `GET /api/health/ready`     | Readiness                   | 200 if MongoDB answers a ping within 2 seconds, 503 if not |
| `GET /api/books`            | List books, sorted by title | 200, 400, 500, 503                                         |
| `GET /api/books/:id`        | Get one book                | 200, 400, 404, 500, 503                                    |
| `GET /api/books/:id/notes`  | List the notes of a book    | 200, 400, 404, 500, 503                                    |
| `POST /api/books/:id/notes` | Add a note to a book        | 201, 400, 404, 413, 500, 503                               |
| `PUT /api/notes/:noteId`    | Change the text of a note   | 200, 400, 404, 413, 500, 503                               |
| `DELETE /api/notes/:noteId` | Delete a note               | 200, 400, 404, 500, 503                                    |

To try them in Postman, import `postman/book-club-notes.postman_collection.json`. It expects the API on port 4000 and the demo books to be seeded.

### Books

`GET /api/books` takes one optional query parameter:

| Parameter  | Values                                     | If omitted         |
| ---------- | ------------------------------------------ | ------------------ |
| `category` | `Fiction` or `Nonfiction` (case-sensitive) | Returns every book |

```bash
curl http://localhost:4000/api/books
curl "http://localhost:4000/api/books?category=Fiction"
curl http://localhost:4000/api/books/665000000000000000000001
```

Results are in `data`: one object for a single book, or an array for the list. The array is empty if no book matches. A single book looks like this:

```json
{
  "data": {
    "_id": "665000000000000000000001",
    "title": "The Salt Cartographer",
    "author": "Maren Okafor",
    "description": "A mapmaker charts a vanishing coastline and finds that the villages she records are disappearing in the order she draws them.",
    "category": "Fiction",
    "coverImage": "https://placehold.co/400x600?text=The%20Salt%20Cartographer",
    "videoUrl": "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4"
  }
}
```

`description`, `category`, `coverImage` and `videoUrl` are optional, and are left out if a book does not have them.

An unsupported category returns 400:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "field": "query.category", "message": "Must be one of: Fiction, Nonfiction" }]
  }
}
```

A malformed ID also returns 400, with `params.id` as the field. A valid ID that matches no book returns 404:

```json
{
  "error": {
    "code": "BOOK_NOT_FOUND",
    "message": "Book not found"
  }
}
```

### Notes

| Body field  | Create   | Update      | Rules                                                                       |
| ----------- | -------- | ----------- | --------------------------------------------------------------------------- |
| `content`   | Required | Required    | Text of 1 to 2,000 characters, measured after trimming the spaces around it |
| `timestamp` | Required | Not allowed | Position in the video in seconds: a finite number, 0 or more                |

Any other field is rejected with a 400, including `_id`, `bookId`, `createdAt` and `updatedAt`. The book comes from the URL, and the server sets the rest.

Create a note:

```bash
curl -X POST http://localhost:4000/api/books/665000000000000000000001/notes \
  -H "Content-Type: application/json" \
  -d '{"content": "Interesting observation about this chapter.", "timestamp": 125.5}'
```

```json
{
  "data": {
    "_id": "6943a1f0c2b4d85e7f901234",
    "bookId": "665000000000000000000001",
    "content": "Interesting observation about this chapter.",
    "timestamp": 125.5,
    "createdAt": "2026-01-01T12:00:00.000Z",
    "updatedAt": "2026-01-01T12:00:00.000Z"
  }
}
```

List the notes of a book. `data` is an array, sorted by `timestamp` and then by creation date. It is empty if the book has no notes:

```bash
curl http://localhost:4000/api/books/665000000000000000000001/notes
```

Change the text of a note. The response is the whole note with a new `updatedAt`:

```bash
curl -X PUT http://localhost:4000/api/notes/6943a1f0c2b4d85e7f901234 \
  -H "Content-Type: application/json" \
  -d '{"content": "Updated observation about this chapter."}'
```

Delete a note:

```bash
curl -X DELETE http://localhost:4000/api/notes/6943a1f0c2b4d85e7f901234
```

```json
{ "data": { "_id": "6943a1f0c2b4d85e7f901234", "deleted": true } }
```

Invalid input returns 400 and lists every problem found:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "field": "body.content", "message": "Must not be empty" },
      { "field": "body.timestamp", "message": "Must be 0 or more" }
    ]
  }
}
```

An unknown book returns 404 `BOOK_NOT_FOUND`, and an unknown note returns 404 `NOTE_NOT_FOUND`:

```json
{ "error": { "code": "NOTE_NOT_FOUND", "message": "Note not found" } }
```

### Errors

Every failed request, apart from the readiness check, returns this structure. `details` is present only when specific fields are at fault:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "field": "body.content", "message": "Must not be empty" }]
  }
}
```

| Status | Code                   | Cause                            |
| ------ | ---------------------- | -------------------------------- |
| 400    | `MALFORMED_JSON`       | The body is not valid JSON       |
| 400    | `VALIDATION_ERROR`     | A value is missing or invalid    |
| 404    | `NOT_FOUND`            | The route does not exist         |
| 404    | `BOOK_NOT_FOUND`       | No book has the given ID         |
| 404    | `NOTE_NOT_FOUND`       | No note has the given ID         |
| 409    | `DUPLICATE_RESOURCE`   | A unique value is already in use |
| 413    | `PAYLOAD_TOO_LARGE`    | The body is over 100 KB          |
| 4xx    | `BAD_REQUEST`          | Any other client error           |
| 500    | `INTERNAL_ERROR`       | An unexpected failure            |
| 503    | `DATABASE_UNAVAILABLE` | MongoDB cannot be reached        |

In development, 5xx responses also include a `stack`. Each response has an `X-Request-Id` header that matches the `requestId` in the logs.

## Database

| Collection         | Fields                                                                                                                                               | Index, besides `_id`                                |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `books`            | `title` and `author` (required, up to 200 characters), `description`, `category` (`Fiction` or `Nonfiction`), `coverImage`, `videoUrl`               | Unique `title` + `author`: prevents duplicate books |
| `notes`            | `bookId` (required), `content` (required, 1 to 2000 characters after trimming), `timestamp` (required, seconds, 0 or more), `createdAt`, `updatedAt` | `bookId`: finds the notes of a book                 |
| `playbackProgress` | `bookId` (required), `position` (seconds, 0 or more, default 0), `updatedAt`                                                                         | Unique `bookId`: one record per book                |
| `aiUsage`          | `date` (required, UTC, `YYYY-MM-DD`), `count` (whole number, 0 or more, default 0)                                                                   | Unique `date`: one counter per day                  |

MongoDB does not enforce references, so saving a note or playback record checks that its book exists. Query updates such as `updateOne()` skip that check, so code that upserts by `bookId` has to make it.

## Testing

```bash
npm test
```

The tests run against a temporary local MongoDB and never use the database in `MONGODB_URI`. They cover the models and indexes, seeding, the Books and Notes APIs, health checks, error handling, request validation and configuration, and they start the real server and seed script.

The first run downloads a MongoDB binary of about 900 MB, which is then cached.

## Before deploying to production

- [ ] Restrict the MongoDB Atlas IP access list to the API host. Remove `0.0.0.0/0`, which allows connections from anywhere.
- [ ] Set `NODE_ENV=production`, `CLIENT_ORIGIN` and `MONGODB_URI` on the host.
- [ ] Use `/api/health` as the liveness check and `/api/health/ready` as the readiness check.

## Project structure

```text
├── client/              React application
│   └── src/             components, pages, hooks, services, context, utils
├── server/              Express API
│   ├── src/
│   │   ├── app.js       Builds the Express app
│   │   ├── server.js    Startup and graceful shutdown
│   │   ├── config/      Environment and database connection
│   │   ├── routes/      URL to controller mapping
│   │   ├── controllers/ HTTP request and response handling
│   │   ├── services/    Application logic
│   │   ├── repositories/ Database queries
│   │   ├── models/      Mongoose schemas and indexes
│   │   ├── middleware/  Logging, validation, database and error handling
│   │   ├── validators/  Zod schemas for requests
│   │   ├── data/        Seed books
│   │   ├── scripts/     Seed command
│   │   └── utils/       Logger and error class
│   └── tests/
├── postman/             Postman collection for the API
├── ai-logs/             Records of AI assistance
├── eslint.config.js     Lint rules for both applications
└── .prettierrc          Formatting rules for both applications
```

## Design decisions

- **Separate packages:** `client` and `server` have their own dependencies and lockfiles, so each can be installed and deployed alone. Linting and formatting live at the root, so one set of rules covers both.
- **App and server split:** `app.js` opens no port or database connection, which lets tests use it directly.
- **Liveness and readiness are separate:** `/api/health` returns 200 even if the database is down, so an outage does not cause a hosting platform to restart a working API. `/api/health/ready` reports whether it can do useful work.
- **Indexes are built at startup:** the unique indexes protect against duplicates, so the API does not accept requests without them. Startup only adds indexes. Removing or changing one is a manual step.
- **Seeding uses fixed IDs:** a seeded book is recognised even after its title or author has been edited.
- **Private data stays out of the logs:** request bodies, headers and query strings are not logged, and credentials are removed from connection strings.

## Troubleshooting

- **"Vitest failed to find the current suite" on Windows:** the terminal opened with a lowercase drive letter (`c:\`). Change to the same folder with an uppercase `C:\` and run the tests again.
- **Port 5173 is already in use:** Vite stops instead of choosing another port, because CORS allows only `CLIENT_ORIGIN`. Stop the other process, or change both the port in `client/vite.config.js` and `CLIENT_ORIGIN`.
