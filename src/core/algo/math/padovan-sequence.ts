/**
 * padovan-sequence.ts – The Padovan sequence.
 *
 * P(0) = P(1) = P(2) = 1 and P(n) = P(n-2) + P(n-3) for n >= 3. The sequence
 * counts compositions of n into parts 2 and 3 and its consecutive ratio
 * converges to the plastic number, the real root of x^3 = x + 1.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function clamp(value: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, value));
}

function bar(index: number, value: number, state: EntityState): VisualEntity {
    return {
        id: `term-${index}`,
        type: "bar",
        label: `${value}`,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n = clamp(Math.trunc(task.n ?? 14), 0, 40);

    const sequence: number[] = [1, 1, 1];
    let step = 0;
    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => ({
        stepNumber: step,
        entities: sequence.map((value, index) => bar(index, value, index === sequence.length - 1 ? "comparing" : "sorted")),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { sequence: [...sequence], n, ...meta },
    });

    yield frame("P(0) = P(1) = P(2) = 1.", 0);
    step += 1;

    for (let k = 3; k <= n; k += 1) {
        if (k === 3) {
            yield frame("Start the recurrence at k = 3.", 1);
            step += 1;
        }
        const left = sequence[k - 2] as number;
        const right = sequence[k - 3] as number;
        const sum = left + right;
        yield frame(`P(${k}) = P(${k - 2}) + P(${k - 3}) = ${left} + ${right} = ${sum}.`, 2, {
            index: k,
            left,
            right,
        });
        step += 1;
        sequence.push(sum);
        yield frame(`Append ${sum}; the sequence now has ${sequence.length} terms.`, 3, { index: k, value: sum });
        step += 1;
        if (k === 3 || k === n) {
            const ratio = sum / (sequence[k - 1] as number);
            yield frame(`Ratio P(${k}) / P(${k - 1}) = ${ratio.toFixed(6)}.`, 4, { ratio });
            step += 1;
        }
    }

    const lastValue = sequence[sequence.length - 1] as number;
    const previous = sequence[sequence.length - 2] ?? lastValue;
    const ratio = previous === 0 ? 1 : lastValue / previous;
    yield frame(`Done: P(${n}) = ${lastValue}; ratio ${ratio.toFixed(6)} approaches the plastic number.`, 5, {
        value: lastValue,
        ratio,
    });
}

const module: AlgorithmModule = {
    id: "padovan-sequence",
    name: "Padovan Sequence",
    category: "math",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { n: 14 },
    visualType: "array",
    run,
    pseudocode: [
        "set the first three terms P(0) = P(1) = P(2) = 1",
        "for k from 3 to n",
        "add the term two steps back and the term three steps back",
        "append the sum as P(k)",
        "update the running ratio P(k) / P(k-1)",
        "done: return the sequence and the plastic-number estimate",
    ],
    education: {
        intuition:
            "Padovan numbers grow by reaching back two and three places instead of one, which makes them count tilings by pieces of length 2 and 3. The growth ratio settles at the plastic number, the smallest Pisot number and the real solution of x^3 = x + 1.",
        invariants: [
            "Every term after the first three equals the sum of the terms two and three positions earlier.",
            "P(n) also counts compositions of n into parts of size 2 and 3.",
            "The ratio of consecutive terms stays between 1 and 2 once the sequence is long enough.",
        ],
        correctness:
            "The loop appends exactly the value required by the recurrence, so by induction the stored list equals the mathematically defined sequence. The composition interpretation follows by splitting a tiling of length n on its first piece: a 2 leaves n-2 and a 3 leaves n-3, which is precisely the recurrence. The ratio converges because the characteristic polynomial x^3 - x - 1 has one real root outside the unit circle and a complex-conjugate pair inside it, so the dominant root governs the growth.",
        complexityRationale:
            "Each index from 3 to n does constant work, so time is linear. Storing every term uses linear space, and only three rolling values would be needed to compute a single term.",
        uses: [
            "Counting tilings and compositions with parts of size 2 and 3",
            "Illustrating linear recurrences with a non-Fibonacci characteristic polynomial",
            "Architecture and design proportions based on the plastic number",
        ],
        references: [
            "Padovan, Dom Hans van der Laan and the plastic number, Nexus Network Journal, 2002",
            "OEIS Foundation, Sequence A000931: Padovan sequence",
            "Stewart, Tales of a Neglected Number, Scientific American, 1996",
        ],
        workedExample:
            "Starting 1, 1, 1: P(3) = P(1) + P(0) = 2, P(4) = P(2) + P(1) = 2, P(5) = P(3) + P(2) = 3, P(6) = P(4) + P(3) = 4. The terms are 1, 1, 1, 2, 2, 3, 4, 5, 7, 9, 12 and 12/9 = 1.333 already sits near the plastic number 1.3247.",
    },
};

export default module;
