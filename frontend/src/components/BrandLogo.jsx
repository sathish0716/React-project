export default function BrandLogo({ size = 34, showText = true }) {
  return (
    <span className="d-inline-flex align-items-center gap-2 text-decoration-none">
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="cxBrandGrad" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6366F1" />
            <stop offset="50%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#cxBrandGrad)" />
        <path
          d="M21 22L32 33L43 22"
          stroke="#FFFFFF"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M21 42L32 31L43 42"
          stroke="#E0F2FE"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="19" cy="32" r="3" fill="#FFFFFF" />
        <circle cx="45" cy="32" r="3" fill="#FFFFFF" />
      </svg>
      {showText && (
        <span className="fw-bold fs-5 cx-heading" style={{ color: 'var(--cx-text)' }}>
          Connect<span style={{ color: '#06B6D4' }}>X</span>
        </span>
      )}
    </span>
  );
}
