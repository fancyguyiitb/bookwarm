/**
 * Writes assets/sample-book.pdf, the sample text every book in the library opens.
 * Run with `npm run generate:book` after changing the text or the layout, and commit
 * the result: the API only serves the file, so pdfkit is a development tool and never
 * part of the image.
 *
 * Laid out like a trade paperback: half-title, title page, copyright page, contents,
 * chapters that open on a right-hand page, running heads and page numbers. It uses the
 * PDF standard Times fonts, which every reader has, so no font is embedded and the file
 * stays small.
 */
import { createWriteStream, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';

const OUTPUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sample-book.pdf');

const TITLE = 'The Lamplighter of Wexmoor';
const AUTHOR = 'Ada Penhallow';

// 5.5 × 8.5 inches, with a wider outer margin so the text block sits towards the spine.
const PAGE = { width: 396, height: 612 };
const MARGIN = { top: 66, bottom: 72, inner: 50, outer: 58 };
const PAPER = '#fbf9f4';
const INK = '#23201b';
const FADED = '#7a7366';
const BODY = { font: 'Times-Roman', size: 11.5, lineGap: 3.8, indent: 16 };

const CHAPTERS = [
  {
    title: 'The Last Lamp on Ferry Street',
    sections: [
      [
        'Every evening at a quarter to six, Orla Venn climbed the hill above Wexmoor with a ladder on her shoulder and a box of wicks under her arm. There were forty-one lamps on her round, and she had lit every one of them for eleven years, through fog and sleet and the long blue evenings of June when nobody needed them at all.',
        'The town had stopped noticing her long ago. That suited her. A lamplighter is meant to be seen only by the light she leaves behind, her father used to say, and he had said it so often that she could no longer tell whether she believed it or had simply worn it smooth, like the brass rungs of the ladder.',
        'The last lamp on her round stood at the bottom of Ferry Street, where the cobbles gave way to mud and the river smelled of tar and rope. It was older than the others, with a cracked green shade and a bracket shaped like a heron. It had never once gone out before morning.',
        'On the first night of November, it did.',
      ],
      [
        'She noticed it from the top of the hill on her way home, a gap in the string of lights along the water like a missing tooth. She stood for a long while with the ladder digging into her shoulder, telling herself it was the wind, or a careless boy with a stone, or the oil running low in the cold.',
        'None of those things had ever happened to the heron lamp. Orla went back down.',
        'The glass was whole. The reservoir was full. The wick, when she trimmed it and struck a match, caught at once and burned with a clean, steady flame, the way it always had. She waited until her fingers ached with cold, and it went on burning. Then, as she turned to leave, it went out again, quite gently, as though someone had leaned close and breathed on it.',
        'There was nobody on Ferry Street. There was only the river, moving in the dark, and a single set of wet footprints on the steps of the old customs house, leading in.',
      ],
    ],
  },
  {
    title: 'A Ledger of Small Lights',
    sections: [
      [
        'The customs house had been empty since the harbour silted up, before Orla was born. Its windows were boarded and its door was chained, and yet the chain hung loose when she touched it, as if it had only been draped there for appearances.',
        'Inside, the air was dry and smelled of paper. A long counter ran the length of the hall, and behind it stood shelves that reached the ceiling, crowded with ledgers bound in faded cloth. On the counter lay one ledger open, a pen beside it, the ink still wet.',
        'She read the last line before she could stop herself. "Ferry Street, the heron lamp. Extinguished, first of November. To be accounted for."',
        'Above it, in the same patient hand, were other entries going back for pages. A candle in a window on Mill Lane, put out in 1871. A ship\u2019s lantern, lost with the Corrie Bell. The lamp in the schoolroom the night the schoolmaster left and never came back. Every light the town had lost, it seemed, someone had written down.',
      ],
      [
        'Orla was not a fanciful woman. She had a lamplighter\u2019s mind, which is to say a practical one, concerned with oil and weather and the price of wicks. But she found that she had sat down on the clerk\u2019s stool without deciding to, and that she was turning the pages backwards, looking for a name.',
        'She found it near the beginning of the second ledger. "Wexmoor Hill, the Venn lamp. Extinguished, the winter of the great fog. Carried home, and not relit."',
        'Her father had died in the winter of the great fog. She had been nine. She remembered the lamp he carried, a little tin lantern with a star punched in its door, and she remembered that after the funeral nobody could find it.',
        'Behind her, very softly, someone closed a door.',
      ],
    ],
  },
  {
    title: 'What the River Keeps',
    sections: [
      [
        'The clerk was a small, tidy man in a coat too thin for the season, and he did not seem surprised to see her. He set a kettle on a stove she had not noticed and asked whether she took sugar, in the tone of someone who already knew.',
        '"Somebody has to keep count," he said, when she asked him what the ledgers were for. "A town forgets the lights it has lost. It has to, or it would never sleep. But the dark remembers, and it is only fair that someone writes down the other side."',
        'He told her that the heron lamp had not failed at all. It had been called in, the way a library calls in a book that is long overdue. Somewhere in Wexmoor, he said, there was a light that had gone out and never been accounted for, and until it was, the river would go on borrowing lamps to make up the difference.',
        'Orla looked at the ledger, at her father\u2019s entry. Carried home, and not relit.',
      ],
      [
        'She found the tin lantern the next morning, wrapped in sacking at the bottom of her mother\u2019s linen chest, where it had waited for twenty-two years. The star in its door was rusted at the points. There was still a stub of wick inside.',
        'That evening she did her round as always, all forty-one lamps, and when she reached the bottom of Ferry Street she set her father\u2019s lantern on the steps of the customs house and lit it. The flame was small and crooked and smelled of old oil. Behind her, with a sound like someone letting out a breath they had held for a very long time, the heron lamp came on.',
        'She walked home up the hill with the ladder on her shoulder, and for the first time in eleven years she turned around at the top to look at what she had done. The whole town lay below her, strung with lights, and every one of them was burning.',
        'The river, she thought, could keep its count. She would keep hers.',
      ],
    ],
  },
];

const doc = new PDFDocument({
  size: [PAGE.width, PAGE.height],
  autoFirstPage: false,
  bufferPages: true,
  info: { Title: TITLE, Author: AUTHOR, Subject: 'Sample text for the Bookwarm reader' },
});

// What each page is, for the running heads and page numbers added at the end.
const pages = [];
let currentChapter = null;
let opener = false;
let blank = false;

// Paints the paper and sets the margins: the inner margin is on the left of a right-hand
// (odd) page and on the right of a left-hand (even) page.
doc.on('pageAdded', () => {
  const number = pages.length + 1;
  const recto = number % 2 === 1;
  doc.page.margins = {
    top: MARGIN.top,
    bottom: MARGIN.bottom,
    left: recto ? MARGIN.inner : MARGIN.outer,
    right: recto ? MARGIN.outer : MARGIN.inner,
  };
  doc.save().rect(0, 0, PAGE.width, PAGE.height).fill(PAPER).restore();
  doc.fillColor(INK);
  doc.x = doc.page.margins.left;
  doc.y = doc.page.margins.top;
  pages.push({ chapter: currentChapter, opener, blank, matter: currentChapter === null });
  opener = false;
  blank = false;
});

const textWidth = () => PAGE.width - doc.page.margins.left - doc.page.margins.right;

/** Straight double quotes become curly ones, as a typesetter would set them. */
const typeset = (text) => text.replace(/(^|[\s(])"/g, '$1\u201c').replace(/"/g, '\u201d');

function centred(text, { font, size, y, color = INK, characterSpacing = 0 }) {
  doc.font(font).fontSize(size).fillColor(color);
  doc.text(text, doc.page.margins.left, y, {
    width: textWidth(),
    align: 'center',
    characterSpacing,
  });
}

/** A small lozenge between rules, the book's one ornament. */
function ornament(y, width = 60) {
  const cx = PAGE.width / 2 + (doc.page.margins.left - doc.page.margins.right) / 2;
  doc.save().fillColor(FADED).strokeColor(FADED).lineWidth(0.5);
  doc
    .moveTo(cx - width / 2, y)
    .lineTo(cx - 7, y)
    .stroke();
  doc
    .moveTo(cx + 7, y)
    .lineTo(cx + width / 2, y)
    .stroke();
  doc
    .moveTo(cx, y - 3.2)
    .lineTo(cx + 3.2, y)
    .lineTo(cx, y + 3.2)
    .lineTo(cx - 3.2, y)
    .closePath()
    .fill();
  doc.restore();
}

function addPage() {
  doc.addPage();
}

/** Chapters open on a right-hand page, as in a printed book. */
function startOnRecto() {
  if (pages.length % 2 === 1) {
    blank = true;
    addPage();
  }
}

// ---- Front matter ----
addPage(); // 1: half-title
centred(TITLE, { font: 'Times-Italic', size: 15, y: 210 });

addPage(); // 2: blank

addPage(); // 3: title page
centred(TITLE, { font: 'Times-Roman', size: 26, y: 150 });
ornament(doc.y + 24, 80);
centred(AUTHOR, { font: 'Times-Roman', size: 13, y: doc.y + 48, characterSpacing: 0.6 });
centred('Bookwarm Editions', { font: 'Times-Italic', size: 10, y: 500, color: FADED });

addPage(); // 4: copyright
doc.font('Times-Roman').fontSize(8.5).fillColor(FADED);
doc.text(
  [
    `${TITLE} is sample text, written for the Bookwarm reader. Every book in the library opens this same sample, so that reading can be tried before real books are added.`,
    'The story, its places and its people are invented.',
    'Set in Times. Laid out for a page of five and a half by eight and a half inches.',
  ].join('\n\n'),
  doc.page.margins.left,
  420,
  { width: textWidth(), lineGap: 2 },
);

addPage(); // 5: contents, filled in once the chapters have page numbers
const CONTENTS_PAGE = 4;

// ---- Chapters ----
const chapterStarts = [];
const NUMBER_WORDS = ['One', 'Two', 'Three', 'Four', 'Five'];

CHAPTERS.forEach((chapter, index) => {
  currentChapter = chapter.title;
  startOnRecto();
  opener = true;
  addPage();
  chapterStarts.push(pages.length);

  centred(`Chapter ${NUMBER_WORDS[index]}`, {
    font: 'Times-Italic',
    size: 11,
    y: 128,
    color: FADED,
  });
  centred(chapter.title, { font: 'Times-Roman', size: 20, y: 150 });
  ornament(doc.y + 18);
  doc.y += 44;

  chapter.sections.forEach((paragraphs, sectionIndex) => {
    if (sectionIndex > 0) {
      // A section break needs room for the ornament and a few lines after it.
      if (doc.y > PAGE.height - MARGIN.bottom - 70) addPage();
      else {
        ornament(doc.y + 14, 36);
        doc.y += 30;
      }
    }
    paragraphs.forEach((paragraph, paragraphIndex) => {
      doc.font(BODY.font).fontSize(BODY.size).fillColor(INK);
      doc.text(typeset(paragraph), doc.page.margins.left, doc.y, {
        width: textWidth(),
        align: 'justify',
        lineGap: BODY.lineGap,
        // The first paragraph of a chapter or section starts flush, as books do.
        indent: paragraphIndex === 0 ? 0 : BODY.indent,
      });
    });
  });
});

// ---- Contents ----
doc.switchToPage(CONTENTS_PAGE);
centred('Contents', { font: 'Times-Italic', size: 14, y: 130 });
let rowY = 190;
CHAPTERS.forEach((chapter, index) => {
  const left = doc.page.margins.left;
  doc.font('Times-Roman').fontSize(10.5).fillColor(INK);
  doc.text(`${index + 1}.  ${chapter.title}`, left, rowY, { width: textWidth() - 30 });
  doc.text(String(chapterStarts[index]), left, rowY, { width: textWidth(), align: 'right' });
  rowY += 26;
});

// ---- Running heads and page numbers ----
pages.forEach((page, index) => {
  if (page.matter || page.blank) return;
  doc.switchToPage(index);
  const number = index + 1;
  // Writing in the margins would otherwise make pdfkit start a new page.
  const { margins } = doc.page;
  const saved = margins.bottom;
  margins.bottom = 0;
  if (!page.opener) {
    const head = number % 2 === 0 ? TITLE : page.chapter;
    centred(head, { font: 'Times-Italic', size: 8.5, y: 36, color: FADED });
  }
  centred(String(number), { font: 'Times-Roman', size: 9, y: PAGE.height - 46, color: FADED });
  margins.bottom = saved;
});

mkdirSync(dirname(OUTPUT), { recursive: true });
doc.pipe(createWriteStream(OUTPUT));
doc.end();
doc.on('end', () => {
  console.log(`Wrote ${OUTPUT}: ${pages.length} pages`);
});
