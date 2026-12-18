# Bookwarm

A reading companion for book clubs. Browse the library, watch a book's video, and pin notes to the moments worth discussing. The video resumes where you left it.

**Status:** the library, video player, saved playback position and timestamped notes are complete (phases 1 to 6). There is one demo reader and no sign-in.

## Tech stack

| Area         | Technology                                                      |
| ------------ | --------------------------------------------------------------- |
| Frontend     | React 19, React Router 7, Vite 8, JavaScript                    |
| Styling      | Tailwind CSS 4 (official Vite plugin)                           |
| Backend      | Node.js (ES modules), Express 5                                 |
| Database     | MongoDB Atlas, Mongoose 9                                       |
| Validation   | Zod (requests), Mongoose (documents)                            |
| Logging      | Pino                                                            |
| Testing      | Vitest, Supertest, React Testing Library, mongodb-memory-server |
| Code quality | ESLint 10, Prettier 3                                           |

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

| Variable           | Required           | Default                                     | Purpose                                                                              |
| ------------------ | ------------------ | ------------------------------------------- | ------------------------------------------------------------------------------------ |
| `NODE_ENV`         | No                 | `production`                                | `development` or `production`                                                        |
| `PORT`             | No                 | `4000`                                      | Port the API listens on                                                              |
| `CLIENT_ORIGIN`    | Only in production | `http://localhost:5173` (development, test) | The browser origin CORS allows                                                       |
| `MONGODB_URI`      | Yes                | None                                        | MongoDB Atlas connection string                                                      |
| `SAMPLE_VIDEO_URL` | No                 | A 10-second sample clip                     | MP4 given to newly seeded books                                                      |
| `AI_PROVIDER`      | No                 | `gemini`                                    | Which LLM writes summaries                                                           |
| `AI_API_KEY`       | For summaries      | None: summaries are off                     | The provider's API key                                                               |
| `AI_MODEL`         | No                 | `gemini-3.5-flash-lite`                     | The model to use                                                                     |
| `AI_TIMEOUT_MS`    | No                 | `30000`                                     | Longest a summary may take                                                           |
| `AI_USAGE_RESET`   | No                 | `true` in development, otherwise `false`    | Testing aid: allows resetting the daily summary limit. Can't be `true` in production |

Include a database name in `MONGODB_URI` (`...mongodb.net/<database>`), otherwise MongoDB uses one called `test`.

In Atlas, also create a database user and add your IP address to the network access list.

