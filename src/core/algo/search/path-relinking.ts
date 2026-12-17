/**
 * path-relinking.ts – Path Relinking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Path relinking explores the corridor between two good solutions. It starts
 * at one solution A and repeatedly applies the move that brings A one step
 * closer to a target solution B, choosing among all such moves the one with
 * the best objective. Every intermediate solution is a valid solution, so the
 * path yields a whole sequence of candidates and the best one is kept. The
 * idea comes from scatter search and tabu search, where it intensifies around
 * a pair of elite solutions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n² · steps) – at most n candidates, each costing O(n) to score
 *   Space: O(n) for the two tours and the best copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the current visit order; the bar at each position is a city.
 *   - Positions that still differ from the target are PINK (comparing).
 *   - The position under evaluation is YELLOW (pivot); the city just moved in
 *     is BLUE (swapped).
 *   - Matching positions are plain and the best tour is summarized in meta.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each swap fixes one position permanently, so the path has at most n-1
 *     moves and always ends exactly at the target.
 *   - The cost along the path is not monotone; the best intermediate tour can
 *     be better than both endpoints.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const CITIES: Array<[number, number]> = [
    [0, 0],
    [4, 1],
    [7, 4],
    [5, 8],
    [1, 7],
    [-3, 4],
    [-1, 1],
    [3, 4],
];

function distance(a: number, b: number): number {
    const [ax, ay] = CITIES[a] as [number, number];
    const [bx, by] = CITIES[b] as [number, number];
    return Math.hypot(ax - bx, ay - by);
}

function tourCost(tour: number[]): number {
    let total = 0;
    for (let index = 0; index < tour.length; index += 1) {
        total += distance(tour[index] as number, tour[(index + 1) % tour.length] as number);
    }
    return total;
}

/** Deterministic nearest-neighbor tour used as the target elite. */
function nearestNeighborTour(): number[] {
    const tour = [0];
    const unvisited = new Set([1, 2, 3, 4, 5, 6, 7]);
    while (unvisited.size > 0) {
        const last = tour[tour.length - 1] as number;
        let next = -1;
        let best = Number.POSITIVE_INFINITY;
        for (const city of unvisited) {
            const d = distance(last, city);
            if (d < best) {
                best = d;
                next = city;
            }
        }
        unvisited.delete(next);
        tour.push(next);
    }
    return tour;
}

function makeBars(order: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return order.map((city, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(city),
        value: city,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { position: index, city },
    }));
}

