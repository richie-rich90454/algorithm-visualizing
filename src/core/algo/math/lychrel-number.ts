/**
 * lychrel-number.ts – The reverse-and-add (196) process.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pick a starting number, reverse its decimal digits, and add the two. Repeat.
 * Most numbers reach a palindrome quickly, but some – 196 is the famous
 * candidate – have not been shown to reach one. Numbers that never seem to
 * produce a palindrome are called Lychrel candidates. This module follows the
 * orbit for a bounded number of steps and reports whether a palindrome
 * appeared.
 *
 * BigInt arithmetic keeps every term exact, no matter how many digits it has.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * digits) for digit reversal and addition
 *   Space: O(steps * digits) for the recorded sequence
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per term, labeled with the term and sized by its digit count.
 *   - The newest term is YELLOW (comparing).
 *   - Earlier terms are GREEN (visited) once a palindrome is found.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_START = "196";

function reverseDigits(value: string): string {
    const reversed = value.split("").reverse().join("").replace(/^0+/, "");
    return reversed.length > 0 ? reversed : "0";
}

function isPalindrome(value: string): boolean {
    return value === reverseDigits(value);
}

function bars(sequence: string[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return sequence.map((term, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: term,
        value: term.length,
        state: states.get(index) ?? (index === sequence.length - 1 ? "comparing" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, term, digits: term.length },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { start?: string | number; maxSteps?: number } | null) ?? {};
    const raw = task.start === undefined ? DEFAULT_START : String(task.start);
    const start =
        /^\d+$/.test(raw) && raw.length > 0 ? raw.replace(/^0+(?=\d)/, "") : DEFAULT_START;
    const maxSteps =
        typeof task.maxSteps === "number"
            ? Math.max(1, Math.min(80, Math.trunc(task.maxSteps)))
            : 24;

    const sequence: string[] = [start];
    let current = BigInt(start);
    let step = 0;
    let palindrome = isPalindrome(start);

    yield {
        stepNumber: step,
        entities: bars(sequence),
        edges: [],
        description: `Start the reverse-and-add orbit at ${start}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { start, steps: 0, length: 1, palindrome },
    };
    step += 1;

    let used = 0;
    while (!palindrome && used < maxSteps) {
        const term = current.toString();

        yield {
            stepNumber: step,
            entities: bars(sequence),
            edges: [],
            description: `Step ${used + 1}: work on ${term}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { term, steps: used, length: term.length },
        };
        step += 1;

        const reversed = reverseDigits(term);
        yield {
            stepNumber: step,
            entities: bars(sequence),
            edges: [],
            description: `Reverse the digits: ${term} becomes ${reversed}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { term, reversed, steps: used },
        };
        step += 1;

        current = current + BigInt(reversed);
        const sum = current.toString();
        yield {
            stepNumber: step,
            entities: bars(sequence),
            edges: [],
            description: `Add: ${term} + ${reversed} = ${sum}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { term, reversed, sum, steps: used },
        };
        step += 1;

        sequence.push(sum);
        used += 1;
        yield {
            stepNumber: step,
            entities: bars(sequence),
            edges: [],
            description: `Append ${sum}; the sequence has ${sequence.length} terms.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { sum, steps: used, length: sequence.length },
        };
        step += 1;

        palindrome = isPalindrome(sum);
        yield {
            stepNumber: step,
            entities: bars(sequence),
            edges: [],
            description: palindrome
                ? `${sum} reads the same both ways, so it is a palindrome.`
                : `${sum} is not a palindrome yet.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { sum, palindrome, steps: used },
        };
        step += 1;

        if (!palindrome) {
            yield {
                stepNumber: step,
                entities: bars(sequence),
                edges: [],
                description: `Continue with ${sum}.`,
                codeLineNumber: 6,
                layout: "array",
                meta: { sum, steps: used },
            };
            step += 1;
        }
    }

    const finalStates = new Map<number, EntityState>(
        sequence.map((_, index) => [index, palindrome ? "sorted" : "idle"]),
    );
    yield {
        stepNumber: step,
        entities: bars(sequence, finalStates),
        edges: [],
        description: palindrome
            ? `Done: reached the palindrome ${sequence[sequence.length - 1]} after ${used} step(s).`
            : `Stopped after ${used} step(s): no palindrome yet, so ${start} is a Lychrel candidate.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            start,
            steps: used,
            palindrome,
            sequence: sequence.slice(),
            peakDigits: Math.max(...sequence.map((term) => term.length)),
        },
    };
}

const module: AlgorithmModule = {
    id: "lychrel-number",
    name: "Lychrel Number Process",
    category: "math",
    complexity: { time: "O(steps * digits)", space: "O(steps * digits)" },
    defaultInput: { start: 196, maxSteps: 24 },
    visualType: "array",
    run,
    pseudocode: [
        "start with n and the sequence [n]",
        "repeat for each step up to the budget",
        "reverse the decimal digits of n",
        "add the reversal to n",
        "append the sum to the sequence",
        "if the sum reads the same forwards and backwards, stop",
        "otherwise continue with the sum",
        "done: report the sequence, the peak size, and whether a palindrome appeared",
    ],
    education: {
        intuition:
            "Reverse-and-add is a one-line rule with unpredictable behavior. Small numbers often collapse to a palindrome in a few steps, but a few starting points keep growing with no palindrome in sight. Whether 196 ever reaches one is an open question, which is why visualizing the orbit is interesting: the digit count climbs while the pattern stays elusive.",
        invariants: [
            "Every term after the first is the previous term plus its digit reversal.",
            "The sequence stored for display is exactly the orbit, so it can be replayed.",
            "A term is tested for palindromicity before it is used as the next input.",
            "Arithmetic is exact because terms are held as BigInt.",
        ],
        correctness:
            "Each iteration reverses the current term, adds it, and appends the result, which is a direct transcription of the definition. The loop stops when the newest term is a palindrome or when the step budget is exhausted. Reaching a palindrome is a proof for that starting value; failing to reach one within the budget is only a candidate, never a proof.",
        complexityRationale:
            "Reversing a term and adding two terms both cost time proportional to the number of digits, and the number of digits grows slowly, so the total is proportional to the sum of the term lengths. Storing every term for display costs the same in space.",
        uses: [
            "Exploring open problems in recreational number theory",
            "Teaching big-integer arithmetic and loop invariants",
            "Stress-testing arbitrary-precision addition",
        ],
        references: [
            "De Koninck and Luca, Analytic Number Theory: Exploring the Anatomy of Integers",
            "Trigg, Palindromes and the 196 Problem, Journal of Recreational Mathematics, 1970",
            "Weisstein, Eric W., Lychrel Number, MathWorld",
        ],
        workedExample:
            "Starting at 195: 195 + 591 = 786, 786 + 687 = 1473, 1473 + 3741 = 5214, 5214 + 4125 = 9339, and 9339 is a palindrome after four steps.",
    },
};

export default module;
