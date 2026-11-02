/** Đèn lồng vẽ tay: biểu tượng của Nexus, bên trong là chiếc búa đấu giá. */
export function Lantern({ className = '', lit = false }: { className?: string; lit?: boolean }) {
  return (
    <svg viewBox="0 0 48 72" className={className} fill="none" aria-hidden="true">
      <path d="M24 1v8M17 9h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16 13c-7 3-11 10-11 18s4 15 11 18h16c7-3 11-10 11-18s-4-15-11-18H16Z"
        fill={lit ? '#e8a92e' : 'none'} stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M14 9.5h20M14 52h20" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M17 14c-3 5-4 11-4 17s1 12 4 17M31 14c3 5 4 11 4 17s-1 12-4 17" stroke={lit ? '#845814' : 'currentColor'} strokeWidth="1.5" opacity=".75" />
      <path d="m19 25 8 8m-5-11 8 8m-6.500 1.500-5.500 7M16 41h11" stroke={lit ? '#1c1204' : 'currentColor'} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M24 53v9m-3.500 0v8m3.500-8v9m3.500-9v8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}
