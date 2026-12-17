const OPTIONS = [
  { label: 'All', value: undefined },
  { label: 'Fiction', value: 'Fiction' },
  { label: 'Nonfiction', value: 'Nonfiction' },
];

export default function CategoryFilter({ selected, onSelect }) {
  return (
    <div role="group" aria-label="Filter by category" className="flex gap-1">
      {OPTIONS.map(({ label, value }) => (
        <button
          key={label}
          type="button"
          aria-pressed={selected === value}
          onClick={() => onSelect(value)}
          className="min-h-11 rounded-lg px-4 text-sm font-semibold text-faded not-aria-pressed:hover:bg-cobalt/10 aria-pressed:bg-ink aria-pressed:text-white"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
