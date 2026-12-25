export function Logo() {
  return (
    <a href="/" aria-label="UNO Friends" className="brand">
      <svg viewBox="0 0 52 48" width="46" height="44" aria-hidden="true">
        <rect
          x="6"
          y="7"
          width="27"
          height="36"
          rx="6"
          transform="rotate(-16 19 25)"
          fill="var(--color-coral)"
        />
        <rect
          x="18"
          y="4"
          width="28"
          height="38"
          rx="6"
          transform="rotate(12 32 23)"
          fill="var(--color-action)"
          stroke="var(--color-canvas)"
          strokeWidth="2.5"
        />
        <path
          d="M32 10Q33 21 43 23Q33 24 32 36Q30 25 20 23Q30 21 32 10Z"
          fill="var(--color-print)"
        />
      </svg>
      <span>
        UNO<small>Friends</small>
      </span>
    </a>
  );
}
