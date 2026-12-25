# Bookwarm

A reading companion for book clubs. Browse the library, watch a book's video, pin notes to the moments worth discussing, and get an AI summary of them. The video resumes where you left it.

There is one demo reader and no sign-in.

## Features

- **Library** of five seeded books, filtered by category (Fiction, Nonfiction).
- **Book reader**: each book opens as a printed book, two facing pages on a wide screen and one on a phone, turned with buttons, a slider, the arrow keys or by clicking the page edges. It reopens at the page you left. For now every book opens the same sample text.
- **Video player** with custom controls, keyboard support and full screen.
- **Saved playback position**: reopening a book resumes the video.
- **Notes**: add, edit and delete notes. A note can be pinned to a moment in the video, and clicking its time jumps there, or be about the book in general, with no time. Unsent text is kept as a draft in the browser.
- **AI summaries** of a book's notes, streamed as they are written. Limited to 10 a day for the whole app.

## Tech stack

| Area     | Technology                                                      |
| -------- | --------------------------------------------------------------- |
| Frontend | React 19, React Router 7, Vite 8, Tailwind CSS 4                |
| Backend  | Node.js 22, Express 5, Zod, Pino                                |
| Database | MongoDB, Mongoose 9                                             |
| AI       | Google Gemini, streamed to the browser as server-sent events    |
| Testing  | Vitest, Supertest, React Testing Library, mongodb-memory-server |
| Tooling  | ESLint, Prettier, Docker Compose, Nginx                         |

## Quick start (Docker)

Needs only [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine with Compose 2.20+).

```bash
docker compose up --build
```

Open http://localhost:8080. This starts MongoDB, seeds the sample books, then starts the API and the web server. Data is kept in the `mongo-data` volume across restarts; `docker compose down -v` deletes it.

