/**
 * scatter-search.ts – Scatter Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Scatter search is a population-based metaheuristic that is deliberately
 * different from a genetic algorithm: it keeps a small reference set of
 * high-quality and diverse solutions, combines subsets of that set with a
 * systematic (here uniform) combination operator, improves the offspring by
 * local search, and then rebuilds the reference set from the old and new
 * solutions. There is no mutation and no random selection of parents; every
 * reference pair is combined.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds × pairs × n) for n-bit solutions
 *   Space: O(population × n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is one bit string; each cell is one bit.
 *   - Reference solutions are BLUE (visited), the current offspring is
 *     YELLOW (comparing), improved bits are PINK (highlight), and the best
 *     solution is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Diversity is a first-class criterion, not an afterthought.
 *   - Every offspring is locally optimized before it can enter the set.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const LENGTH = 8;
const TARGET = [1, 0, 1, 1, 0, 0, 1, 0];
const POPULATION = 8;
const REFERENCE = 4;

/** Deterministic Park–Miller generator. */
function makeRng(seed: number): () => number {
    let state = seed % 2147483647;
    if (state <= 0) {
        state += 2147483646;
    }
    return () => {
        state = (state * 16807) % 2147483647;
        return (state - 1) / 2147483646;
    };
}

function score(bits: number[]): number {
    let matches = 0;
    for (let index = 0; index < LENGTH; index += 1) {
        if (bits[index] === TARGET[index]) {
            matches += 1;
        }
    }
    return matches;
}

function hamming(a: number[], b: number[]): number {
    let distance = 0;
    for (let index = 0; index < LENGTH; index += 1) {
        if (a[index] !== b[index]) {
            distance += 1;
        }
    }
    return distance;
}

function keyOf(bits: number[]): string {
    return bits.join("");
}

function makeCells(
    rows: number[][],
    rowStates: Map<number, EntityState>,
    activeCell: { row: number; col: number } | null = null,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    rows.forEach((bits, row) => {
        bits.forEach((bit, col) => {
            const state =
                activeCell && activeCell.row === row && activeCell.col === col
                    ? "highlight"
                    : (rowStates.get(row) ?? "idle");
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(bit),
                value: bit,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, score: score(bits) },
            });
        });
    });
    return cells;
}

/** Pick a reference set: the two best, then the most diverse of the rest. */
function buildReference(pool: number[][]): number[] {
    const scored = pool.map((bits, index) => ({ index, value: score(bits) }));
    scored.sort((a, b) => b.value - a.value || a.index - b.index);
    const chosen: number[] = [];
    for (const entry of scored.slice(0, Math.min(2, scored.length))) {
        chosen.push(entry.index);
    }
    while (chosen.length < Math.min(REFERENCE, pool.length)) {
        let pick = -1;
        let pickDistance = -1;
        for (const entry of scored) {
            if (chosen.includes(entry.index)) {
                continue;
            }
            const candidate = pool[entry.index] ?? [];
            const distance = Math.min(
                ...chosen.map((index) => hamming(candidate, pool[index] ?? [])),
            );
            if (
                distance > pickDistance ||
                (distance === pickDistance && pick >= 0 && entry.value > score(pool[pick] ?? []))
            ) {
                pickDistance = distance;
                pick = entry.index;
            }
        }
        if (pick < 0) {
            break;
        }
        chosen.push(pick);
    }
    return chosen;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rounds?: number } | null) ?? {};
    const rounds = Math.max(1, Math.min(5, Math.floor(task.rounds ?? 3)));
    const rand = makeRng(424242);

    let step = 0;
    const emit = (
        rows: number[][],
        rowStates: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        activeCell: { row: number; col: number } | null = null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(rows, rowStates, activeCell),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: rows.length,
                scores: rows.map((bits) => score(bits)),
                bestScore: Math.max(...rows.map((bits) => score(bits))),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    // Initial diverse population.
    const population: number[][] = [];
    const seen = new Set<string>();
    while (population.length < POPULATION) {
        const bits = Array.from({ length: LENGTH }, () => (rand() < 0.5 ? 0 : 1));
        if (!seen.has(keyOf(bits))) {
            seen.add(keyOf(bits));
            population.push(bits);
        }
    }
    const initialStates = new Map<number, EntityState>(
        population.map((_, index) => [index, "visited"]),
    );
    yield emit(
        population,
        initialStates,
        `Initial population of ${POPULATION} distinct bit strings.`,
        0,
    );
    yield emit(
        population,
        initialStates,
        `Scores against the target: [${population.map((bits) => score(bits)).join(", ")}].`,
        1,
    );

    let best = population.reduce((a, b) => (score(b) > score(a) ? b : a), population[0] ?? []);
    const refIndices = buildReference(population);
    const reference = refIndices.map((index) => population[index] ?? []);
    const refStates = new Map<number, EntityState>(reference.map((_, index) => [index, "visited"]));
    yield emit(
        reference,
        refStates,
        `Reference set keeps the best solutions: [${reference.map((bits) => bits.join("")).join(", ")}].`,
        2,
    );
    yield emit(
        reference,
        refStates,
        `Reference set filled with the most diverse solutions (minimum pairwise Hamming distance ${Math.min(...reference.flatMap((a, i) => reference.slice(i + 1).map((b) => hamming(a, b))))}).`,
        3,
    );

    for (let round = 0; round < rounds; round += 1) {
        const offspring: number[][] = [];
        for (let left = 0; left < reference.length; left += 1) {
            for (let right = left + 1; right < reference.length; right += 1) {
                const a = reference[left] ?? [];
                const b = reference[right] ?? [];
                const child = Array.from({ length: LENGTH }, (_, index) =>
                    rand() < 0.5 ? (a[index] ?? 0) : (b[index] ?? 0),
                );
                const parentStates = new Map<number, EntityState>([
                    [0, "visited"],
                    [1, "visited"],
                ]);
                yield emit(
                    [a, b, child],
                    parentStates,
                    `Round ${round + 1}: combine ${a.join("")} with ${b.join("")} → ${child.join("")}.`,
                    4,
                );

                // Improve the child by single-bit flips.
                let improved = true;
                while (improved) {
                    improved = false;
                    for (let bit = 0; bit < LENGTH; bit += 1) {
                        const flipped = [...child];
                        flipped[bit] = flipped[bit] === 1 ? 0 : 1;
                        if (score(flipped) > score(child)) {
                            child[bit] = flipped[bit] ?? 0;
                            improved = true;
                            yield emit(
                                [child],
                                new Map<number, EntityState>([[0, "comparing"]]),
                                `Flip bit ${bit}: score rises to ${score(child)}.`,
                                5,
                                { row: 0, col: bit },
                            );
                        }
                    }
                }
                offspring.push(child);
                yield emit(
                    [child],
                    new Map<number, EntityState>([[0, "comparing"]]),
                    `Improved offspring ${child.join("")} has score ${score(child)}.`,
                    6,
                );
            }
        }

        const pool = [...reference, ...offspring];
        const poolIndices = buildReference(pool);
        const rebuilt = poolIndices.map((index) => pool[index] ?? []);
        reference.length = 0;
        reference.push(...rebuilt);
        const rebuiltStates = new Map<number, EntityState>(
            reference.map((_, index) => [index, "visited"]),
        );
        yield emit(
            reference,
            rebuiltStates,
            `Round ${round + 1}: reference set rebuilt from ${pool.length} candidates.`,
            7,
        );

        const roundBest = reference.reduce(
            (a, b) => (score(b) > score(a) ? b : a),
            reference[0] ?? best,
        );
        if (score(roundBest) > score(best)) {
            best = roundBest;
        }
        yield emit(
            reference,
            rebuiltStates,
            `Best so far ${best.join("")} with score ${score(best)}/${LENGTH}.`,
            8,
        );
    }

    const finalStates = new Map<number, EntityState>([[0, "sorted"]]);
    yield emit(
        [best],
        finalStates,
        `Done: best bit string ${best.join("")} with score ${score(best)}/${LENGTH}.`,
        9,
    );
}

