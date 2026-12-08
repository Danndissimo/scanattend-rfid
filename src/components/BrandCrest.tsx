export function BrandCrest({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dim = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-12 w-12' : 'h-9 w-9';
  return (
    <div
      className={`${dim} relative flex shrink-0 items-center justify-center rounded-[4px] bg-[#6E0D25] shadow-xs ring-1 ring-[#F2D06B]/60`}
    >
      <svg
        viewBox="0 0 36 36"
        className="h-[72%] w-[72%]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Outlook-inspired envelope / RFID card badge in Maroon, Cream & Light Yellow */}
        <rect x="4" y="8" width="28" height="20" rx="2.5" fill="#FBF7EE" fillOpacity="0.16" stroke="#FBF7EE" strokeWidth="2" />
        <path d="M5 10.5L18 19.5L31 10.5" stroke="#FBF7EE" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="26.5" cy="23.5" r="4.5" fill="#FEF08A" />
        <path d="M24.8 23.5C24.8 22.5 25.5 21.8 26.5 21.8" stroke="#6E0D25" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </div>
  );
}