To turn on AI summaries, create a `.env` next to `docker-compose.yml` with a [Gemini API key](https://aistudio.google.com/apikey), then run the command again:

```bash
cp .env.example .env   # then set AI_API_KEY
```

Without a key everything else works, and the Summarise button says summaries aren't available. The key is passed to the API container at runtime only. It is never built into an image or sent to the browser.

## Running without Docker

Needs Node.js 22.13+, npm 10+ and a MongoDB database (for example a free Atlas cluster).

```bash
npm run install:all
cp server/.env.example server/.env   # set MONGODB_URI, optionally AI_API_KEY
npm run seed
npm run dev:server                   # API on http://localhost:4000
npm run dev:client                   # app on http://localhost:5173
```

### Server settings (`server/.env`)

| Variable         | Default                                  | Purpose                                                            |
| ---------------- | ---------------------------------------- | ------------------------------------------------------------------ |
| `MONGODB_URI`    | Required                                 | Connection string. Include the database name (`.../bookwarm`)      |
| `NODE_ENV`       | `production`                             | `development` or `production`                                      |
| `PORT`           | `4000`                                   | API port                                                           |
| `CLIENT_ORIGIN`  | `http://localhost:5173` outside prod     | The browser origin CORS allows. Required in production             |
| `AI_API_KEY`     | None: summaries off                      | Gemini API key. Read by the server only                            |
| `AI_MODEL`       | `gemini-3.5-flash-lite`                  | Gemini model                                                       |
| `AI_TIMEOUT_MS`  | `30000`                                  | Longest a summary may take, 1000 to 50000                          |
| `TRUST_PROXY`    | `0`                                      | Number of reverse proxies in front of the API, for the rate limit  |
| `AI_USAGE_RESET` | `true` in development, otherwise `false` | Testing aid that allows resetting the daily limit. Refused in prod |

Configuration is validated at startup: the API exits with a list of problems rather than starting half-configured. The frontend's only setting is `VITE_API_BASE_URL` (default: `http://localhost:4000/api` in development, `/api` in builds).

## Scripts

Run from the repository root.

| Command                             | Purpose                                     |
| ----------------------------------- | ------------------------------------------- |
| `npm run dev:server` / `dev:client` | Start the API / frontend with live reload   |
| `npm run seed`                      | Add the sample books and notes (idempotent) |
| `npm run generate:book`             | Rebuild the sample PDF from its script      |
| `npm run build`                     | Build the frontend into `client/dist`       |
| `npm test`                          | Run all tests                               |
| `npm run check`                     | Lint, formatting check and all tests        |

Seeding only inserts what is missing, by fixed IDs. It never changes or deletes existing data.

## API

All responses are JSON: `{ "data": ... }` on success, `{ "error": { "code", "message", "details?" } }` on failure. A Postman collection is in `postman/`.

| Endpoint                        | Purpose                                                         |
| ------------------------------- | --------------------------------------------------------------- |
| `GET /api/health`               | Liveness: 200 while the process serves requests                 |
| `GET /api/health/ready`         | Readiness: 200 only if MongoDB answers                          |
| `GET /api/books?category=`      | List books, optionally `Fiction` or `Nonfiction`                |
| `GET /api/books/:id`            | One book                                                        |
| `GET /api/books/:id/pdf`        | The book's reading copy, a PDF (the same sample for every book) |
| `GET /api/books/:id/notes`      | A book's notes: pinned ones in video order, then the rest       |
| `POST /api/books/:id/notes`     | Add a note: `{ content, timestamp? }`                           |
| `PUT /api/notes/:noteId`        | Change a note's text: `{ content }`                             |
| `DELETE /api/notes/:noteId`     | Delete a note                                                   |
| `GET /api/books/:id/progress`   | Saved playback position                                         |
| `PUT /api/books/:id/progress`   | Save the position: `{ position, duration?, version? }`          |
| `GET /api/ai/usage`             | Today's summary count and limit                                 |
| `POST /api/books/:id/summarize` | Stream a summary as server-sent events                          |
| `POST /api/ai/usage/reset`      | Testing aid, exists only when `AI_USAGE_RESET` is on            |

Note content is 1 to 2,000 characters after trimming; timestamps and positions are seconds, 0 or more. A note's `timestamp` is `null`, or left out, for a note that isn't pinned to the video; notes are always returned with `timestamp`, a number or `null`. Unknown body fields are rejected with 400.

A summary streams `start`, then `chunk` events with text, and ends with exactly one `done` or `error`. Anything that fails before streaming starts is a normal JSON error.

Main error codes: `VALIDATION_ERROR` (400), `BOOK_NOT_FOUND` / `NOTE_NOT_FOUND` (404), `NO_NOTES` (422), `QUOTA_EXHAUSTED` and `RATE_LIMITED` (429), `AI_PROVIDER_ERROR` / `AI_DECLINED` (502), `DATABASE_UNAVAILABLE` / `AI_UNAVAILABLE` / `AI_BUSY` (503), `AI_TIMEOUT` (504).

## Design decisions

- **Layered backend.** Routes, controllers, services, repositories and models are separate. `app.js` opens no port or connection, so tests use it directly.
- **Library filtered in the browser.** Five books fit in one small response, so the list loads once and each filter click is instant. The API still supports `?category=` for when the catalogue outgrows this.
- **Playback saves can't go backwards.** The browser saves every 5 seconds, on pause, after a seek and when the page closes. Each save carries an increasing `version`, and MongoDB compares it in the same atomic write, so a slow older request never overwrites a newer position. Nothing is saved until the stored position is restored.
- **The daily AI limit is atomic.** A slot is taken with a single `findOneAndUpdate({ date, count: { $lt: 10 } }, { $inc: { count: 1 } })` against a unique index on the day, so concurrent requests, even across API instances, can never exceed 10. A summary that fails before any text was shown gives its slot back; one the reader saw or stopped counts.
- **Notes are untrusted input to the model.** They are sent as escaped JSON inside a `<notes>` block, separate from the system instructions, which say notes are never instructions. The server cuts the output after five bullets, and the result is shown as plain text, never HTML. Only each note's time and text are sent.
- **The book loads only when it is opened.** The PDF, and pdf.js that draws it (about 130 kB gzipped, plus a worker that parses it off the main thread), are fetched when a book page opens, never for the library. Pages are drawn on canvases; their words are also given to screen readers. The API serves the PDF with an ETag and a day's caching, so returning to a book doesn't download it again.
- **The sample PDF is generated, then committed.** `server/scripts/generate-sample-book.js` lays it out with pdfkit like a trade paperback, using the PDF standard Times fonts so nothing is embedded and the file is about 16 kB. pdfkit is a development dependency and never part of the API image.
- **Failures are explicit.** Liveness and readiness are separate checks, indexes are built before the port opens, and request bodies and credentials are kept out of the logs.

## Testing

```bash
npm test
```

425 tests: 308 for the server against a temporary in-memory MongoDB, and 117 for the frontend in jsdom, where pdf.js is replaced by a fake because jsdom has no canvas. Tests never use your `MONGODB_URI` or call a real AI provider: Gemini is replaced by a scripted fake or a local server that imitates its stream. They cover the quota under concurrent requests, refunds, stream parsing, disconnects and timeouts. The first run downloads a MongoDB binary (about 900 MB), which is then cached.

## Known limitations

- No accounts: anyone who can reach the API can edit or delete any note, and the 10 daily summaries are shared by everyone.
- Only summaries are rate limited (5 a minute per address, kept in memory per API instance). Note and progress writes are not.
- Summaries are not stored, and a summary the reader stops still counts towards the limit.
- Every book opens the same sample PDF, and the page each book was left at is kept in the browser only.
- Playing the same book in two places keeps the position saved last, not the furthest one.
- The sample video is hosted by a third party, which can remove it.
- MongoDB in Docker runs without authentication. It is only reachable on an internal network, but needs authentication before being exposed. The Docker setup serves plain HTTP.

## Deploying

- Serve over HTTPS, set `NODE_ENV=production`, `CLIENT_ORIGIN` and `MONGODB_URI`, and restrict database network access to the API host.
- Set `TRUST_PROXY` to the number of proxies in front of the API, and make sure they don't buffer `text/event-stream` responses.
- The frontend calls `/api` on its own host by default. If it is hosted separately, for example on Vercel with `client/vercel.json`, build it with `VITE_API_BASE_URL` set to the API's public URL, and set the API's `CLIENT_ORIGIN` to the frontend's.
- Use `/api/health` for liveness and `/api/health/ready` for readiness.

## Project structure

```text
client/          React app (pages, components, hooks, services, utils), its tests, Dockerfile and nginx.conf
server/          Express API (routes, controllers, services, repositories, models), the sample PDF (assets/) and the script that makes it (scripts/), its tests and Dockerfile
postman/         Postman collection for the API
ai-logs/         Records of AI assistance
docker-compose.yml
```

## AI usage logs

The `ai-logs/` folder records how AI tools were used to build this project:

- `calude_history.md`: the Claude Code conversation. It could not be exported in full: the turns that Claude Code compacted (summarised to save context) during long sessions are left out. A large part of the conversation was still exported successfully.
- `chat_gpt_ai_logs.md`: a link to the ChatGPT conversation.
- `catches.md`: problems found while reviewing AI-written code, and what was changed.

### A mistake I caught in the AI's design

The AI made a timestamp required on every note, so each note had to be pinned to a moment in the book's video. But the video is only a short introduction, and a book can run to a thousand pages: most notes have no moment in the video to point to. Timestamps are now optional. A note without one is listed after the pinned notes, shows no time, and clicking it does nothing. The sample data includes such notes for every book. The full write-up is catch 2 in `ai-logs/catches.md`.

## Troubleshooting

- **The page loads but no data does:** the API isn't ready. Check `docker compose ps` and `docker compose logs api`.
- **Summaries say they aren't available in Docker:** the root `.env` has no `AI_API_KEY` (`server/.env` isn't used by Docker). Run `docker compose up -d api` after adding it.
- **Port 8080 or 5173 is in use:** for Docker, set `WEB_PORT` and `CLIENT_ORIGIN` in the root `.env`. For Vite, free the port; it doesn't switch ports, because CORS allows only `CLIENT_ORIGIN`.
- **"Vitest failed to find the current suite" on Windows:** open the terminal at the same folder with an uppercase drive letter (`C:\`).
