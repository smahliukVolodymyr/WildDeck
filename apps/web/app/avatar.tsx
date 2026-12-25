export const avatars = [
  "Вогник",
  "Хмарка",
  "Паросток",
  "Крапля",
  "Сонце",
  "Місяць",
  "Восьминіг",
  "Робот",
];
const colors = [
  "var(--color-avatar-0)",
  "var(--color-avatar-1)",
  "var(--color-avatar-2)",
  "var(--color-avatar-3)",
  "var(--color-avatar-4)",
  "var(--color-avatar-5)",
  "var(--color-avatar-6)",
  "var(--color-avatar-7)",
];
const shapes = [
  "M5 21Q4 16 11 8L12 14Q18 10 17 2Q31 13 27 22Q24 31 15 30Q6 30 5 21",
  "M8 28C0 27 0 16 6 14C3 5 14 3 17 9C21 2 31 9 27 15C34 20 29 29 23 28Z",
  "M15 11Q5 11 5 3Q15 2 16 10Q17 2 28 3Q26 11 18 11C35 11 32 30 16 30C0 30 -1 11 15 11",
  "M16 2Q29 14 28 21C27 33 5 33 4 21Q3 14 16 2",
  "M16 1L20 8L28 5L26 13L32 17L26 21L27 29L19 27L16 32L11 27L4 29L6 21L0 17L6 13L4 5L12 8Z",
  "M26 5C1 0 -4 30 17 30Q27 30 31 21Q13 23 26 5",
  "M4 19C3 1 29 1 28 19L31 26Q29 32 24 26Q20 33 16 26Q11 33 8 26Q2 32 1 26Z",
  "M5 9H15V5H13V1H19V5H17V9H27V13H31V23H27V29H5V23H1V13H5Z",
];
export function Avatar({ i }: { i: number }) {
  return (
    <svg
      role="img"
      aria-label={avatars[i]}
      width="30"
      height="30"
      viewBox="0 0 32 32"
    >
      <path d={shapes[i]} fill={colors[i]} />
      <g fill="var(--color-face-ink)">
        {[11, 21].map((x) => (
          <ellipse key={x} cx={x} cy="18" rx="1.65" ry="2.5" />
        ))}
      </g>
      <path
        d={i % 2 ? "M14 22Q16 25 18 22" : "M14 22H18"}
        stroke="var(--color-face-ink)"
        strokeWidth="1.6"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
