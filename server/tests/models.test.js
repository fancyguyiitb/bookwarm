import mongoose from 'mongoose';
import { beforeEach, describe, expect, it } from 'vitest';
import { AiUsage, Book, ensureIndexes, Note, PlaybackProgress } from '../src/models/index.js';
import { useTestDatabase } from './helpers/database.js';

useTestDatabase();

const bookData = {
  title: 'The Salt Cartographer',
  author: 'Maren Okafor',
  description: 'A mapmaker charts a vanishing coastline.',
  category: 'Fiction',
  coverImage: 'https://example.com/cover.png',
  videoUrl: 'https://example.com/video.mp4',
};

const duplicateKey = expect.objectContaining({ code: 11000 });

/** Expects a ValidationError on exactly the given field. */
async function expectInvalid(operation, field) {
  const error = await operation.then(
    () => undefined,
    (reason) => reason,
  );
  expect(error).toBeInstanceOf(mongoose.Error.ValidationError);
  expect(Object.keys(error.errors)).toEqual([field]);
}

describe('Book', () => {
  it('stores a valid book', async () => {
    const { _id } = await Book.create(bookData);

    const stored = await Book.findById(_id).lean();
    expect(stored).toEqual({ _id: expect.any(mongoose.Types.ObjectId), ...bookData });
  });

  it.each([
    ['category', 'Poetry'],
    ['title', undefined],
    ['title', '   '],
    ['author', undefined],
    ['coverImage', 'javascript:alert(1)'],
    ['videoUrl', 'not a url'],
  ])('rejects %s=%j', async (field, value) => {
    await expectInvalid(Book.create({ ...bookData, [field]: value }), field);
  });

  it('rejects a second book with the same title and author', async () => {
    await Book.create(bookData);

    await expect(Book.create(bookData)).rejects.toEqual(duplicateKey);
    await expect(Book.create({ ...bookData, author: 'Someone Else' })).resolves.toBeDefined();
  });

  it('applies the schema rules to updates', async () => {
    const { _id } = await Book.create(bookData);

    await expectInvalid(Book.updateOne({ _id }, { category: 'Poetry' }).exec(), 'category');
  });
});

describe('Note', () => {
  let bookId;

  beforeEach(async () => {
    bookId = (await Book.create(bookData))._id;
  });

  it('stores a valid note, trimmed and with timestamps', async () => {
    const note = await Note.create({ bookId, content: '  A fine opening.  ', timestamp: 12.5 });

    expect(note).toMatchObject({ content: 'A fine opening.', timestamp: 12.5 });
    expect(note.createdAt).toBeInstanceOf(Date);
    expect(note.updatedAt).toEqual(note.createdAt);
  });

  it('moves updatedAt, but not createdAt, when the note changes', async () => {
    const note = await Note.create({ bookId, content: 'First', timestamp: 0 });
    const { createdAt } = note;
    await new Promise((resolve) => setTimeout(resolve, 5));

    note.content = 'Second';
    await note.save();

    expect(note.createdAt).toEqual(createdAt);
    expect(note.updatedAt.getTime()).toBeGreaterThan(createdAt.getTime());
  });

  it.each([undefined, '', ' \n\t '])('rejects content %j', async (content) => {
    await expectInvalid(Note.create({ bookId, content, timestamp: 0 }), 'content');
  });

  it('accepts 2000 characters and rejects 2001', async () => {
    await Note.create({ bookId, content: 'a'.repeat(2000), timestamp: 0 });

    const tooLong = Note.create({ bookId, content: 'a'.repeat(2001), timestamp: 0 });
    await expectInvalid(tooLong, 'content');
  });

  it.each([undefined, null])(
    'stores a note without a time when the timestamp is %s',
    async (timestamp) => {
      const note = await Note.create({ bookId, content: 'About the whole book', timestamp });

      expect(note.timestamp).toBeNull();
      expect((await Note.collection.findOne({ _id: note._id })).timestamp).toBeNull();
    },
  );

  it.each([-1, NaN, Infinity, 'soon'])('rejects timestamp %s', async (timestamp) => {
    await expectInvalid(Note.create({ bookId, content: 'Text', timestamp }), 'timestamp');
  });

  it.each([undefined, 'not-an-id', new mongoose.Types.ObjectId()])(
    'rejects missing, malformed and unknown books (%s)',
    async (id) => {
      await expectInvalid(Note.create({ bookId: id, content: 'Text', timestamp: 0 }), 'bookId');
    },
  );
});

describe('PlaybackProgress', () => {
  let bookId;

  beforeEach(async () => {
    bookId = (await Book.create(bookData))._id;
  });

  it('starts at position 0 and tracks only updatedAt', async () => {
    const progress = await PlaybackProgress.create({ bookId });

    expect(progress.position).toBe(0);
    expect(progress.updatedAt).toBeInstanceOf(Date);
    expect(progress.toObject()).not.toHaveProperty('createdAt');
  });

  it.each([-1, Infinity, 'start'])('rejects position %s', async (position) => {
    await expectInvalid(PlaybackProgress.create({ bookId, position }), 'position');
  });

  it('rejects an unknown book', async () => {
    const unknown = PlaybackProgress.create({ bookId: new mongoose.Types.ObjectId() });

    await expectInvalid(unknown, 'bookId');
  });

  it('allows one record per book', async () => {
    await PlaybackProgress.create({ bookId, position: 10 });

    await expect(PlaybackProgress.create({ bookId, position: 20 })).rejects.toEqual(duplicateKey);
  });
});

describe('AiUsage', () => {
  it('starts at a count of 0', async () => {
    expect((await AiUsage.create({ date: '2026-12-17' })).count).toBe(0);
  });

  it.each([undefined, '17-12-2026', '2026-13-01', '2026-02-30', '2026-12-17T00:00:00Z'])(
    'rejects date %s',
    async (date) => {
      await expectInvalid(AiUsage.create({ date }), 'date');
    },
  );

  it.each([-1, 1.5])('rejects count %s', async (count) => {
    await expectInvalid(AiUsage.create({ date: '2026-12-17', count }), 'count');
  });

  it('allows one record per date', async () => {
    await AiUsage.create({ date: '2026-12-17' });

    await expect(AiUsage.create({ date: '2026-12-17' })).rejects.toEqual(duplicateKey);
  });
});

describe('ensureIndexes', () => {
  it.each([
    [Book, { title: 1, author: 1 }, true],
    [Note, { bookId: 1 }, undefined],
    [PlaybackProgress, { bookId: 1 }, true],
    [AiUsage, { date: 1 }, true],
  ])('creates the %s index', async (model, key, unique) => {
    const indexes = await model.collection.indexes();

    expect(indexes).toHaveLength(2); // The other one is the default _id index.
    expect(indexes[1].key).toEqual(key);
    expect(indexes[1].unique).toBe(unique);
  });

  it('can run again on an existing database', async () => {
    await expect(ensureIndexes()).resolves.toBeUndefined();
  });
});
