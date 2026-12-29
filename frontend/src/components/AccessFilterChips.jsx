const FILTER_OPTIONS = [
  { label: 'All', value: '' },
  { label: 'Public', value: 'public' },
  { label: 'College', value: 'college' },
  { label: 'Permission needed', value: 'permission-needed' },
  { label: 'Restricted', value: 'restricted' },
];

export default function AccessFilterChips({ value, onChange }) {
  return (
    <div
      role="group"
      aria-label="Filter grounds by access type"
      className="flex flex-wrap gap-2"
    >
      {FILTER_OPTIONS.map((option) => {
        const isActive = value === option.value;
        return (
          <button
            key={option.label}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(option.value)}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
              isActive
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'border border-slate-300 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