/**
 * The Path Relinking generator.
 *
 * @param input Optional `{ start, target }` tour permutations.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { start?: number[]; target?: number[] } | null) ?? {};
    const n = CITIES.length;
    const valid = (tour: number[] | undefined): tour is number[] =>
        Array.isArray(tour) &&
        tour.length === n &&
        new Set(tour).size === n &&
        tour.every((city) => city >= 0 && city < n);
    let current = valid(task.start)
        ? [...task.start]
        : Array.from({ length: n }, (_, index) => index);
    const target = valid(task.target) ? [...task.target] : nearestNeighborTour();

    let best = [...current];
    let bestCost = tourCost(current);
    let step = 0;

    const distanceToTarget = (): number =>
        current.filter((city, index) => city !== target[index]).length;

    const emit = (
        order: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(order, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { cost: tourCost(order), bestCost, distance: distanceToTarget(), ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(
        [...current],
        new Map(),
        `Start at tour A with cost ${tourCost(current).toFixed(3)}; the target tour B costs ${tourCost(target).toFixed(3)}.`,
        0,
        { target: target.join(",") },
    );

    let moves = 0;
    while (distanceToTarget() > 0) {
        yield emit(
            [...current],
            new Map(),
            `Path step ${moves + 1}: ${distanceToTarget()} positions still differ from the target.`,
            1,
            { mismatched: distanceToTarget() },
        );

        const mismatched = new Map<number, EntityState>();
        for (let position = 0; position < n; position += 1) {
            if (current[position] !== target[position]) {
                mismatched.set(position, "comparing");
            }
        }
        yield emit(
            [...current],
            mismatched,
            `Collect the ${mismatched.size} positions where the tour differs from the target.`,
            2,
            { mismatched: mismatched.size },
        );

        // Every mismatched position defines one swap that puts the target city there.
        let bestMoveCost = Number.POSITIVE_INFINITY;
        let bestMove: [number, number] = [0, 0];
        let bestMovePosition = -1;
        for (const position of mismatched.keys()) {
            const wanted = target[position] as number;
            const source = current.indexOf(wanted);
            const candidate = [...current];
            [candidate[position], candidate[source]] = [
                candidate[source] as number,
                candidate[position] as number,
            ];
            const cost = tourCost(candidate);
            if (cost < bestMoveCost) {
                bestMoveCost = cost;
                bestMove = [position, source];
                bestMovePosition = position;
            }
        }
        const probeStates = new Map<number, EntityState>(mismatched);
        probeStates.set(bestMovePosition, "pivot");
        yield emit(
            [...current],
            probeStates,
            `Evaluate every repair swap; the best puts city ${target[bestMovePosition]} at position ${bestMovePosition} for cost ${bestMoveCost.toFixed(3)}.`,
            3,
            { chosen: bestMovePosition },
        );

        const [position, source] = bestMove;
        [current[position], current[source]] = [
            current[source] as number,
            current[position] as number,
        ];
        moves += 1;
        yield emit(
            [...current],
            new Map<number, EntityState>([[position, "swapped"]]),
            `Apply the swap: city ${current[position]} now sits at position ${position}.`,
            4,
            { moves },
        );

        const cost = tourCost(current);
        const improved = cost < bestCost;
        if (improved) {
            best = [...current];
            bestCost = cost;
        }
        yield emit(
            [...current],
            improved ? new Map<number, EntityState>([[position, "sorted"]]) : new Map(),
            improved
                ? `New best along the path: ${bestCost.toFixed(3)}.`
                : `Best along the path stays at ${bestCost.toFixed(3)}.`,
            5,
            { improved },
        );
    }

    yield emit(
        [...best],
        new Map(),
        `Done: reached the target after ${moves} swaps; best tour along the path costs ${bestCost.toFixed(3)}.`,
        6,
        { final: true, moves },
    );
}

/** The Path Relinking module, registered with the engine. */
const module: AlgorithmModule = {
    id: "path-relinking",
    name: "Path Relinking",
    category: "searching",
    complexity: { time: "O(n² · steps)", space: "O(n)" },
    defaultInput: {},
    visualType: "array",
    run,
    pseudocode: [
        "given start tour A and target tour B, set best ← A",
        "while A ≠ B:",
        "  collect every position p where A[p] ≠ B[p]",
        "  evaluate the swap that places B[p] at p and keep the cheapest",
        "  apply the chosen swap to A",
        "  if cost(A) < cost(best): best ← A",
        "done: return best, the best tour seen along the path",
    ],
    education: {
        intuition:
            "Two good solutions may be far apart, but the sequence of solutions joining them can hide something better than either end. Path relinking walks from one elite toward the other, always taking the move that best repairs a mismatched position, and records the best solution it meets on the way. It turns a pair of solutions into an entire intensification trajectory.",
        invariants: [
            "A position that matches the target is never changed again.",
            "The number of positions differing from the target decreases by at least one per move.",
            "Every tour on the path is a permutation of all cities.",
        ],
        correctness:
            "When position p is mismatched, the swap exchanges it with the position holding B[p]. Afterward position p matches B. Any position that already matched B holds B[q] for q equal to that position; since B is a permutation it cannot also hold B[p] for p different from q, so the source position of the swap was not a matched one. The count of matched positions therefore strictly increases and the loop reaches A = B in at most n-1 moves. Each intermediate tour is feasible because a swap of two entries preserves the permutation, and the best tracker returns a tour no worse than the start.",
        complexityRationale:
            "There are at most n-1 moves. At each move there are at most n mismatched positions, and scoring one candidate tour costs O(n), so a move costs O(n²) and the whole path O(n² · steps). Storing the current tour, the target and the best copy costs O(n) space.",
        uses: [
            "Intensification inside scatter search and tabu search",
            "Combining solutions from different heuristics",
            "Recombining elite solutions in evolutionary algorithms",
            "Repairing a solution toward a known reference",
        ],
        references: [
            "Glover, Tabu Search and Adaptive Memory Programming, Kluwer, 1997",
            "Laguna and Martí, Scatter Search: Methodology and Implementations in C, Kluwer, 2003",
        ],
        workedExample:
            "Starting from the identity tour and relinking toward a nearest-neighbor tour, the first swap fixes the city that is cheapest to place correctly. The path length is at most seven swaps, and the best intermediate tour is often shorter than both endpoints because each swap is scored globally.",
    },
};

export default module;
