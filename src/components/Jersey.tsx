// Koszulka z numerem na karcie zawodnika.
function Jersey({ number }: { number: number }) {
  return (
    <svg
      className="jersey-icon"
      viewBox="0 0 64 58"
      aria-hidden="true"
    >
      <path
        d="M20 5 L8 11 L2 27 L14 32 L19 24 L19 54 L45 54 L45 24 L50 32 L62 27 L56 11 L44 5 C41 10 37 13 32 13 C27 13 23 10 20 5 Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M24 7 C26 12 38 12 40 7"
        fill="none"
        stroke="#17202d"
        strokeWidth="2"
      />
      <text
        x="32"
        y="37"
        textAnchor="middle"
        fontSize="19"
        fontWeight="bold"
        fill="#17202d"
      >
        {number}
      </text>
    </svg>
  );
}

export default Jersey;
