import { expect, it } from 'vitest';
import { AiUsage, Book, Note, PlaybackProgress } from '../src/models/index.js';
import { seedBooks, seedNotes } from '../src/services/seed.service.js';
import { useTestDatabase } from './helpers/database.js';

useTestDatabase();

const options = { videoUrl: 'https://example.com/video.mp4' };

it('inserts five complete books from both categories', async () => {
  expect(await seedBooks(options)).toEqual({ inserted: 5, existing: 0 });

  const books = await Book.find().lean();
  expect(books).toHaveLength(5);
  expect(new Set(books.map((book) => book.category))).toEqual(new Set(['Fiction', 'Nonfiction']));
  for (const book of books) {
    expect(book).toMatchObject({
      title: expect.any(String),
      author: expect.any(String),
      description: expect.any(String),
      coverImage: expect.stringMatching(/^https:/),
      videoUrl: options.videoUrl,
    });
  }
});

it('changes nothing when run again', async () => {
  await seedBooks(options);
  const before = await Book.find().sort('_id').lean();

  const result = await seedBooks({ videoUrl: 'https://example.com/other.mp4' });

  expect(result).toEqual({ inserted: 0, existing: 5 });
  expect(await Book.find().sort('_id').lean()).toEqual(before);
});

it('creates no duplicates when runs overlap', async () => {
  const results = await Promise.all([seedBooks(options), seedBooks(options), seedBooks(options)]);

  expect(results.reduce((sum, { inserted }) => sum + inserted, 0)).toBe(5);
  expect(await Book.countDocuments()).toBe(5);
});

it('restores a missing book while keeping edits and reader data', async () => {
  await seedBooks(options);
  const [edited, removed] = await Book.find();
  edited.title = 'My own title';
  await edited.save();
  await removed.deleteOne();
  await Note.create({ bookId: edited._id, content: 'Keep me', timestamp: 1 });
  await PlaybackProgress.create({ bookId: edited._id, position: 42 });
  await AiUsage.create({ date: '2026-12-17', count: 3 });

  expect(await seedBooks(options)).toEqual({ inserted: 1, existing: 4 });

  expect((await Book.findById(edited._id)).title).toBe('My own title');
  expect(await Note.countDocuments({ content: 'Keep me' })).toBe(1);
  expect(await PlaybackProgress.countDocuments({ position: 42 })).toBe(1);
  expect(await AiUsage.countDocuments({ count: 3 })).toBe(1);
});

it('accepts a book that already exists under another ID', async () => {
  await seedBooks(options);
  const { title, author } = await Book.findOneAndDelete({});
  await Book.create({ title, author });

  expect(await seedBooks(options)).toEqual({ inserted: 0, existing: 5 });
});

it('adds three pinned notes within the 10-second sample video, and two without a time, to every book', async () => {
  await seedBooks(options);

  expect(await seedNotes()).toEqual({ inserted: 25, existing: 0 });

  for (const { _id } of await Book.find()) {
    const notes = await Note.find({ bookId: _id });
    const pinned = notes.filter(({ timestamp }) => timestamp !== null);
    expect(pinned).toHaveLength(3);
    expect(notes).toHaveLength(5);
    for (const note of pinned) expect(note.timestamp).toBeLessThan(10);
    for (const note of notes) expect(note.createdAt).toBeInstanceOf(Date);
  }
});

it('leaves existing notes as they are when run again', async () => {
  await seedBooks(options);
  await seedNotes();
  const edited = await Note.findOne();
  edited.content = 'My own words';
  await edited.save();
  const before = await Note.find().sort('_id').lean();

  expect(await seedNotes()).toEqual({ inserted: 0, existing: 25 });
  expect(await Note.find().sort('_id').lean()).toEqual(before);
});

it('leaves out the notes of a demo book that is not stored', async () => {
  await seedBooks(options);
  await Book.deleteOne({ _id: '665000000000000000000001' });

  expect(await seedNotes()).toEqual({ inserted: 20, existing: 0 });
});