const module: AlgorithmModule = {
    id: "scatter-search",
    name: "Scatter Search",
    category: "searching",
    complexity: { time: "O(rounds × pairs × n)", space: "O(population × n)" },
    defaultInput: { rounds: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "create a diverse population of candidate bit strings",
        "evaluate each candidate against the target",
        "build a reference set from the best candidates",
        "add the most diverse candidates to that set",
        "combine pairs of reference solutions into new candidates",
        "improve each new candidate by flipping beneficial bits",
        "evaluate the improved candidates",
        "rebuild the reference set from old and new candidates",
        "remember the best candidate found so far",
        "done: report the best bit string and its score",
    ],
    education: {
        intuition:
            "Scatter search treats a small set of solutions as a committee: a few strong members and a few unusual ones. Every pair of members is combined, and each child is polished before being judged. Rebuilding the committee from the best and most different candidates keeps both quality and variety, which is what lets it escape a population that has collapsed onto one answer.",
        invariants: [
            "Every candidate in the pool is a bit string of length n.",
            "The reference set contains the highest-scoring candidates plus diversity picks.",
            "Local improvement never lowers an offspring's score.",
        ],
        correctness:
            "Combination only produces valid bit strings, and the local improvement accepts a flip only when the score strictly rises, so it terminates at a bit-wise local optimum. The reference-set rebuild considers every old and new candidate, so the best solution in the pool cannot be lost while a slot remains. Scatter search is a metaheuristic without a general optimality proof; on this instance the target is the unique local optimum, so improved offspring reach score n.",
        complexityRationale:
            "A round combines O(r²) reference pairs, and each combination plus improvement touches n bits a constant number of times, giving O(r²·n) per round and O(rounds·r²·n) overall. The population and reference set hold O(population·n) bits.",
        uses: [
            "Binary quadratic and knapsack-style optimization",
            "Scheduling and vehicle routing",
            "Molecular design and feature selection",
            "Mixed-integer programming heuristics",
        ],
        references: [
            "Glover, Heuristics for Integer Programming Using Surrogate Constraints, Decision Sciences, 1977",
            "Glover, Laguna and Martí, Fundamentals of Scatter Search and Path Relinking, Control and Cybernetics, 2000",
        ],
        workedExample:
            "With target 10110010, a reference set of four bit strings is combined pairwise. Uniform combination of 10110010 and 00110011 might produce 00110010, which matches six bits; flipping bits 0 and 2 raises the score to eight and yields the target. The rebuilt reference set then contains the target and the three most diverse remaining strings.",
    },
};

export default module;
