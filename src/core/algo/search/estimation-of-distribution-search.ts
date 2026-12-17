/**
 * estimation-of-distribution-search.ts – Estimation of Distribution Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An estimation of distribution algorithm (EDA) searches without crossover or
 * mutation. It keeps a population of candidate bit strings, evaluates them,
 * selects the fittest half, and then estimates the probability of a 1 at every
 * position among the survivors. A fresh population is sampled from that
 * probability model, so the model itself carries the search from one
 * generation to the next. Elitism keeps the best string found so far.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(generations × population × bits)
 *   Space: O(population × bits)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per bit, rows are individuals, columns are bit positions.
 *   - Selected individuals are PINK (highlight).
 *   - The elite string is GREEN (sorted).
 *   - Newly sampled strings are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Uses a fixed-seed generator, so every run produces identical frames.
 *   - Selection plus a univariate model loses linkage between bit positions.
 *   - Elitism makes the best fitness monotone across generations.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Options {
    selectedRows?: Set<number>;
    sampled?: boolean;
    bestRow?: number;
}

function makeCells(population: string[], target: string, options: Options = {}): VisualEntity[] {
    const cells: VisualEntity[] = [];
    population.forEach((bits, row) => {
        let fitness = 0;
        for (let col = 0; col < bits.length; col += 1) if (bits[col] === target[col]) fitness += 1;
        for (let col = 0; col < bits.length; col += 1) {
            let state: EntityState = "idle";
            if (options.bestRow === row) state = "sorted";
            else if (options.selectedRows?.has(row)) state = "highlight";
            else if (options.sampled) state = "active";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: bits[col] ?? "0",
                value: bits[col] ?? "0",
                state,
                x: col * 26 + 10,
                y: row * 26 + 10,
                width: 22,
                height: 22,
                metadata: { row, col, fitness },
            });
        }
    });
    return cells;
}

function fitnessOf(bits: string, target: string): number {
    let score = 0;
    for (let i = 0; i < target.length; i += 1) if (bits[i] === target[i]) score += 1;
    return score;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { target?: string; populationSize?: number; generations?: number } | null) ?? {};
    const target =
        typeof task.target === "string" && task.target.length > 0 ? task.target : "101101";
    const size =
        typeof task.populationSize === "number" ? Math.max(2, Math.floor(task.populationSize)) : 8;
    const generations =
        typeof task.generations === "number" ? Math.max(1, Math.floor(task.generations)) : 6;
    const bits = target.length;

    let seed = 123456789;
    const random = (): number => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };

    let population: string[] = Array.from({ length: size }, () =>
        Array.from({ length: bits }, () => (random() < 0.5 ? "1" : "0")).join(""),
    );

    let step = 0;
    let evaluations = 0;
    let generation = 0;
    let probabilities: number[] = new Array(bits).fill(0.5);

    const frame = (
        description: string,
        codeLineNumber: number,
        options: Options = {},
        extra: Record<string, number | string | number[]> = {},
    ): VisualFrame => {
        const scored = population.map((bitsValue) => fitnessOf(bitsValue, target));
        const bestFitness = Math.max(...scored);
        const average = scored.reduce((sum, value) => sum + value, 0) / scored.length;
        return {
            stepNumber: step++,
            entities: makeCells(population, target, options),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                generation,
                evaluations,
                bestFitness,
                averageFitness: Number(average.toFixed(2)),
                probabilities: [...probabilities],
                ...extra,
            },
        };
    };

    yield frame(`Initialize ${size} bit strings of length ${bits}.`, 0, {}, { target });

    for (let g = 0; g < generations; g += 1) {
        generation = g;
        yield frame(`Generation ${g}: repeat the evaluate-select-estimate-sample cycle.`, 1);

        const scored = population.map((bitsValue, index) => ({
            bits: bitsValue,
            index,
            fitness: fitnessOf(bitsValue, target),
        }));
        evaluations += scored.length;
        yield frame(`Evaluate all ${size} individuals against target ${target}.`, 2);

        const ranked = [...scored].sort((a, b) => b.fitness - a.fitness || a.index - b.index);
        const keep = Math.max(1, Math.floor(size / 2));
        const selected = ranked.slice(0, keep);
        const selectedRows = new Set(selected.map((entry) => entry.index));
        yield frame(
            `Select the top ${keep} individuals for the model.`,
            3,
            { selectedRows },
            { selected: selected.map((e) => e.index) },
        );

        probabilities = Array.from({ length: bits }, (_, col) => {
            const ones = selected.filter((entry) => entry.bits[col] === "1").length;
            return Number((ones / selected.length).toFixed(3));
        });
        yield frame(
            `Estimate P(bit = 1) = [${probabilities.map((p) => p.toFixed(2)).join(", ")}] from the survivors.`,
            3,
            { selectedRows },
        );

        const bestRow = ranked[0]?.index ?? 0;
        const elite = ranked[0]?.bits ?? "";
        population = [
            elite,
            ...Array.from({ length: size - 1 }, () =>
                Array.from({ length: bits }, (_, col) =>
                    random() < (probabilities[col] ?? 0.5) ? "1" : "0",
                ).join(""),
            ),
        ];
        yield frame(`Sample ${size - 1} new individuals from the model.`, 4, { sampled: true });

        population[0] = elite;
        yield frame(`Elitism: keep ${elite} (fitness ${fitnessOf(elite, target)}).`, 4, {
            bestRow: 0,
        });
    }

    const finalBest =
        [...population].sort((a, b) => fitnessOf(b, target) - fitnessOf(a, target))[0] ?? "";
    yield frame(
        `Done: best string ${finalBest} scores ${fitnessOf(finalBest, target)} of ${bits} after ${evaluations} evaluations.`,
        5,
        { bestRow: population.indexOf(finalBest) },
        { best: finalBest },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of recombining two parents, an EDA learns a probability distribution from the winners and samples the next generation from it. Good bit positions become likely, bad ones become rare, and the model sharpens with every generation.",
        invariants: [
            "The elite individual is carried into the next generation unchanged.",
            "Each bit probability is the frequency of 1 among the selected individuals.",
        ],
        correctness:
            "Elitism guarantees the best fitness never decreases. As the model concentrates on bit values shared by fit individuals, samples increasingly resemble the target; the reported best is always evaluated directly, so it is a valid solution to the search objective.",
        complexityRationale:
            "Each generation evaluates P strings of L bits, selects in O(P log P), estimates L frequencies, and samples P strings, so the total is O(G × P × L) time and O(P × L) space for the population.",
        uses: [
            "Black-box optimization where building blocks can be learned",
            "Feature selection and combinatorial design",
            "Sampling from learned probabilistic models in machine learning",
        ],
        references: [
            "Baluja, Population-Based Incremental Learning, Carnegie Mellon technical report CMU-CS-94-163, 1994",
            "Larrañaga and Lozano, Estimation of Distribution Algorithms: A New Tool for Evolutionary Computation, Kluwer, 2002",
        ],
        workedExample:
            "With target 101101, the initial population may average three matches. Selecting the best half raises P(bit = 1) at positions that agree with the target, the next sample matches more bits, and elitism keeps the best string even when sampling is unlucky.",
    },
    id: "estimation-of-distribution-search",
    name: "Estimation of Distribution Search",
    category: "searching",
    complexity: { time: "O(generations × population × bits)", space: "O(population × bits)" },
    defaultInput: { target: "101101", populationSize: 8, generations: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize a population of P random bit strings of length L",
        "repeat for G generations:",
        "  evaluate each individual's fitness against the target",
        "  select the fittest half of the population",
        "  estimate each bit's probability and sample a new population from them, keeping the best individual unchanged (elitism)",
        "done: return the best individual found",
    ],
};

export default module;
