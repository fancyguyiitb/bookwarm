/** `lines` splits the title the way it should break on the cover. */
const cover = ({ lines, background, text }) =>
  `https://placehold.co/400x600/${background}/${text}?font=lora&text=${encodeURIComponent(lines.join('\\n'))}`;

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
    coverImage: cover({
      lines: ['The Salt', 'Cartographer'],
      background: '1F4E5F',
      text: 'F2F7F5',
    }),
  },
  {
    _id: '665000000000000000000002',
    title: 'Nine Winters in Halvorsen',
    author: 'Elias Brandt',
    description:
      'Two estranged sisters reopen the family inn in a remote mountain town and uncover the bargain that kept it standing.',
    category: 'Fiction',
    coverImage: cover({
      lines: ['Nine Winters', 'in Halvorsen'],
      background: '7A2E3A',
      text: 'FBEFEF',
    }),
  },
  {
    _id: '665000000000000000000003',
    title: 'The Clockmaker of Lantern Street',
    author: 'Priya Venkataraman',
    description:
      'An apprentice inherits a workshop where every clock runs to a different hour, each one counting down to a secret.',
    category: 'Fiction',
    coverImage: cover({
      lines: ['The Clockmaker', 'of Lantern', 'Street'],
      background: 'D9982B',
      text: '2B1D05',
    }),
  },
  {
    _id: '665000000000000000000004',
    title: 'The Attention Garden',
    author: 'Dr. Naomi Feldspar',
    description:
      'A practical guide to protecting focus in a distracted age, built around small habits that are easy to keep.',
    category: 'Nonfiction',
    coverImage: cover({ lines: ['The Attention', 'Garden'], background: '3F6B3A', text: 'F3F8EE' }),
  },
  {
    _id: '665000000000000000000005',
    title: 'How Rivers Remember',
    author: 'Tomás Arriaga',
    description:
      'A journey along five great rivers that shows how water shapes cities, borders and the stories people tell.',
    category: 'Nonfiction',
    coverImage: cover({ lines: ['How Rivers', 'Remember'], background: '3A4FA0', text: 'EEF1FC' }),
  },
];

export function getSeedBooks(videoUrl) {
  return BOOKS.map((book) => ({ ...book, videoUrl }));
}
