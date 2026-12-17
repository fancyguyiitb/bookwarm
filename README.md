# Book Club Notes

A full-stack web application for book clubs to keep their notes in one place.

**Status: Phase 1, project setup.** The frontend and backend run, are configured and are tested, but there are no application features yet. The only API endpoint is the health check.

## Tech stack

| Area         | Technology                                  |
| ------------ | ------------------------------------------- |
| Frontend     | React 19, Vite 8, JavaScript                |
| Styling      | Tailwind CSS 4 (official Vite plugin)       |
| Backend      | Node.js (ES modules), Express 5             |
| Database     | MongoDB Atlas, Mongoose 9 (connection only) |
| Testing      | Vitest, Supertest                           |
| Code quality | ESLint 10, Prettier 3                       |

## Prerequisites

- Node.js 22.13 or later
- npm 10 or later
- A MongoDB Atlas cluster. This is optional for local development, where the API can start without a database.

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

| Variable        | Required           | Default                                     | Purpose                         |
| --------------- | ------------------ | ------------------------------------------- | ------------------------------- |
| `NODE_ENV`      | No                 | `production`                                | `development` or `production`   |
| `PORT`          | No                 | `4000`                                      | Port the API listens on         |
| `CLIENT_ORIGIN` | Only in production | `http://localhost:5173` (development, test) | The browser origin CORS allows  |
| `MONGODB_URI`   | Only in production | None                                        | MongoDB Atlas connection string |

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

`status` shows that the API is serving requests. `database` shows the actual connection state, so `"disconnected"` means that MongoDB is not in use.

If `MONGODB_URI` is set but the database cannot be reached, the API exits with an error instead of starting.

## Scripts

Run these from the repository root:

| Command                | Purpose                                     |
| ---------------------- | ------------------------------------------- |
| `npm run dev:client`   | Start the Vite development server           |
| `npm run dev:server`   | Start the API and restart it on changes     |
| `npm run build`        | Build the frontend into `client/dist`       |
| `npm start`            | Start the API without restarting on changes |
| `npm run lint`         | Check the code with ESLint                  |
| `npm run lint:fix`     | Fix the lint problems that can be automated |
| `npm run format`       | Format all files with Prettier              |
| `npm run format:check` | Check formatting without changing files     |
| `npm test`             | Run the backend tests                       |
| `npm run check`        | Run linting, the formatting check and tests |

Each application also runs on its own. In `client`, use `npm run dev`, `npm run build` or `npm run preview`. In `server`, use `npm run dev`, `npm start`, `npm test` or `npm run test:watch`.

## Testing

```bash
npm test
```

The tests cover the health endpoint, security headers, CORS, error responses and environment validation. They need no database, network access or `.env` file.

## Before deploying to production

- [ ] Restrict the MongoDB Atlas IP access list to the API host. Remove `0.0.0.0/0`, which allows connections from anywhere.
- [ ] Set `NODE_ENV=production`, `CLIENT_ORIGIN` and `MONGODB_URI` on the host.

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
│   │   ├── middleware/  404 and error handling
│   │   └── ...          models, repositories, services, utils, validators (empty)
│   └── tests/
├── ai-logs/             Records of AI assistance
├── eslint.config.js     Lint rules for both applications
└── .prettierrc          Formatting rules for both applications
```

## Design decisions

- **Separate packages:** `client` and `server` have their own dependencies and lockfiles, so each can be installed and deployed alone. Linting and formatting live at the root, so one set of rules covers both.
- **App and server split:** `app.js` opens no port or database connection, which lets tests use it directly.
- **Health check reports liveness:** it returns 200 even if the database is down, so that a database outage does not cause a hosting platform to restart a working API.
- **Error responses:** errors are returned as `{ "error": { "message": "..." } }`. Details of 5xx errors are logged on the server and never sent to the client.

## Troubleshooting

- **"Vitest failed to find the current suite" on Windows:** the terminal opened with a lowercase drive letter (`c:\`). Change to the same folder with an uppercase `C:\` and run the tests again.
- **Port 5173 is already in use:** Vite stops instead of choosing another port, because CORS allows only `CLIENT_ORIGIN`. Stop the other process, or change both the port in `client/vite.config.js` and `CLIENT_ORIGIN`.
