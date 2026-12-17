/**
 * clonal-selection.ts – Clonal Selection Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Clonal selection imitates how the immune system amplifies the antibodies
 * that recognize an antigen best. Each antibody is scored by its affinity to
 * the objective. The best K antibodies are selected and cloned, with more
 * copies for higher affinity. Clones are mutated with a step inversely
 * proportional to affinity: strong antibodies are refined locally, weak ones
 * explore widely. Finally the clones compete with the parents and the best
 * individuals survive into the next generation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(generations · (population + clones))
 *   Space: O(population + clones)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the objective value at every integer position.
 *   - Selected antibodies are YELLOW (comparing), fresh clones PINK
 *     (swapped), and the best antibody GREEN (sorted).
 *   - Occupied positions are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Selection is elitist: the best objective never increases between
 *     generations because the next population is the best of parents and clones.
 *   - Mutation strength shrinks as affinity improves, balancing exploration
 *     and exploitation.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SIZE = 30;
const POPULATION = 8;
const SELECTED = 4;
const MAX_CLONES = 3;
const GENERATIONS = 5;
const MUTATION = 2.4;

/** Multimodal objective with several local minima. */
function objective(x: number): number {
    return (x - 9) * (x - 9) + 7 * Math.sin(x * 0.7) + 0.1 * x;
}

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

function makeBars(states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return Array.from({ length: SIZE }, (_, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(index),
        value: objective(index),
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, fitness: objective(index) },
    }));
}

