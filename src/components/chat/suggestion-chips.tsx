export function SuggestionChips({ items, onPick }: { items: string[]; onPick: (text: string) => void }) {
  return (
    <ul aria-label="پیشنهادهای مرتبط" className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item}>
          <button type="button" onClick={() => onPick(item)} className="min-h-11 rounded-full border border-line bg-surface px-4 text-[13px] font-bold text-primary-text hover:border-primary">
            {item}
          </button>
        </li>
      ))}
    </ul>
  );
}
