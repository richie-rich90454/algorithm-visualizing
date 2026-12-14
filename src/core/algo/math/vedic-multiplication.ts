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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; b?: number } | null) ?? {};
    const rawA = typeof task.a === "number" ? Math.trunc(task.a) : 123;
    const rawB = typeof task.b === "number" ? Math.trunc(task.b) : 45;
    const valid = rawA >= 0 && rawA <= 9999 && rawB >= 0 && rawB <= 9999;
    const a = valid ? rawA : 123;
    const b = valid ? rawB : 45;

    const aDigits = String(a).split("").reverse().map(Number);
    const bDigits = String(b).split("").reverse().map(Number);
    const m = aDigits.length;
    const n = bDigits.length;

    let step = 0;
    const result: number[] = [];
    const frame = (
        description: string,
        codeLineNumber: number,
        activePairs: Array<[number, number]> = [],
        carry = 0,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i < m; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const active = activePairs.some(([row, col]) => row === i && col === j);
                entities.push(
                    cell(
                        i,
                        j,
                        `${aDigits[i]}×${bDigits[j]}`,
                        (aDigits[i] as number) * (bDigits[j] as number),
                        active ? "comparing" : "idle",
                    ),
                );
            }
        }
        result.forEach((digit, index) => {
            entities.push(
                cell(
                    m,
                    index,
                    String(digit),
                    digit,
                    index === result.length - 1 ? "highlight" : "sorted",
                ),
            );
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { a, b, carry, result: [...result].reverse().join("") },
        };
    };

    yield frame(`Write ${a} and ${b} as digit arrays, least significant digit first.`, 0);

    let carry = 0;
    for (let k = 0; k < m + n - 1; k += 1) {
        const pairs: Array<[number, number]> = [];
        let sum = carry;
        for (let i = 0; i < m; i += 1) {
            const j = k - i;
            if (j >= 0 && j < n) {
                pairs.push([i, j]);
                sum += (aDigits[i] as number) * (bDigits[j] as number);
            }
        }
        const pairText = pairs.map(([i, j]) => `${aDigits[i]}×${bDigits[j]}`).join(" + ");
        yield frame(`Position ${k}: pair digits with i + j = ${k} (${pairText || "no pairs"}).`, 1, pairs);
        yield frame(`Add the products and carry ${carry}: partial sum ${sum}.`, 2, pairs);

        const digit = sum % 10;
        carry = Math.floor(sum / 10);
        result.push(digit);
        yield frame(`Write ${digit} and keep ${carry} as the carry.`, 3, pairs, carry);
    }

    yield frame(`After the last position the carry is ${carry}.`, 4, [], carry);
    while (carry > 0) {
        result.push(carry % 10);
        carry = Math.floor(carry / 10);
    }
    yield frame(`Done: ${a} × ${b} = ${[...result].reverse().join("")}.`, 5, []);
}

const module: AlgorithmModule = {
    id: "vedic-multiplication",
    name: "Vedic Multiplication",
    category: "math",
    complexity: { time: "O(m * n)", space: "O(m + n)" },
    defaultInput: { a: 123, b: 45 },
    visualType: "grid",
    run,
    pseudocode: [
        "write both numbers as digit arrays, least significant digit first",
        "for each output position k, pair digits whose indices sum to k",
        "multiply each pair and add the products together with the carry",
        "write the units digit of the sum and keep the tens as the carry",
        "after the last position, write any remaining carry",
        "done: the result digits read back as the product",
    ],
    education: {
        intuition:
            "The Vedic method known as Urdhva Tiryagbhyam multiplies digit by digit along diagonals. Every pair of digits whose positions add up to k contributes to output position k, so one pass over the diagonals produces the whole product with a single running carry.",
        invariants: [
            "Before position k is processed, the carry holds floor(partial sum through k−1 / 10).",
            "The digit written at position k is the partial sum at k modulo 10.",
            "i + j = k selects exactly the digit pairs that contribute to position k.",
        ],
        correctness:
            "Expanding both numbers as sums of digit times powers of ten, the product is the sum over all pairs of a_i b_j 10^(i+j). Grouping by k = i + j collects exactly the pairs handled at position k, and carrying the tens into the next position preserves the total value. After the last group the remaining carry is written, so the digit string equals the exact product.",
        complexityRationale:
            "There are m times n digit pairs in total and each pair is visited once across all diagonals, so time is O(m n). The output needs m + n digits and the frames store one carry, so extra space is O(m + n).",
        uses: [
            "Fast mental and classroom multiplication",
            "Hardware multipliers that exploit crosswise partial products",
            "Teaching place value and the distributive law",
        ],
        references: [
            "Tirthaji, Vedic Mathematics, 1965",
            "Knuth, The Art of Computer Programming, Vol. 2, Section 4.3 (multiplication)",
        ],
        workedExample:
            "For 123 × 45 the diagonals give 15, then 10 + 12 + 1 = 23, then 5 + 8 + 2 = 15, then 4 + 1 = 5. Writing units and carrying gives 5535, which matches 123 × 45.",
    },
};

export default module;
