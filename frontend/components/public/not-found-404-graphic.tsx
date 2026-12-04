const DIGIT_4 = [
  "0001100",
  "0011100",
  "0111100",
  "1101100",
  "1101100",
  "1111111",
  "0001100",
  "0001100",
  "0001100",
];

const DIGIT_0 = [
  "0111110",
  "1111111",
  "1100011",
  "1100011",
  "1100011",
  "1100011",
  "1100011",
  "1111111",
  "0111110",
];

type Dot = {
  cx: number;
  cy: number;
  r: number;
  fill: string;
  opacity: number;
};

function build404Dots(): Dot[] {
  const digits = [DIGIT_4, DIGIT_0, DIGIT_4];
  const dots: Dot[] = [];
  const step = 16;
  const digitWidth = 7 * step;
  const digitGap = 36;
  const totalWidth = digits.length * digitWidth + (digits.length - 1) * digitGap;
  const startX = (560 - totalWidth) / 2 + step / 2;
  const startY = 48;

  digits.forEach((grid, digitIndex) => {
    const offsetX = startX + digitIndex * (digitWidth + digitGap);
    grid.forEach((row, rowIndex) => {
      for (let colIndex = 0; colIndex < row.length; colIndex += 1) {
        if (row[colIndex] !== "1") continue;
        const hash = (digitIndex * 31 + rowIndex * 17 + colIndex * 13) % 10;
        const isEdgeScatter = rowIndex <= 2 && hash >= 6;
        const dx = isEdgeScatter ? (hash - 5) * 5 : 0;
        const dy = isEdgeScatter ? -(hash - 4) * 5 : 0;
        const fill =
          hash >= 8
            ? "#38bdf8"
            : hash >= 5
              ? "#2563eb"
              : "#1d4ed8";

        dots.push({
          cx: offsetX + colIndex * step + dx,
          cy: startY + rowIndex * step + dy,
          r: isEdgeScatter ? 3.5 : 4.8,
          fill,
          opacity: isEdgeScatter ? 0.55 : 0.95,
        });
      }
    });
  });

  // Subtle ambient scatter dots around the 404
  const scatterOffsets = [
    [62, 74], [84, 52], [96, 118], [112, 168],
    [252, 34], [278, 26], [308, 38], [326, 22],
    [452, 46], [476, 62], [492, 108], [468, 174],
  ];
  scatterOffsets.forEach(([cx, cy], index) => {
    dots.push({
      cx,
      cy,
      r: index % 2 === 0 ? 2.8 : 2,
      fill: index % 3 === 0 ? "#38bdf8" : "#93c5fd",
      opacity: 0.65,
    });
  });

  return dots;
}

const DOTS = build404Dots();

export function NotFound404Graphic() {
  return (
    <div className="relative flex w-full items-center justify-center px-4 py-4">
      <svg
        aria-label="404"
        className="h-auto w-full max-w-[560px]"
        role="img"
        viewBox="0 0 560 220"
      >
        {DOTS.map((dot, index) => (
          <circle
            cx={dot.cx}
            cy={dot.cy}
            fill={dot.fill}
            key={index}
            opacity={dot.opacity}
            r={dot.r}
          />
        ))}
      </svg>
    </div>
  );
}