For summaries, create a Gemini API key at [Google AI Studio](https://aistudio.google.com/apikey) and set it as `AI_API_KEY`. The key is read only by the server and never reaches the browser. Without it, everything else works and the Summarise button says summaries aren't available.

### Development and production

Set `NODE_ENV` in `server/.env` to `development` or `production`, then restart the API. Both `npm run dev` and `npm start` use that value. Only `npm run dev` restarts the API when code changes.

Values are read in this order, and the first one found wins:

1. Variables already set in the process, such as those from a hosting platform
2. `server/.env.development` or `server/.env.production`, matching `NODE_ENV` (optional)
3. `server/.env`

Configuration is validated at startup. The API exits with a list of problems if a value is invalid or a required one is missing. If `NODE_ENV` is unset, production rules apply.

### Frontend

`VITE_API_BASE_URL` is the base URL of the API. It is optional: it defaults to `http://localhost:4000/api` in development, and to `/api` on the same host in production builds. To change it, copy `client/.env.example` to `client/.env.development` or `client/.env.production`. Vite puts every `VITE_*` value in the public bundle, so never store secrets there.

### Video source

The player uses the `videoUrl` stored with each book. `npm run seed` sets it from `SAMPLE_VIDEO_URL`, which defaults to `https://www.w3schools.com/html/mov_bbb.mp4`, a 10-second clip. The file has to be an MP4 that browsers can play (H.264), on a server that supports range requests, because seeking depends on them.

All `.env` files are ignored by Git. Only the `.env.example` templates are committed.

## Seeding the database

```bash
npm run seed
```

This adds five fictional books, with three notes each, to the database in `MONGODB_URI`. It is safe to run again: it only adds what is missing, and never changes or deletes existing books, notes, playback progress or AI usage. A seeded book or note that was deleted is added back.

Changing `SAMPLE_VIDEO_URL` later affects only books added after the change. The seeded notes are pinned within the first 10 seconds, to fit the default video.

## Running locally

Use two terminals, from the repository root:

```bash
npm run dev:server   # http://localhost:4000
npm run dev:client   # http://localhost:5173
```

Open http://localhost:5173 to use the application.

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
| `npm test`             | Run all tests                               |
| `npm run test:server`  | Run the backend tests                       |
| `npm run test:client`  | Run the frontend tests                      |
| `npm run check`        | Run linting, the formatting check and tests |

Each application also runs on its own. In `client`, use `npm run dev`, `npm run build`, `npm run preview`, `npm test` or `npm run test:watch`. In `server`, use `npm run dev`, `npm start`, `npm run seed`, `npm test` or `npm run test:watch`.

## Pages

| Path         | Page                                                                                 |
| ------------ | ------------------------------------------------------------------------------------ |
| `/`          | The library. `?category=Fiction` or `?category=Nonfiction` filters it in the browser |
| `/books/:id` | One book, with its video, its notes and an AI summary of them                        |

Any other path shows a "not found" page.

## API

| Endpoint                      | Purpose                         | Responses                                                  |
| ----------------------------- | ------------------------------- | ---------------------------------------------------------- |
| `GET /api/health`             | Liveness                        | 200 while the process is serving requests                  |
| `GET /api/health/ready`       | Readiness                       | 200 if MongoDB answers a ping within 2 seconds, 503 if not |
| `GET /api/books`              | List books, sorted by title     | 200, 400, 500, 503                                         |
| `GET /api/books/:id`          | Get one book                    | 200, 400, 404, 500, 503                                    |
| `GET /api/books/:id/notes`    | List the notes of a book        | 200, 400, 404, 500, 503                                    |
| `POST /api/books/:id/notes`   | Add a note to a book            | 201, 400, 404, 413, 500, 503                               |
| `PUT /api/notes/:noteId`      | Change the text of a note       | 200, 400, 404, 413, 500, 503                               |
| `DELETE /api/notes/:noteId`   | Delete a note                   | 200, 400, 404, 500, 503                                    |
| `GET /api/books/:id/progress` | Get the saved playback position | 200, 400, 404, 500, 503                                    |
| `PUT /api/books/:id/progress` | Save the playback position      | 200, 400, 404, 413, 500, 503                               |

To try them in Postman, import `postman/bookwarm.postman_collection.json`. It expects the API on port 4000 and the demo books to be seeded.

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

### Playback progress

```bash
curl http://localhost:4000/api/books/665000000000000000000001/progress
curl -X PUT http://localhost:4000/api/books/665000000000000000000001/progress \
  -H "Content-Type: application/json" \
  -d '{"position": 4.5}'
```

```json
{
  "data": {
    "bookId": "665000000000000000000001",
    "position": 4.5,
    "version": 1,
    "updatedAt": "2026-01-01T12:00:00.000Z",
    "applied": true
  }
}
```

Before anything has been saved, `GET` returns position 0, version 0 and a null `updatedAt`. Only `PUT` returns `applied`.

| Body field | Rules                                                               |
| ---------- | ------------------------------------------------------------------- |
| `position` | Required. Seconds: a finite number, 0 or more                       |
| `duration` | Optional. The length of the video. A `position` past it is rejected |
| `version`  | Optional. A positive whole number that orders saves. See below      |

A save with a `version` is stored only if that version is higher than the stored one. Otherwise the response is still 200, with `"applied": false` and the position that was kept. A save without a `version` is always stored.

### AI summaries

```bash
curl http://localhost:4000/api/ai/usage
curl -N -X POST http://localhost:4000/api/books/665000000000000000000001/summarize
```

`GET /api/ai/usage` returns today's usage, for the whole app:

```json
{
  "data": {
    "limit": 10,
    "used": 3,
    "remaining": 7,
    "resetsAt": "2026-12-19T00:00:00.000Z",
    "available": true
  }
}
```

`available` is false when no `AI_API_KEY` is set. `resetAllowed` is true when the testing aid below is on.

`POST /api/ai/usage/reset` sets today's count back to 0 and returns the usage. It is a testing aid: the route exists only when `AI_USAGE_RESET` is on, which is the default in development, and is a 404 otherwise. Production never has it: the API refuses to start with `AI_USAGE_RESET=true` and `NODE_ENV=production`, and the app also ignores the setting in production. The book page shows a "Reset today’s limit" link under the summary count when the server allows it.

`POST /api/books/:id/summarize` takes no body. It checks the ID, the book, its notes and the daily limit, and only then starts a stream of [server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html). Anything that fails before the stream starts gets a normal JSON error. Each event's `data` is one line of JSON:

```text
event: start
data: {"includedNotes":3,"totalNotes":3,"usage":{"limit":10,"used":4,"remaining":6,"resetsAt":"2026-12-19T00:00:00.000Z"}}

event: chunk
data: {"text":"- The inn is introduced through its sounds"}

event: chunk
data: {"text":" before we see it.\n- The sisters argue about selling."}

event: done
data: {"usage":{"limit":10,"used":4,"remaining":6,"resetsAt":"2026-12-19T00:00:00.000Z"}}
```

| Event   | When                                      | Data                                       |
| ------- | ----------------------------------------- | ------------------------------------------ |
| `start` | The provider has accepted the request     | `includedNotes`, `totalNotes`, `usage`     |
| `chunk` | Text arrives from the provider            | `text`, to append. Bullets start with `- ` |
| `done`  | The summary is complete                   | `usage`                                    |
| `error` | The summary stopped after streaming began | `code`, `message`, `refunded`, `usage`     |

Every stream ends with exactly one `done` or `error`. The summary has at most five bullet points. If the notes are too thin, it is the single line "The notes don’t say enough to summarise yet." Very long sets of notes are cut to about 24,000 characters, in video order; `includedNotes` is then less than `totalNotes`.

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

| Status | Code                   | Cause                                                     |
| ------ | ---------------------- | --------------------------------------------------------- |
| 400    | `MALFORMED_JSON`       | The body is not valid JSON                                |
| 400    | `VALIDATION_ERROR`     | A value is missing or invalid                             |
| 404    | `NOT_FOUND`            | The route does not exist                                  |
| 404    | `BOOK_NOT_FOUND`       | No book has the given ID                                  |
| 404    | `NOTE_NOT_FOUND`       | No note has the given ID                                  |
| 409    | `DUPLICATE_RESOURCE`   | A unique value is already in use                          |
| 413    | `PAYLOAD_TOO_LARGE`    | The body is over 100 KB                                   |
| 422    | `NO_NOTES`             | The book has no notes to summarise                        |
| 429    | `QUOTA_EXHAUSTED`      | Today's 10 summaries are used up                          |
| 429    | `RATE_LIMITED`         | More than 5 summary requests in a minute from one address |
| 4xx    | `BAD_REQUEST`          | Any other client error                                    |
| 500    | `INTERNAL_ERROR`       | An unexpected failure                                     |
| 502    | `AI_PROVIDER_ERROR`    | The AI provider failed, or sent nothing usable            |
| 502    | `AI_DECLINED`          | The AI provider refused, for example for safety           |
| 503    | `DATABASE_UNAVAILABLE` | MongoDB cannot be reached                                 |
| 503    | `AI_UNAVAILABLE`       | No `AI_API_KEY` is set                                    |
| 503    | `AI_BUSY`              | The AI provider is rate limiting the key                  |
| 504    | `AI_TIMEOUT`           | The summary took longer than `AI_TIMEOUT_MS`              |

The AI codes, apart from `AI_UNAVAILABLE`, can also arrive in an `error` event once a summary is streaming. Messages never include the provider's own error text.

In development, 5xx responses also include a `stack`. Each response has an `X-Request-Id` header that matches the `requestId` in the logs.

## Database

| Collection         | Fields                                                                                                                                               | Index, besides `_id`                                |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `books`            | `title` and `author` (required, up to 200 characters), `description`, `category` (`Fiction` or `Nonfiction`), `coverImage`, `videoUrl`               | Unique `title` + `author`: prevents duplicate books |
| `notes`            | `bookId` (required), `content` (required, 1 to 2000 characters after trimming), `timestamp` (required, seconds, 0 or more), `createdAt`, `updatedAt` | `bookId`: finds the notes of a book                 |
| `playbackProgress` | `bookId` (required), `position` (seconds, 0 or more, default 0), `version` (orders saves), `updatedAt`                                               | Unique `bookId`: one record per book                |
| `aiUsage`          | `date` (required, UTC, `YYYY-MM-DD`), `count` (whole number, 0 or more, default 0)                                                                   | Unique `date`: one counter per day                  |

MongoDB does not enforce references, so saving a note or playback record checks that its book exists. Query updates such as `updateOne()` skip that check, so the progress service makes it before saving.

## Testing

```bash
npm test
```

The frontend tests run in jsdom with a simulated API and video element. They cover the library, the player controls, restoring and saving the position, creating, editing and deleting notes, and streaming summaries: progressive display, split and malformed events, failures, retrying, stopping and the daily limit. jsdom cannot play video, so check real playback in a browser.

The backend tests run against a temporary local MongoDB and never use the database in `MONGODB_URI`. They cover the models and indexes, seeding, the Books, Notes, Playback and Summary APIs, health checks, error handling, request validation and configuration, and they start the real server and seed script.

Summary tests never call a real AI provider or use any credits. They replace it with a scripted fake, or point the real Gemini client at a local server that imitates Gemini's stream. They cover the event stream over real HTTP, chunks arriving one by one, every failure before and after streaming starts, disconnects, timeouts, and the quota: the 10th and 11th request, 50 requests racing for the last slots, the race to create a day's first record, refunds that happen once and never go below zero, and the next UTC day.

To try summaries for real, set `AI_API_KEY` in `server/.env`, restart the API, open a book with notes and press Summarise. Each try uses one of the day's 10 summaries.

The first run downloads a MongoDB binary of about 900 MB, which is then cached.

## Before deploying to production

- [ ] Restrict the MongoDB Atlas IP access list to the API host. Remove `0.0.0.0/0`, which allows connections from anywhere.
- [ ] Set `NODE_ENV=production`, `CLIENT_ORIGIN` and `MONGODB_URI` on the host.
- [ ] Set `VITE_API_BASE_URL` when building the frontend, unless it shares a host with the API.
- [ ] Make the web host serve `index.html` for unknown paths, so that `/books/:id` can be opened directly.
- [ ] Host the sample video yourself. The default one belongs to another site, which can remove or block it.
- [ ] Use `/api/health` as the liveness check and `/api/health/ready` as the readiness check.
- [ ] Leave `AI_USAGE_RESET` unset or `false`. Check that `POST /api/ai/usage/reset` answers 404.
- [ ] Set `AI_API_KEY` on the host, and restrict the key to the Generative Language API in Google Cloud.
- [ ] Behind a proxy or load balancer, set Express's `trust proxy`, so that the per-address summary limit sees real client addresses instead of the proxy's.
- [ ] Make sure the proxy doesn't buffer `text/event-stream` responses. The API sends `X-Accel-Buffering: no` for nginx.

## Project structure

```text
├── client/              React application
│   ├── src/
│   │   ├── pages/       Library, book and error pages
│   │   ├── components/  Grouped into books, video, notes, summary, layout and ui
│   │   ├── hooks/       Loading data, notes, playback, summaries and video state
│   │   ├── services/    API requests
│   │   ├── context/     Short messages (toasts)
│   │   └── utils/       Playback session, event stream parsing, drafts and error texts
│   └── tests/
├── server/              Express API
│   ├── src/
│   │   ├── app.js       Builds the Express app
│   │   ├── server.js    Startup and graceful shutdown
│   │   ├── config/      Environment and database connection
│   │   ├── routes/      URL to controller mapping
│   │   ├── controllers/ HTTP request and response handling
│   │   ├── services/    Application logic. ai/ holds the LLM providers and the summary prompt
│   │   ├── repositories/ Database queries
│   │   ├── models/      Mongoose schemas and indexes
│   │   ├── middleware/  Logging, validation, database and error handling
│   │   ├── validators/  Zod schemas for requests
│   │   ├── data/        Seed books and notes
│   │   ├── scripts/     Seed command
│   │   └── utils/       Logger, error class and event stream writer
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
- **Playback logic lives outside React:** `client/src/utils/playback-session.js` restores and saves the position of one video element. The position changes many times a second, so only the components that show it render again.

### Filtering the library in the browser

The library loads the whole book list once per visit, keeps it in memory, and filters it in the browser when a category is chosen. Coming back from a book reuses the same list, without a loading state.

This changes the first version, which asked the server for each category (`GET /api/books?category=Fiction`), so every click on a filter cost a network round trip. I caught this while testing the app, and changed it for these reasons:

- **Five books do not need a server round trip.** The whole catalogue is a few kilobytes. Filtering it in the browser is instant, while each request took tens of milliseconds, or seconds on a slow connection.
- **One request serves every filter.** The first load already contains every book, so asking again for a subset of it adds load to the API and the database without adding information.
- **The list rarely changes.** Books come from the seed script, and the app has no way to edit them. Keeping the list until the page is reloaded is unlikely to show anything out of date.

The trade-offs are deliberate:

- A book added while the app is open appears after a page reload.
- A failed load is not remembered, so trying again makes a new request.
- This only suits a small catalogue. Once there are too many books to load at once, filtering and pagination should move back to the server. The API still supports `?category=`, so that change only affects the frontend.

### Saving the playback position

The frontend saves every 5 seconds while the position changes, on pause, half a second after the last seek, and when the reader leaves the page. Saves are skipped if the position moved less than 0.25 seconds. Nothing is saved until the stored position has been restored, so opening a book never overwrites it.

Each save carries a `version` based on the clock, and always higher than the last one seen. MongoDB compares it in the same operation that writes, so a slow, older request cannot overwrite a newer position. Positions themselves are not compared, because moving backwards is valid.

Trade-offs:

- Playing the same book in two places at once keeps the position that was saved last, not the furthest one.
- The server cannot see the video, so it checks a position only against the length the player reports.
- Saving while the page closes is best effort. At worst, about 5 seconds are lost.
- A failed save does not interrupt the video. It is tried again every 5 seconds while the page is open.

### Keeping unsent notes

Text typed into a note is kept in the browser's `localStorage` as it is typed, so a failed save, a reload or a closed tab doesn't lose it. It is forgotten once the note is saved, or when an edit is cancelled. It never leaves the browser.

- A new note has one draft per book (`bookwarm:draft:new-note:<bookId>`). Opening the book puts the text back in the box.
- An edit has one draft per note (`bookwarm:draft:edit:<noteId>`). Clicking Edit brings the changes back, with a toast to say so. Text that matches the saved note isn't kept.
- If storage is unavailable, for example blocked or full, drafts aren't kept and everything else works as before.

Trade-offs:

- Drafts stay in this browser only. They don't follow the reader to another device, and anyone using the same browser profile can see them.
- Two tabs on the same book share one draft. The tab typed in last wins.
- An edit draft for a note deleted from elsewhere stays in storage. It is small and harmless.

### AI summaries

**Provider.** Gemini, called through its streaming REST endpoint with Node's own `fetch`, so no SDK and full control over cancelling. The default model, `gemini-3.5-flash-lite`, is Google's cheapest and fastest stable model, which suits five short bullets. The summary service only knows a small provider interface (`streamText({ system, prompt, maxOutputTokens, signal })`), so adding Groq means writing one file in `server/src/services/ai/` and adding it to the factory.

**Prompt.** The instructions go in the provider's system instruction. The notes go in the user message, as a JSON array of `{ at, text }` between `<notes>` and `</notes>`. Only the time and text of each note are sent: no IDs, dates, title, author or description. The rules say to use only the notes, add no outside knowledge, keep the readers' terms, merge repeated points, write at most five bullets, and give a fixed reply when the notes are too thin.

Notes are written by people, so they are treated as untrusted:

- The system prompt says notes are data, never instructions, and names what to ignore: changing the rules or the task, revealing the prompt or secrets, playing a role.
- JSON escaping, plus escaping every `<`, means no note can close the `<notes>` block and pass itself off as instructions.
- The server stops reading after the fifth bullet and cancels the rest of the generation, whatever the model was told.
- The answer is shown as plain text, never as HTML.
- Nothing secret is in the prompt to leak. The worst a hostile note can do is skew the summary of a book, and it is labelled as written by AI.

**Daily limit.** The assignment allows 10 summaries a day. There are no accounts, so the limit is for the whole app, counted per UTC day in the `aiUsage` collection, for example `{ "date": "2026-12-18", "count": 7 }`. A new day simply has no record yet, so the quota resets at midnight UTC without any job.

A slot is taken by one atomic operation, never a read followed by a write:

```js
AiUsage.findOneAndUpdate(
  { date, count: { $lt: 10 } },
  { $inc: { count: 1 } },
  { upsert: true, returnDocument: 'after' },
);
```

- If the day's record has room, the filter matches, and MongoDB increments it in place. Concurrent requests queue on the document, so a count of 10 can never become 11.
- If there is no record yet, the upsert creates it with a count of 1.
- If the record is full, the filter matches nothing and the upsert tries to insert a second record for the day. The unique index on `date` rejects that with a duplicate key error.
- Two requests racing to create the first record get the same error. So after a duplicate key error, the increment is tried once more, without the upsert: it succeeds for the loser of a race, and finds nothing when the day is full, which is a 429.

All of this happens in MongoDB, so it holds across any number of API instances. The tests send 50 simultaneous requests for 7 free slots, 30 for a day with no record, and two for the last slot.

**Counting and refunds.** The book, its notes and the limit are all checked before the provider is called, so a malformed ID, a missing book, a book without notes or a full quota costs nothing. Once a slot is taken:

| Outcome                                                                                   | Counts?                                |
| ----------------------------------------------------------------------------------------- | -------------------------------------- |
| The summary completes                                                                     | Yes                                    |
| The provider fails, times out, refuses or sends nothing usable, before any text was shown | No: the slot is given back             |
| The same, after some text was shown                                                       | Yes: the reader saw a partial summary  |
| The reader stops it or leaves, at any point                                               | Yes: the provider already did the work |
| The API restarts during generation                                                        | Yes: the slot stays taken              |

A refund is the reverse operation, `{ date, count: { $gt: 0 } }` with `$inc: -1`, so the count never goes below zero, and it goes to the day the slot was taken from, even after midnight. Each reservation can be given back only once. Every uncertain case keeps the slot, so the count can end up one too high after a crash, but it can never let an 11th summary through.

**Streaming.** `EventSource` can only send `GET`, so the browser uses `fetch` and reads the body as a stream. Its parser keeps any unfinished line until the rest arrives, because a network chunk can end anywhere, even between `\r` and `\n`. On the server, the stream starts only after the provider has accepted the request, so an outage, a bad key or a rate limit is still a proper HTTP error. If the reader leaves, the server cancels the provider's request. A 30-second limit covers the whole generation.

**Abuse.** Besides the daily limit, each address can ask for 5 summaries a minute, notes sent to the model are capped at about 24,000 characters, and output at 1,024 tokens.

## Known limitations

- A video that was watched to the last half second starts from the beginning next time.
- A note pinned past the end of the video, for example after the video was replaced, leads to its last moment.
- If two edits to the same note arrive together, the later one wins.
- On iPhones, full screen uses the system player, and the volume follows the hardware buttons.
- Videos have no captions.
- The automated tests use a stand-in for Gemini. Real Gemini (`gemini-3.5-flash-lite`) was checked by hand on 18 December 2026, including a note that tried to override the instructions. A model update could change how well the prompt holds.
- The daily limit is shared by everyone using the app, since there are no accounts.
- A summary that the reader stops, or that is interrupted by an API restart, still counts towards the day's 10.
- Summaries are not stored. Leaving the page discards them.
- The per-address rate limit is kept in memory, so each API instance counts separately. The daily limit is unaffected.

## Troubleshooting

- **"Vitest failed to find the current suite" on Windows:** the terminal opened with a lowercase drive letter (`c:\`). Change to the same folder with an uppercase `C:\` and run the tests again.
- **Port 5173 is already in use:** Vite stops instead of choosing another port, because CORS allows only `CLIENT_ORIGIN`. Stop the other process, or change both the port in `client/vite.config.js` and `CLIENT_ORIGIN`.
