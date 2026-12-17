export const DUPLICATE_KEY = 11000;

/**
 * Inserts a document unless one with the same ID, or the same unique values, is
 * already stored. Existing documents are never modified. Returns whether it inserted.
 */
export async function insertIfMissing(Model, data) {
  const document = new Model(data);
  // Update validators do not cover $setOnInsert, so validate the document first.
  await document.validate();
  const { _id, ...fields } = document.toObject();

  try {
    const result = await Model.updateOne(
      { _id },
      { $setOnInsert: fields },
      // Mongoose would otherwise refresh `updatedAt` on a document that already exists.
      { upsert: true, timestamps: false },
    );
    return result.upsertedCount === 1;
  } catch (error) {
    // Unique values are taken, or a concurrent run inserted the document first.
    if (error.code === DUPLICATE_KEY) return false;
    throw error;
  }
}
