import { Book } from './book.model.js';

/** Mongoose's `min` accepts Infinity, so finiteness is checked separately. */
export const finiteNumber = {
  validator: Number.isFinite,
  message: '{PATH} must be a finite number',
};

/**
 * Schema plugin: rejects documents whose `bookId` matches no book. It runs on
 * save() and create(). Query updates such as updateOne() skip document hooks, so
 * code that upserts by `bookId` has to check for the book itself.
 */
export function requireExistingBook(schema) {
  schema.pre('validate', async function checkBook() {
    if (!this.bookId || !this.isModified('bookId')) return;
    if (!(await Book.exists({ _id: this.bookId }))) {
      this.invalidate('bookId', 'Book does not exist', this.bookId);
    }
  });
}
