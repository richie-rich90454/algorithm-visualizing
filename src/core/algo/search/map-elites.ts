/**
 * map-elites.ts – MAP-Elites
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MAP-Elites keeps an archive indexed by a behavior descriptor instead of a
 * single best solution. Each cell stores the best genome seen for that
 * behavior. The loop picks an elite, mutates it, and writes the child into its
 * cell only when the cell is empty or the child scores higher. The archive
 * therefore ends up as an illumination map: one elite per reachable niche.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations × (genome length + archive cells))
 *   Space: O(archive cells) for the elites
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Filled cells are GREEN (sorted).
 *   - The cell being tried is YELLOW (comparing) when it is rejected.
 *   - A successful insertion flashes PINK (highlight).
 *   - Empty cells are gray (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Deterministic for a fixed seed.
 *   - Never lowers the fitness stored in a cell.
 *   - Preserves diversity even when one behavior is a clear global winner.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const BITS = 6;
const SIDE = 4;

/** Small deterministic PRNG (mulberry32). */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

/** Behavior descriptor: ones in the low half, ones in the high half. */
function behaviorOf(genome: number[]): { row: number; col: number } {
    let low = 0;
    let high = 0;
    for (let i = 0; i < BITS; i += 1) {
        const bit = genome[i] ?? 0;
        if (i < BITS / 2) {
            low += bit;
        } else {
            high += bit;
        }
    }
    return { row: low, col: high };
}

/** Objective: maximize the number of one bits. */
function fitnessOf(genome: number[]): number {
    return genome.reduce((sum, bit) => sum + bit, 0);
}

