import mongoose from 'mongoose';

export const BOOK_CATEGORIES = ['Fiction', 'Nonfiction'];

const httpUrl = {
  validator: (value) =>
    !value || (URL.canParse(value) && ['http:', 'https:'].includes(new URL(value).protocol)),
  message: '{PATH} must be an http or https URL',
};

const bookSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    author: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 2000 },
    category: { type: String, enum: BOOK_CATEGORIES },
    coverImage: { type: String, trim: true, validate: httpUrl },
    videoUrl: { type: String, trim: true, validate: httpUrl },
  },
  { collection: 'books', versionKey: false },
);

bookSchema.index({ title: 1, author: 1 }, { unique: true });

export const Book = mongoose.model('Book', bookSchema);
