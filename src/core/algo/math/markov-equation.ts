/**
 * markov-equation.ts - Markov Triples by Vieta Jumping.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Markov equation x^2 + y^2 + z^2 = 3xyz has positive integer solutions
 * that form a tree rooted at (1, 1, 1). If (a, b, c) is a solution, then
 * viewing the equation as a quadratic in one coordinate shows that replacing
 * that coordinate by 3 * (product of the other two) - coordinate is another
 * solution. Breadth-first search from the root, keeping triples sorted and
 * deduplicated, enumerates every triple below a bound.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) for T triples found, three neighbors each
 *   Space: O(T) for the visited set and frontier
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each grid row is a triple (a, b, c) with a^2 + b^2 + c^2 and 3abc.
 *   - The triple being expanded is YELLOW (comparing).
 *   - Accepted triples are GREEN (sorted); rejected neighbors turn RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every generated triple satisfies the Markov equation exactly.
 *   - Triples are stored sorted, so each solution appears once.
 *   - The tree is infinite; the limit bounds the work.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(id: string, label: string, row: number, col: number, state: EntityState): VisualEntity {
    return {
        id,
        type: "cell" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function keyOf(triple: number[]): string {
    return triple.join(",");
}

function sorted(triple: number[]): number[] {
    return [...triple].sort((a, b) => a - b);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const raw = typeof task.limit === "number" ? Math.trunc(task.limit) : 100;
    const limit = Math.max(1, Math.min(500, raw));

    const visited = new Set<string>([keyOf([1, 1, 1])]);
    const frontier: number[][] = [[1, 1, 1]];
    const triples: number[][] = [];
    let current: number[] = [];
    let candidate: number[] = [];
    let neighborValue = 0;
    let reason = "";
    let step = 0;

    const frame = (line: number, description: string): VisualFrame => {
        const entities: VisualEntity[] = [];
        triples.forEach((triple, row) => {
            const [a, b, c] = triple as [number, number, number];
            const values: Array<[string, number]> = [
                ["a", a],
                ["b", b],
                ["c", c],
                ["a^2+b^2+c^2", a * a + b * b + c * c],
                ["3abc", 3 * a * b * c],
            ];
            values.forEach(([name, value], col) => {
                entities.push(
                    cell(
                        `triple-${row}-${col}`,
                        `${name}=${value}`,
                        row,
                        col,
                        row === triples.length - 1 ? "sorted" : "idle",
                    ),
                );
            });
        });
        if (candidate.length === 3) {
            const row = triples.length;
            candidate.forEach((value, col) => {
                entities.push(
                    cell(`cand-${col}`, `${value}`, row, col, reason === "accepted" ? "sorted" : "error"),
                );
            });
        }
        const result: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                triples: triples.map((triple) => [...triple]),
                count: triples.length,
                frontier: frontier.length,
                current: [...current],
                candidate: [...candidate],
                neighbor: neighborValue,
                reason,
                limit,
            },
        };
        step += 1;
        return result;
    };

    yield frame(0, "Start from the seed triple (1, 1, 1).");
    yield frame(1, "Put the seed into the frontier and the visited set.");

    while (frontier.length > 0) {
        yield frame(2, `Frontier has ${frontier.length} triple(s).`);
        current = frontier.shift() as number[];
        triples.push(current);
        yield frame(3, `Pop (${current.join(", ")}).`);

        for (let index = 0; index < 3; index += 1) {
            const a = current[index] as number;
            const b = current[(index + 1) % 3] as number;
            const c = current[(index + 2) % 3] as number;
            neighborValue = 3 * b * c - a;
            candidate = sorted([neighborValue, b, c]);
            yield frame(
                4,
                `Replace ${a}: 3*${b}*${c} - ${a} = ${neighborValue} gives (${candidate.join(", ")}).`,
            );

            const inLimit = candidate[2] !== undefined && (candidate[2] as number) <= limit;
            const positive = neighborValue > 0;
            const unseen = !visited.has(keyOf(candidate));
            reason = positive && inLimit && unseen ? "accepted" : !positive ? "not positive" : !inLimit ? "over limit" : "seen";
            yield frame(
                5,
                reason === "accepted"
                    ? "Positive, within the limit, and unseen."
                    : `Rejected because it is ${reason}.`,
            );

            if (reason === "accepted") {
                visited.add(keyOf(candidate));
                frontier.push(candidate);
                yield frame(6, `Add (${candidate.join(", ")}) to the visited set and the frontier.`);
            }
        }
        candidate = [];
        reason = "";
    }

    yield frame(7, `Done: ${triples.length} Markov triple(s) with maximum at most ${limit}.`);
}

const module: AlgorithmModule = {
    id: "markov-equation",
    name: "Markov Equation",
    category: "math",
    complexity: { time: "O(T)", space: "O(T)" },
    defaultInput: { limit: 100 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the seed triple (1, 1, 1)",
        "insert it into a frontier and a visited set",
        "while the frontier is not empty",
        "pop a triple (a, b, c)",
        "for each coordinate, compute the Vieta neighbor 3*(product of the other two) - coordinate",
        "if all entries are positive, the maximum is within the limit, and it is unseen",
        "add it to the visited set and the frontier",
        "done: report all triples found",
    ],
    education: {
        intuition:
            "The Markov equation is symmetric, so fix two coordinates and treat it as a quadratic in the third. If c is a root, the other root is 3ab - c, and by Vieta the two roots sum to 3ab. Swapping one root for the other is a Vieta jump, and every positive solution is reachable from (1, 1, 1) by such jumps. Sorting each triple makes the search a tree instead of a tangle of duplicates.",
        invariants: [
            "Every visited triple satisfies a^2 + b^2 + c^2 = 3abc.",
            "Every visited triple is sorted and stored once.",
            "Vieta jumping preserves the equation because the two roots have the same sum and product.",
        ],
        correctness:
            "For a solution (a, b, c), the polynomial in z has roots c and 3ab - c, so the neighbor is integral and solves the equation. Positivity of the neighbor follows from the root being the larger one when c is the largest coordinate. Conversely every solution other than the root has a coordinate that can be reduced by a jump toward the root, so breadth-first search from the root reaches all of them. The limit only prunes triples whose maximum is too large.",
        complexityRationale:
            "Each discovered triple is popped once and produces three neighbors, so time is linear in the number of triples. The visited set and frontier each hold at most one entry per triple, so space is linear too.",
        uses: [
            "Enumerating solutions of ternary quadratic Diophantine equations",
            "Teaching Vieta jumping and descent",
            "Studying the Markov spectrum in number theory",
        ],
        references: [
            "Markov, Sur les formes quadratiques binaires indéfinies, 1879",
            "Aigner, Markov's Theorem and 100 Years of the Uniqueness Conjecture, 2013",
            "Sloane, OEIS A002559 (Markov numbers)",
        ],
        workedExample:
            "From (1, 1, 1) replace one coordinate: 3*1*1 - 1 = 2, giving (1, 1, 2). From (1, 1, 2) replace a 1: 3*1*2 - 1 = 5, giving (1, 2, 5). From (1, 2, 5) replace 2: 3*1*5 - 2 = 13, giving (1, 5, 13). Every triple checks: 1 + 25 + 169 = 195 and 3*1*5*13 = 195.",
    },
};

export default module;
