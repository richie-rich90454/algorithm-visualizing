/**
 * goodstein-sequence.ts - Goodstein's hereditary-base sequence.
 *
 * Write a number in hereditary base b: expand it in base b, then expand every
 * exponent the same way, recursively. The Goodstein step replaces every b by
 * b + 1 in that representation, evaluates it, and subtracts one. Starting from
 * n with base 2, the sequence eventually reaches zero for every n, a fact that
 * cannot be proved in Peano arithmetic. The first terms often grow, which is
 * what makes the theorem surprising.
 *
 *   Time:  O(steps * cost of one hereditary expansion)
 *   Space: O(steps) for the recorded sequence
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const MAX_TERM = 1e15;

/** Nonzero digits of n in the given base as [digit, exponent] pairs. */
function baseDigits(n: number, base: number): Array<[number, number]> {
    const out: Array<[number, number]> = [];
    let x = n;
    let exponent = 0;
    while (x > 0) {
        const digit = x % base;
        if (digit > 0) out.push([digit, exponent]);
        x = Math.floor(x / base);
        exponent += 1;
    }
    return out;
}

/** Replace base by base + 1 in the hereditary representation and evaluate it. */
function bump(n: number, base: number): number {
    if (n < base) return n;
    let total = 0;
    for (const [digit, exponent] of baseDigits(n, base)) {
        total += digit * Math.pow(base + 1, bump(exponent, base));
    }
    return total;
}

/** Render the hereditary representation for the caption. */
function formatHereditary(n: number, base: number): string {
    if (n < base) return String(n);
    return baseDigits(n, base)
        .map(([digit, exponent]) => {
            const power = exponent === 0 ? "1" : exponent === 1 ? `${base}` : `${base}^(${formatHereditary(exponent, base)})`;
            return digit === 1 ? power : `${digit}*${power}`;
        })
        .join(" + ");
}

function bars(sequence: number[]): VisualEntity[] {
    return sequence.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value}`,
        value,
        state: (index === sequence.length - 1 ? "active" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; maxSteps?: number } | null) ?? {};
    let term = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 3;
    term = Math.max(0, Math.min(6, term));
    const maxSteps =
        typeof task.maxSteps === "number" ? Math.max(1, Math.min(40, Math.trunc(task.maxSteps))) : 12;

    const sequence: number[] = [term];
    let base = 2;
    let steps = 0;
    let step = 0;
    let stoppedEarly = false;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: bars(sequence),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { n: task.n ?? term, base, term, steps, sequence: sequence.slice(), ...meta },
    });

    yield frame(`Start the Goodstein sequence at ${term} with base 2.`, 0);

    while (term > 0 && steps < maxSteps) {
        yield frame(`Term ${term} is positive and ${steps} < ${maxSteps}: continue.`, 6);
        const expansion = formatHereditary(term, base);
        yield frame(`Write ${term} in hereditary base ${base}: ${expansion}.`, 1, { expansion });

        const bumped = bump(term, base);
        yield frame(`Replace ${base} by ${base + 1} and evaluate: ${bumped}.`, 2, { bumped });

        const next = bumped - 1;
        yield frame(`Subtract one: ${next}.`, 3, { next });

        base += 1;
        yield frame(`Increment the base to ${base}.`, 4);

        term = next;
        sequence.push(term);
        steps += 1;
        yield frame(`Record term ${term} after ${steps} step(s).`, 5);

        if (!Number.isSafeInteger(term) || term > MAX_TERM) {
            stoppedEarly = true;
            break;
        }
    }

    yield frame(
        term === 0
            ? `Done: the sequence reached 0 after ${steps} step(s).`
            : stoppedEarly
              ? `Stopped at ${term}: the term exceeded the safe display limit.`
              : `Stopped after the ${maxSteps}-step budget at ${term}.`,
        7,
        { reachedZero: term === 0, stoppedEarly },
    );
}

const module: AlgorithmModule = {
    id: "goodstein-sequence",
    name: "Goodstein Sequence",
    category: "math",
    complexity: { time: "O(steps * expansion cost)", space: "O(steps)" },
    defaultInput: { n: 3, maxSteps: 12 },
    visualType: "array",
    run,
    pseudocode: [
        "start with n and base 2",
        "write n in hereditary base notation",
        "replace every base by base + 1",
        "subtract one to get the next term",
        "increment the base",
        "record the new term",
        "repeat while the term is positive and the budget allows",
        "done: report the sequence and whether it reached zero",
    ],
    education: {
        intuition:
            "Changing the base looks like it should make numbers grow, and at first it does. The trick is that the hereditary representation hides a decreasing ordinal underneath: replacing base b with b + 1 does not change the ordinal, while subtracting one strictly lowers it. Since ordinals below epsilon-zero are well ordered, the sequence must eventually hit zero.",
        invariants: [
            "The ordinal assigned to the hereditary representation is unchanged by the base change.",
            "Subtracting one strictly lowers that ordinal whenever the term is positive.",
            "Every recorded term follows from the previous one by one Goodstein step.",
        ],
        correctness:
            "Map each hereditary expression to an ordinal by replacing the base with omega. The base bump leaves this ordinal identical, and subtracting one lowers it, so the ordinals form a strictly decreasing sequence. A strictly decreasing sequence of ordinals cannot be infinite, hence the terms must reach zero. The implementation follows the definition exactly, using recursion so that exponents are also rebased.",
        complexityRationale:
            "Each step performs one hereditary expansion and evaluation, whose cost depends on the size of the term and the depth of the exponents. Storing the sequence costs one number per step. The total number of steps is finite but grows extraordinarily fast with n, so the step budget keeps the visualization bounded.",
        uses: [
            "Illustrating independence results in mathematical logic",
            "Teaching ordinal descent and well-founded recursion",
            "Demonstrating surprisingly fast-growing integer sequences",
        ],
        references: [
            "Goodstein, On the Restricted Ordinal Theorem, Journal of Symbolic Logic 9 (1944)",
            "Kirby and Paris, Accessible Independence Results for Peano Arithmetic, Bulletin of the London Mathematical Society 14 (1982)",
        ],
        workedExample:
            "From 3 in base 2: 3 = 2 + 1, so rebasing to 3 gives 3 + 1 = 4 and subtracting one gives 3. From 3 in base 3: 3 = 3, rebasing gives 4, minus one is 3. Then 3 in base 4 is 3, rebasing gives 3, minus one is 2, then 1, then 0.",
    },
};

export default module;
