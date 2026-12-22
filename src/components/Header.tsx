import { Upload } from 'lucide-react';

export interface HeaderProps {
  activeSection: 'studio' | 'examples' | 'commands' | 'export';
  onNavigate: (section: 'studio' | 'examples' | 'commands' | 'export') => void;
  onUploadClick: () => void;
}

const NAV_ITEMS: Array<{ id: HeaderProps['activeSection']; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'examples', label: 'Examples' },
  { id: 'commands', label: 'Commands' },
  { id: 'export', label: 'Export' },
];

export function Header({ activeSection, onNavigate, onUploadClick }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#232832] bg-[#0D0F12]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#studio"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('studio');
          }}
          className="font-display text-xl font-bold tracking-tight text-[#E8EAEE] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] rounded-sm"
        >
          GlyphCast
        </a>

        {/* Zone 2: 4 concise single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#949EAD]"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.id);
                }}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 hover:text-[#E8EAEE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] rounded-sm ${
                  isActive ? 'text-[#E8EAEE]' : ''
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#22C55E]"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex items-center gap-2 rounded-lg bg-[#22C55E] px-4 py-2 text-sm font-semibold text-[#062010] transition-colors hover:bg-[#16A34A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D0F12]"
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Upload Video</span>
          </button>
        </div>
      </div>
    </header>
  );
}
