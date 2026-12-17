/**
 * Demo notes, with fixed IDs for the same reason as the demo books. The timestamps
 * fit the default sample video, which is 10 seconds long.
 */
const NOTES_BY_BOOK = {
  '665000000000000000000001': [
    [1.2, 'The opening map is dated a year before the story starts. Is she already behind?'],
    [
      4.5,
      'Villages vanish in the order she draws them, so the map may be causing the loss rather than recording it. Worth asking the group which reading they prefer.',
    ],
    [8, 'She leaves her own birthplace off the chart. First time she chooses not to draw.'],
  ],
  '665000000000000000000002': [
    [0.8, 'The inn is introduced by its sounds before we see it. Great way to set a mood.'],
    [3.6, 'Each sister remembers the same winter differently. Keep a list of where they disagree.'],
    [
      7.4,
      'The bargain is finally named here. Looking back, the unpaid ledger in chapter two was the clue.',
    ],
  ],
  '665000000000000000000003': [
    [1.5, 'Every clock shows a different hour, and nobody in the street finds that strange.'],
    [
      5.1,
      'The apprentice stops one clock and a neighbour forgets a name. Time and memory seem to be the same thing in this book.',
    ],
    [8.7, 'Question for the meeting: would you want to know what your clock is counting down to?'],
  ],
  '665000000000000000000004': [
    [
      1,
      'Main idea: attention grows where you tend it. Removing one distraction beats adding one more tool.',
    ],
    [4.2, 'Try this week: leave the phone in another room for the first hour of the day.'],
    [
      6.9,
      'The chapter on rest is the most useful so far. Breaks are treated as part of the work, not a reward for it.',
    ],
  ],
  '665000000000000000000005': [
    [0.6, 'Rivers as archives: the silt keeps a record of every flood the city chose to forget.'],
    [
      3.9,
      'Borders drawn along a river move when the river does. Good example to bring up in the discussion.',
    ],
    [
      9.2,
      'Ends with the people living on the banks, not the engineers. It changes how I read the first chapter.',
    ],
  ],
};

export function getSeedNotes() {
  return Object.entries(NOTES_BY_BOOK).flatMap(([bookId, notes]) =>
    notes.map(([timestamp, content], index) => ({
      // Book ...0001 has notes ...00101, ...00102 and ...00103.
      _id: `66600000000000000000${bookId.slice(-2)}0${index + 1}`,
      bookId,
      content,
      timestamp,
    })),
  );
}
