# Catches in AI-generated code

Problems I found while reviewing and testing code that an AI assistant wrote, and what I changed.

## 1. The library made a network request for every category filter

**Found:** 18 December 2026, while testing the library page in the browser.

**What the AI built:** each click on All, Fiction or Nonfiction sent a new request to the API (`GET /api/books?category=...`), and MongoDB filtered the books.

**Why it was a problem:** there are only five books, and the first request already returns all of them. Every later filter click waited for a network round trip to fetch a subset of data the browser already had, which added latency for the reader and load on the server for no benefit.

**What I changed:** the frontend now loads the book list once, keeps it in memory, and filters it in the browser. It only goes back to the network if the list has not loaded yet, or if the last attempt failed.

**When to revisit:** if the catalogue grows too large to load at once, move filtering and pagination back to the server. The API still supports `?category=`, so only the frontend would change.

See "Filtering the library in the browser" in the README for the trade-offs.

## 2. Every note had to be pinned to a moment in the video

**Found:** 19 December 2026, while reading through the docs and the notes feature.

**What the AI built:** a note's `timestamp` was required everywhere: in the database schema, in the API's validation and in the note form, which always pinned a new note to the video's current position (or to 0:00 when a book had no video). Every note in the list had a time that jumped the video when clicked.

**Why it was a problem:** the video is only a short introduction to the book, while the book itself can be a thousand pages long. Most thoughts about a book have no moment in the video to point to, so forcing a time on them gave notes a meaningless timestamp and a jump that led nowhere useful.

**What I changed:**

- The timestamp is optional. The API accepts `null` or no timestamp, stores `null`, and always returns `timestamp` as a number or `null`.
- The note form has a "Pin to 00:30" checkbox, ticked by default. Unticking it saves the note without a time. A book without a video never pins notes.
- A note without a time shows an empty tab instead of a time, and it is not a button, so clicking it does nothing.
- Pinned notes are listed first in video order, then notes without a time, oldest first. AI summaries send such notes without an `at` field, and the model is told they are about the book in general.
- The sample data has two notes without a time for every book, and tests cover creating, listing, editing and deleting them.

**When to revisit:** a note's time can't be changed after it is created, since editing only changes the text. If readers want to pin or unpin existing notes, the update endpoint would need to accept `timestamp`.
