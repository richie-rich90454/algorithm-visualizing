/**
 * chaos-game-sierpinski.ts – The chaos game on a triangle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Start at one corner of a triangle. Repeatedly pick a corner at random and
 * jump halfway from the current point to it. Although each jump is random,
 * the visited points converge to the Sierpinski triangle: the union of three
 * half-size copies of itself. It is the classic demonstration that a simple
 * random process can have a fractal attractor.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one jump per step
 *   Space: O(n) to keep the visited points for the drawing
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Triangle corners are GRAY nodes (unvisited).
 *   - The chosen corner is YELLOW (comparing).
 *   - The current point is BLUE (active); recorded points are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every point lies inside the triangle, since it is a midpoint.
 *   - The sequence is fully determined by the pseudo-random seed.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const VERTICES: Pt[] = [
    [0, 0],
    [8, 0],
    [4, 4 * Math.sqrt(3)],
];

const ITERATIONS = 60;

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { iterations?: number; seed?: number } | null) ?? {};
    const iterations = Math.max(1, Math.min(300, Math.floor(task.iterations ?? ITERATIONS)));
    const seed = Math.floor(task.seed ?? 12345);
    const rand = lcg(seed);

    const points: Pt[] = [];
    let current: Pt = [...(VERTICES[0] ?? [0, 0])] as Pt;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        chosen: number,
        extra: Record<string, number | number[] | string> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = VERTICES.map((p, index) => ({
            id: `v-${index}`,
            type: "node" as const,
            label: String(index),
            value: p,
            state: index === chosen ? "comparing" : "unvisited",
            x: p[0] * 40,
            y: -p[1] * 40,
            width: 0,
            height: 0,
            metadata: { index, x: p[0], y: p[1] },
        }));
        points.forEach((p, index) => {
            entities.push({
                id: `g-${index}`,
                type: "node" as const,
                label: "",
                value: p,
                state: "sorted",
                x: p[0] * 40,
                y: -p[1] * 40,
                width: 0,
                height: 0,
                metadata: { index, x: p[0], y: p[1] },
            });
        });
        entities.push({
            id: "current",
            type: "node" as const,
            label: "p",
            value: current,
            state: "active",
            x: current[0] * 40,
            y: -current[1] * 40,
            width: 0,
            height: 0,
            metadata: { x: current[0], y: current[1] },
        });
        const edges: VisualEdge[] =
            chosen >= 0
                ? [
                      {
                          id: "jump",
                          sourceId: "current",
                          targetId: `v-${chosen}`,
                          label: "",
                          state: "path",
                          directed: false,
                      },
                  ]
                : [];
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                step: points.length,
                chosen,
                current: [current[0], current[1]],
                points: points.flatMap((p) => [p[0], p[1]]),
                ...extra,
            },
        };
    };

    yield frame(0, "Fix the three corners of an equilateral triangle.", -1);
    step += 1;

    yield frame(1, "Start the walk at corner 0.", 0);
    step += 1;

    for (let i = 0; i < iterations; i += 1) {
        const chosen = Math.min(2, Math.floor(rand() * 3));
        yield frame(2, `Step ${i}: picked corner ${chosen} at random.`, chosen);
        step += 1;

        const target = VERTICES[chosen] ?? [0, 0];
        current = [(current[0] + target[0]) / 2, (current[1] + target[1]) / 2];
        yield frame(3, `Moved halfway toward corner ${chosen}.`, chosen);
        step += 1;

        points.push([...current] as Pt);
        yield frame(4, `Recorded point ${points.length}.`, chosen);
        step += 1;
    }

    yield frame(5, `Finished ${iterations} jumps: ${points.length} points recorded.`, -1);
    step += 1;

    yield frame(6, "Done: the points trace the Sierpinski triangle.", -1, { finished: 1 });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The chaos game is a midpoint rule. Pick a triangle corner, move halfway to it, and repeat with a fresh random corner. Points never land in the central hole because a midpoint of two points in the gasket stays in the gasket. The result is a random walk whose long-run picture is exactly the Sierpinski triangle.",
        invariants: [
            "Every new point is the midpoint of the previous point and a corner, so it stays in the triangle.",
            "Once inside the Sierpinski gasket, a point can never leave it.",
            "The sequence is reproducible from the seed because the generator is deterministic."
        ],
        correctness:
            "The three corners map the triangle onto three half-size copies of itself, one per corner, and the Sierpinski gasket is the unique compact set equal to the union of those copies. The midpoint step applies one of these three contractions. The random orbit converges to that invariant set with probability one, so the recorded points approximate the gasket; the drawing is exactly the orbit produced by the seeded generator.",
        complexityRationale:
            "Each jump does a constant amount of arithmetic, so n jumps cost O(n) time. Keeping the visited points for the drawing uses O(n) space. The frames are bounded by a constant number of jumps per step.",
        uses: [
            "Demonstrating iterated function systems and attractors",
            "Generating decorative fractal point clouds",
            "Teaching why randomness and determinism can coexist"
        ],
        references: [
            "Barnsley, Fractals Everywhere, 1988",
            "Peitgen, Jürgens, and Saupe, Chaos and Fractals, 1992"
        ],
        workedExample:
            "Starting at (0,0) with corners (0,0), (8,0), and (4,6.93), a jump toward (8,0) lands at (4,0). A following jump toward (4,6.93) lands at (4,3.46). The central hole around (4,2.31) is never visited because reaching it would require two midpoints that both leave the gasket, which the contraction rules forbid."
    },

    id: "chaos-game-sierpinski",
    name: "Chaos Game (Sierpinski)",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { iterations: ITERATIONS, seed: 12345 },
    visualType: "graph",
    run,
    pseudocode: [
        "fix the three vertices of the triangle",
        "start the walk at one vertex",
        "pick a vertex at random",
        "move halfway from the current point to that vertex",
        "record the new point",
        "repeat for the chosen number of steps",
        "done: the points trace the Sierpinski triangle",
    ],
};

export default module;
