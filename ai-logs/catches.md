# Catches in AI-generated code

Problems I found while reviewing and testing code that an AI assistant wrote, and what I changed.

## 1. The library made a network request for every category filter

**Found:** 18 December 2026, while testing the library page in the browser.

**What the AI built:** each click on All, Fiction or Nonfiction sent a new request to the API (`GET /api/books?category=...`), and MongoDB filtered the books.

**Why it was a problem:** there are only five books, and the first request already returns all of them. Every later filter click waited for a network round trip to fetch a subset of data the browser already had, which added latency for the reader and load on the server for no benefit.

**What I changed:** the frontend now loads the book list once, keeps it in memory, and filters it in the browser. It only goes back to the network if the list has not loaded yet, or if the last attempt failed.

**When to revisit:** if the catalogue grows too large to load at once, move filtering and pagination back to the server. The API still supports `?category=`, so only the frontend would change.

See "Filtering the library in the browser" in the README for the trade-offs.
