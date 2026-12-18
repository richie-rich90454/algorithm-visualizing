/**
 * eden-growth-cluster.ts - Eden growth model on a square lattice.
 *
 * A cluster starts from one seed cell. At every step one uniformly random cell
 * on the cluster boundary is chosen and attached. The boundary is maintained
 * incrementally: attaching a cell removes it and inserts its empty neighbors.
 * The cluster is always connected and grows by exactly one cell per step, which
 * makes it a simple model of compact tumor-like or bacterial growth.
 *
 * Time: O(steps) expected with a hash set for membership.
 * Space: O(steps) for the cluster and its boundary.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Cell = [number, number];

/** Small deterministic PRNG (mulberry32) so every run is reproducible. */
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const NEIGHBORS: Cell[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];

const module: AlgorithmModule = {
    id: "eden-growth-cluster",
    name: "Eden Growth Cluster",
    category: "geometry",
    complexity: { time: "O(steps) expected", space: "O(steps)" },
    defaultInput: { steps: 60, seed: 12345 },
    visualType: "grid",
    run: function* run(input: unknown): Generator<VisualFrame, void, unknown> {
        const task = (input as { steps?: number; seed?: number } | null) ?? {};
        const steps = Number.isFinite(task.steps)
            ? Math.max(0, Math.min(220, Math.floor(Number(task.steps))))
            : 60;
        const seed = Number.isFinite(task.seed) ? Math.floor(Number(task.seed)) : 12345;
        const random = mulberry32(seed);

        const cluster = new Set<string>();
        const boundary = new Map<string, Cell>();
        const key = ([r, c]: Cell): string => `${r},${c}`;
        const addBoundary = ([r, c]: Cell): void => {
            const k = `${r},${c}`;
            if (!cluster.has(k) && !boundary.has(k)) boundary.set(k, [r, c]);
        };

        const origin: Cell = [0, 0];
        cluster.add(key(origin));
        for (const [dr, dc] of NEIGHBORS) addBoundary([origin[0] + dr, origin[1] + dc]);

        let step = 0;
        const frame = (newest: Cell | null, description: string, line: number): VisualFrame => {
            const cells = [...cluster].map((k) => k.split(",").map(Number) as Cell);
            let minR = Infinity;
            let maxR = -Infinity;
            let minC = Infinity;
            let maxC = -Infinity;
            for (const [r, c] of cells) {
                minR = Math.min(minR, r);
                maxR = Math.max(maxR, r);
                minC = Math.min(minC, c);
                maxC = Math.max(maxC, c);
            }
            const entities: VisualEntity[] = [];
            for (const [r, c] of cells) {
                const isNew = newest !== null && r === newest[0] && c === newest[1];
                const state: EntityState = isNew ? "active" : "sorted";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: "",
                    value: 1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r - minR, col: c - minC, cellRow: r, cellCol: c },
                });
            }
            for (const [r, c] of boundary.values()) {
                entities.push({
                    id: `front-${r}-${c}`,
                    type: "cell" as const,
                    label: "",
                    value: 0,
                    state: "highlight" as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: r - minR,
                        col: c - minC,
                        cellRow: r,
                        cellCol: c,
                        boundary: true,
                    },
                });
            }
            return {
                stepNumber: step++,
                entities,
                edges: [],
                description,
                codeLineNumber: line,
                layout: "grid",
                meta: {
                    seed,
                    steps,
                    size: cluster.size,
                    boundarySize: boundary.size,
                    rows: maxR - minR + 1,
                    cols: maxC - minC + 1,
                },
            };
        };

        yield frame(null, `Seed the cluster at (0, 0) and list its four empty neighbors.`, 0);
        for (let s = 0; s < steps; s += 1) {
            const keys = [...boundary.keys()];
            if (keys.length === 0) break;
            yield frame(
                null,
                `Iteration ${s + 1}: continue until the requested size is reached.`,
                1,
            );
            const pick = keys[Math.floor(random() * keys.length)]!;
            const chosen = boundary.get(pick)!;
            yield frame(
                null,
                `Step ${s + 1}: choose a boundary cell with the seeded generator.`,
                2,
            );

            cluster.add(pick);
            boundary.delete(pick);
            yield frame(chosen, `Attach (${chosen[0]}, ${chosen[1]}) to the cluster.`, 3);
            yield frame(chosen, `Remove (${chosen[0]}, ${chosen[1]}) from the boundary.`, 3);

            let added = 0;
            for (const [dr, dc] of NEIGHBORS) {
                const before = boundary.size;
                addBoundary([chosen[0] + dr, chosen[1] + dc]);
                if (boundary.size > before) added += 1;
            }
            yield frame(
                chosen,
                `Insert ${added} empty neighbor(s); the cluster now has ${cluster.size} cells.`,
                4,
            );
        }
        yield frame(null, `Done: ${cluster.size} connected cells grown one at a time.`, 5);
    },
    pseudocode: [
        "start with one seed cell and put its empty neighbors in the boundary",
        "repeat until the cluster has the requested size",
        "choose a boundary cell with the seeded random generator",
        "add the chosen cell to the cluster and take it out of the boundary",
        "insert its empty neighbors that are not already in the boundary",
        "done: the cluster is connected and holds one more cell per step",
    ],
    education: {
        intuition:
            "Growth happens only at the edge of the cluster, and every edge cell is equally likely to be chosen. New cells therefore fill the boundary roughly evenly, producing a compact blob instead of a thin tendril. The incremental boundary set is the whole trick: there is no need to rescan the grid after each attachment.",
        invariants: [
            "The cluster is 4-connected and contains the seed.",
            "The boundary holds exactly the empty cells adjacent to the cluster.",
            "After s steps the cluster has s + 1 cells.",
        ],
        correctness:
            "Initially the cluster is a single cell and the boundary is exactly its empty neighbors. Attaching a boundary cell keeps connectivity because that cell touches the cluster, and removing it from the boundary and inserting its empty neighbors keeps the boundary description exact. Induction on the step count gives the stated invariants.",
        complexityRationale:
            "Each step performs a constant number of hash-set operations plus four neighbor checks, so the expected time is linear in the number of steps. The cluster and boundary together hold O(steps) cells.",
        uses: [
            "Modeling compact bacterial colonies and tumor growth",
            "Generating organic blob shapes for games and art",
            "Benchmarking lattice growth simulations",
        ],
        references: [
            "Eden, A two-dimensional growth process, Proceedings of the Fourth Berkeley Symposium, 1961",
            "Barabasi and Stanley, Fractal Concepts in Surface Growth, Cambridge University Press",
        ],
        workedExample:
            "With seed 12345 and 4 steps, the cluster ends as (0,0), (0,-1), (-1,0), (-1,-1), (-2,-1). Every added cell touches the earlier cluster, and the boundary always lists the empty cells just outside it.",
    },
};

export default module;