/**
 * The Clonal Selection generator.
 *
 * @param input `{ generations, seed }` tuning the search.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { generations?: number; seed?: number } | null) ?? {};
    const generations = Math.max(1, Math.min(10, Math.floor(task.generations ?? GENERATIONS)));
    const rand = makeRng(Math.floor(task.seed ?? 11235813));

    let population = Array.from({ length: POPULATION }, () => rand() * (SIZE - 1));
    let bestPosition = population[0] as number;
    let bestValue = objective(bestPosition);
    for (const position of population) {
        const value = objective(position);
        if (value < bestValue) {
            bestValue = value;
            bestPosition = position;
        }
    }
    let step = 0;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { best: bestValue, bestPosition, ...meta },
        };
        step += 1;
        return frame;
    };

    const occupancy = (extra: Map<number, EntityState> = new Map()): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const position of population) {
            states.set(Math.round(position), "visited");
        }
        states.set(Math.round(bestPosition), "sorted");
        for (const [index, state] of extra) {
            states.set(index, state);
        }
        return states;
    };

    yield emit(
        occupancy(),
        `Seed ${POPULATION} antibodies; best cost is ${bestValue.toFixed(3)}.`,
        0,
    );

    for (let generation = 0; generation < generations; generation += 1) {
        yield emit(occupancy(), `Generation ${generation + 1}: evaluate the repertoire.`, 1);

        const affinities = population.map((position) => objective(position));
        const order = Array.from({ length: POPULATION }, (_, index) => index).sort(
            (a, b) => (affinities[a] as number) - (affinities[b] as number),
        );
        const bestNow = order[0] as number;
        yield emit(
            occupancy(
                new Map<number, EntityState>([
                    [Math.round(population[bestNow] as number), "comparing"],
                ]),
            ),
            `Affinity of each antibody; the best is ${(affinities[bestNow] as number).toFixed(3)}.`,
            2,
        );

        const selected = order.slice(0, SELECTED);
        const selectedStates = new Map<number, EntityState>();
        for (const index of selected) {
            selectedStates.set(Math.round(population[index] as number), "comparing");
        }
        yield emit(
            occupancy(selectedStates),
            `Select the ${SELECTED} highest-affinity antibodies.`,
            3,
        );

        // Clone with counts decreasing down the ranking.
        const clones: number[] = [];
        selected.forEach((index, rank) => {
            const copies = MAX_CLONES - Math.floor((rank * MAX_CLONES) / SELECTED);
            // Better-ranked antibodies are refined with a smaller step.
            const strength = 0.4 + MUTATION * (rank / SELECTED);
            for (let copy = 0; copy < copies; copy += 1) {
                const delta = (rand() * 2 - 1) * strength;
                clones.push(Math.max(0, Math.min(SIZE - 1, (population[index] as number) + delta)));
            }
        });
        const cloneStates = new Map<number, EntityState>();
        for (const clone of clones) {
            cloneStates.set(Math.round(clone), "swapped");
        }
        yield emit(
            occupancy(cloneStates),
            `Clone the selected antibodies: ${clones.length} copies, more for higher affinity.`,
            4,
            { clones: clones.length },
        );

        const mutatedStates = new Map<number, EntityState>();
        let bestClone = clones[0] as number;
        for (const clone of clones) {
            if (objective(clone) < objective(bestClone)) {
                bestClone = clone;
            }
            mutatedStates.set(Math.round(clone), "swapped");
        }
        mutatedStates.set(Math.round(bestClone), "highlight");
        yield emit(
            occupancy(mutatedStates),
            `Mutate each clone; the strongest is at ${bestClone.toFixed(2)} with cost ${objective(bestClone).toFixed(3)}.`,
            5,
        );

        // Elitist replacement: keep the best of parents plus clones.
        const pool = [...population, ...clones];
        pool.sort((a, b) => objective(a) - objective(b));
        population = pool.slice(0, POPULATION);
        for (const position of population) {
            const value = objective(position);
            if (value < bestValue) {
                bestValue = value;
                bestPosition = position;
            }
        }
        yield emit(
            occupancy(new Map<number, EntityState>([[Math.round(bestPosition), "sorted"]])),
            `Replace the weakest antibodies; best cost is now ${bestValue.toFixed(3)}.`,
            6,
        );
    }

    yield emit(
        occupancy(),
        `Done: best cost ${bestValue.toFixed(3)} at position ${bestPosition.toFixed(2)}.`,
        7,
        {
            final: true,
        },
    );
}

/** The Clonal Selection module, registered with the engine. */
const module: AlgorithmModule = {
    id: "clonal-selection",
    name: "Clonal Selection Algorithm",
    category: "searching",
    complexity: { time: "O(generations · (population + clones))", space: "O(population + clones)" },
    defaultInput: { generations: 5, seed: 11235813 },
    visualType: "array",
    run,
    pseudocode: [
        "place N antibodies at random positions and set best",
        "repeat for a fixed number of generations:",
        "  affinity[i] ← objective(position[i])",
        "  select the K antibodies with the best affinity",
        "  clone each selected antibody, more clones for better affinity",
        "  mutate clones: the better the affinity, the smaller the step",
        "  replace the weakest antibodies with the best of parents and clones",
        "done: report the best position and cost",
    ],
    education: {
        intuition:
            "The immune system does not improve every cell equally; it multiplies the cells that recognize an invader and refines them by mutation. Clonal selection copies that behavior: good solutions get many offspring and small perturbations, poor ones get few offspring and large perturbations. Competition between parents and clones keeps only the best, so progress is monotone.",
        invariants: [
            "Every antibody stays inside [0, SIZE-1].",
            "Clone counts are non-increasing down the affinity ranking.",
            "The recorded best cost never increases from one generation to the next.",
        ],
        correctness:
            "Mutation is clamped to the domain, and the next population is the best N individuals of the union of parents and clones, so no individual can be worse than the best parent. Therefore the best objective is non-increasing across generations and bounded below by the global minimum, which proves termination with a valid reported value. The method is a heuristic: it converges to a good local optimum, not necessarily the global one.",
        complexityRationale:
            "Each generation scores the population in O(population), builds at most SELECTED · MAX_CLONES clones, and sorts the union in O((population + clones) log(population + clones)). Over generations this is O(generations · (population + clones)) up to the logarithmic sort factor, with linear storage.",
        uses: [
            "Continuous and combinatorial function optimization",
            "Anomaly detection and pattern recognition",
            "Intrusion detection in computer security",
            "Artificial immune system research",
        ],
        references: [
            "de Castro and Von Zuben, Learning and Optimization Using the Clonal Selection Principle, IEEE Transactions on Evolutionary Computation, 2002",
            "Burnet, The Clonal Selection Theory of Acquired Immunity, Cambridge University Press, 1959",
        ],
        workedExample:
            "With eight antibodies the top four are cloned three, three, two and one times. A clone of the best antibody takes a step of about 0.2, while a clone of the fourth takes a step near 2.4, so the strong solution is polished and the weak one is allowed to jump to another basin. Keeping the best eight of the twelve candidates never loses the incumbent.",
    },
};

export default module;