/**
 * The MAP-Elites generator.
 *
 * @param input `{ iterations: number, seed: number }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { iterations?: number; seed?: number } | null) ?? {};
    const iterations =
        typeof task.iterations === "number" && task.iterations > 0
            ? Math.min(300, Math.floor(task.iterations))
            : 60;
    const seed = typeof task.seed === "number" ? task.seed : 7;
    const random = makeRandom(seed);

    const archive: Array<{ genome: number[]; fitness: number } | null> = new Array(
        SIDE * SIDE,
    ).fill(null);
    let evaluations = 0;
    let step = 0;

    const cellIndex = (row: number, col: number): number => row * SIDE + col;

    const entities = (active: number, activeState: EntityState): VisualEntity[] => {
        const result: VisualEntity[] = [];
        for (let row = 0; row < SIDE; row += 1) {
            for (let col = 0; col < SIDE; col += 1) {
                const index = cellIndex(row, col);
                const elite = archive[index];
                const state: EntityState =
                    index === active ? activeState : elite ? "sorted" : "idle";
                result.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label: elite ? String(elite.fitness) : "·",
                    value: elite ? elite.fitness : -1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col,
                        filled: elite !== null,
                        fitness: elite ? elite.fitness : -1,
                        genome: elite ? elite.genome.join("") : "",
                    },
                });
            }
        }
        return result;
    };

    const snapshot = (): number[] => archive.map((elite) => (elite ? elite.fitness : -1));
    const filledCount = (): number => archive.reduce((count, elite) => count + (elite ? 1 : 0), 0);

    const frame = (
        active: number,
        activeState: EntityState,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: entities(active, activeState),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            evaluations,
            filled: filledCount(),
            best: archive.reduce((best, elite) => Math.max(best, elite ? elite.fitness : -1), -1),
            archive: snapshot(),
            ...extra,
        },
    });

    yield frame(
        -1,
        "idle",
        `Start: a ${SIDE}×${SIDE} archive indexed by behavior, all cells empty.`,
        0,
    );

    const seedGenome = Array.from({ length: BITS }, () => (random() < 0.5 ? 1 : 0));
    const seedBehavior = behaviorOf(seedGenome);
    const seedCell = cellIndex(seedBehavior.row, seedBehavior.col);
    archive[seedCell] = { genome: seedGenome, fitness: fitnessOf(seedGenome) };
    evaluations += 1;

    yield frame(
        seedCell,
        "highlight",
        `Seed the archive with genome ${seedGenome.join("")} at behavior (${seedBehavior.row}, ${seedBehavior.col}).`,
        1,
        { genome: seedGenome.join(""), behavior: [seedBehavior.row, seedBehavior.col] },
    );

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        yield frame(-1, "idle", `Iteration ${iteration + 1}: keep improving the archive.`, 2);

        const occupied = archive
            .map((elite, index) => (elite ? index : -1))
            .filter((index) => index >= 0);
        const parentIndex = occupied[Math.floor(random() * occupied.length)] as number;
        const parent = archive[parentIndex] as { genome: number[]; fitness: number };

        yield frame(
            parentIndex,
            "comparing",
            `Pick elite ${parent.genome.join("")} (fitness ${parent.fitness}) from cell ${parentIndex}.`,
            3,
        );

        const child = [...parent.genome];
        const flip = Math.floor(random() * BITS);
        child[flip] = child[flip] === 1 ? 0 : 1;

        yield frame(
            parentIndex,
            "comparing",
            `Flip bit ${flip}: the child is ${child.join("")}.`,
            4,
            { genome: child.join("") },
        );

        const behavior = behaviorOf(child);
        const fitness = fitnessOf(child);
        const target = cellIndex(behavior.row, behavior.col);
        evaluations += 1;

        yield frame(
            target,
            "comparing",
            `Evaluate ${child.join("")}: fitness ${fitness}, behavior (${behavior.row}, ${behavior.col}).`,
            5,
            { genome: child.join(""), behavior: [behavior.row, behavior.col], fitness },
        );

        const current = archive[target];
        if (!current || fitness > current.fitness) {
            archive[target] = { genome: child, fitness };
            yield frame(
                target,
                "highlight",
                `Store ${child.join("")} in cell (${behavior.row}, ${behavior.col}) with fitness ${fitness}.`,
                5,
                { placed: true, genome: child.join("") },
            );
        } else {
            yield frame(
                target,
                "comparing",
                `Reject ${child.join("")}: cell (${behavior.row}, ${behavior.col}) already holds fitness ${current.fitness}.`,
                5,
                { placed: false, genome: child.join("") },
            );
        }
    }

    yield frame(
        -1,
        "idle",
        `Done: ${filledCount()} of ${SIDE * SIDE} niches filled after ${evaluations} evaluations; best fitness ${archive.reduce(
            (best, elite) => Math.max(best, elite ? elite.fitness : -1),
            -1,
        )}.`,
        6,
        { filled: filledCount() },
    );
}

/** The MAP-Elites module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of chasing one global optimum, keep the best solution for every behavior. Mutating an elite usually stays near its behavior, so the archive slowly fills neighboring niches. The result is a map of what works where, which is far more informative than a single winner.",
        invariants: [
            "Each occupied cell holds the best fitness seen for its behavior.",
            "A cell's stored fitness never decreases.",
            "Every stored genome's behavior is exactly the cell that holds it.",
        ],
        correctness:
            "A child is written only into the cell matching its own behavior, and only when that cell is empty or the child beats the incumbent. So each cell's value is the maximum over all evaluated genomes with that behavior, and the archive always describes real, evaluated genomes.",
        complexityRationale:
            "Each iteration performs one mutation, one evaluation over the genome, and one archive lookup, all O(genome length + 1). With I iterations the total is O(I × genome length), and the archive needs O(number of cells) space.",
        uses: [
            "Illuminating robot controller spaces with diverse gaits",
            "Generating varied game levels or test suites",
            "Exploring design trade-offs where many behaviors are useful",
        ],
        references: [
            "Mouret and Clune, Illuminating search spaces by mapping elites, 2015",
            "Cully, Clune, Tarapore, and Mouret, Robots that can adapt like animals, Nature, 2015",
            "Lehman and Stanley, Abandoning objectives: evolution through the search for novelty alone, 2011",
        ],
        workedExample:
            "With six bits, behavior is (ones in the first three, ones in the last three). The genome 101001 has behavior (2, 1) and fitness 3. A later child in the same cell with four ones replaces it, while a child with two ones is rejected.",
    },
    id: "map-elites",
    name: "MAP-Elites",
    category: "searching",
    complexity: { time: "O(iterations × genome length)", space: "O(archive cells)" },
    defaultInput: { iterations: 60, seed: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "start: archive ← empty grid over behavior space",
        "seed the archive with one random genome",
        "repeat until the evaluation budget is spent:",
        "pick a random elite from the archive",
        "mutate it by flipping one bit",
        "evaluate the genome (fitness and behavior) and store it if its cell is empty or its fitness is higher",
        "done: return the archive",
    ],
};

export default module;
