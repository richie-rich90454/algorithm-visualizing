import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

/**
 * quater-imaginary-conversion – Write an integer in base 2i.
 *
 * Digits are 0..3 and the place values are 1, 2i, -4, -8i, 16, ... . For a
 * Gaussian integer z = re + im*i the next digit is d = (re + 2 im) mod 4, and
 * the remaining value is (z - d) / (2i) = (im/2) - ((re - d)/2) i. The real
 * integer n starts as n + 0i and the digits are produced least significant
 * first.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const raw = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 42;
    const n = Math.max(-(2 ** 40), Math.min(2 ** 40, raw));

    let re = n;
    let im = 0;
    const digits: number[] = [];
    let step = 0;

    const representation = (): string => (digits.length === 0 ? "0" : [...digits].reverse().join(""));

    const frame = (line: number, description: string, activeDigit: number, meta: Record<string, number | string> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        digits.forEach((digit, index) => {
            entities.push(cell(0, index, `${index}:${digit}`, digit, "sorted"));
        });
        entities.push(cell(1, 0, `re=${re}`, re, line === 1 ? "active" : "idle"));
        entities.push(cell(1, 1, `im=${im}`, im, line === 2 ? "active" : "idle"));
        if (activeDigit >= 0) entities.push(cell(1, 2, `d=${activeDigit}`, activeDigit, "comparing"));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { n, re, im, digits: [...digits], representation: representation(), ...meta },
        };
    };

    yield frame(0, `Write ${n} as the Gaussian integer ${n} + 0i in base 2i.`, -1);
    step += 1;

    while (re !== 0 || im !== 0) {
        const digit = ((re + 2 * im) % 4 + 4) % 4;
        yield frame(1, `Next digit d = (re + 2 im) mod 4 = (${re} + 2*${im}) mod 4 = ${digit}.`, digit, { digit });
        step += 1;

        const nextRe = im / 2;
        const nextIm = -(re - digit) / 2;
        yield frame(2, `Divide (z - d) by 2i: (${re} + ${im}i - ${digit}) / 2i = ${nextRe} + ${nextIm}i.`, digit);
        step += 1;

        re = nextRe;
        im = nextIm;
        digits.push(digit);
        yield frame(3, `Record digit ${digit} at position ${digits.length - 1}.`, -1, { position: digits.length - 1 });
        step += 1;
    }

    yield frame(4, "Both parts are zero, so the digit extraction stops.", -1);
    step += 1;

    yield frame(5, `Read most significant first: ${n} = (${representation()}) in base 2i.`, -1, { final: representation() });
}

const module: AlgorithmModule = {
    education: {
        intuition: "Quater-imaginary is positional notation with base 2i and digits 0 through 3. Because (2i)^2 = -4, even positions contribute real values and odd positions contribute imaginary values, so a single digit string can encode a complex number. The conversion is repeated division: pick the digit that makes the value divisible by 2i, then divide.",
        invariants: [
            "At every step the current value equals the original number minus the digits already produced, divided by (2i)^k.",
            "The chosen digit (re + 2 im) mod 4 is the unique digit in 0..3 for which (z - d) is divisible by 2i.",
            "The imaginary part stays even, so the division by 2i keeps both parts integral."
        ],
        correctness: "Write z for the current value. Choosing d = (re + 2 im) mod 4 makes z - d a multiple of 2i, and the next value is exactly (z - d) / (2i). By induction, after k digits the original number equals d_0 + 2i d_1 + ... + (2i)^(k-1) d_(k-1) + (2i)^k z_k. When z_k reaches zero the digit string evaluates exactly to the original number, and it is the unique standard representation because each step removes the lowest place value.",
        complexityRationale: "Every division by 2i roughly halves the magnitude, so the number of digits is O(log |n|) and each iteration does constant arithmetic. Storing the digits costs O(log |n|) space.",
        uses: [
            "Teaching negative and complex radix representations",
            "Encoding Gaussian integers in a single digit string",
            "Fractal and number-system constructions in recreational mathematics"
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 2, exercise on quater-imaginary notation, Addison-Wesley",
            "Gilbert, 'Arithmetic in Complex Bases', Mathematics Magazine, 1984",
            "Sloane, OEIS, quater-imaginary expansions of integers"
        ],
        workedExample: "For 4: d0 = 4 mod 4 = 0, and 4 / 2i = -2i. Then d1 = (-4) mod 4 = 0, and -2i / 2i = -1. Then d2 = (-1) mod 4 = 3, and (-1 - 3) / 2i = 2i. Then d3 = 4 mod 4 = 0, and 2i / 2i = 1. Then d4 = 1. The digits, most significant first, are 10300: 4 = (10300) base 2i means 1*(2i)^4 + 3*(2i)^2 = 16 - 12 = 4."
    },
    id: "quater-imaginary-conversion",
    name: "Quater-Imaginary Base Conversion",
    category: "math",
    complexity: { time: "O(log n)", space: "O(log n)" },
    defaultInput: { n: 42 },
    visualType: "grid",
    run,
    pseudocode: [
        "write n as the Gaussian integer n + 0i",
        "choose the next digit d = (re + 2 * im) mod 4",
        "set (re, im) = ((re - d) / (2i)), which is (im / 2, -(re - d) / 2)",
        "record d as the next base-2i digit",
        "repeat until both parts are zero",
        "read the recorded digits from most to least significant",
    ],
};

export default module;
