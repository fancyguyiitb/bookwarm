const cover = (title) => `https://placehold.co/400x600?text=${encodeURIComponent(title)}`;

/**
 * Fictional books for the demo. The fixed IDs are what makes seeding repeatable:
 * a book is recognised even after its title or author has been edited.
 */
const BOOKS = [
  {
    _id: '665000000000000000000001',
    title: 'The Salt Cartographer',
    author: 'Maren Okafor',
    description:
      'A mapmaker charts a vanishing coastline and finds that the villages she records are disappearing in the order she draws them.',
    category: 'Fiction',
  },
  {
    _id: '665000000000000000000002',
    title: 'Nine Winters in Halvorsen',
    author: 'Elias Brandt',
    description:
      'Two estranged sisters reopen the family inn in a remote mountain town and uncover the bargain that kept it standing.',
    category: 'Fiction',
  },
  {
    _id: '665000000000000000000003',
    title: 'The Clockmaker of Lantern Street',
    author: 'Priya Venkataraman',
    description:
      'An apprentice inherits a workshop where every clock runs to a different hour, each one counting down to a secret.',
    category: 'Fiction',
  },
  {
    _id: '665000000000000000000004',
    title: 'The Attention Garden',
    author: 'Dr. Naomi Feldspar',
    description:
      'A practical guide to protecting focus in a distracted age, built around small habits that are easy to keep.',
    category: 'Nonfiction',
  },
  {
    _id: '665000000000000000000005',
    title: 'How Rivers Remember',
    author: 'Tomás Arriaga',
    description:
      'A journey along five great rivers that shows how water shapes cities, borders and the stories people tell.',
    category: 'Nonfiction',
  },
];

export function getSeedBooks(videoUrl) {
  return BOOKS.map((book) => ({ ...book, coverImage: cover(book.title), videoUrl }));
}
