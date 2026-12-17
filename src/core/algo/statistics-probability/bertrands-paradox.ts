/**
 * bertrands-paradox.ts - Bertrand's Paradox
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pick a random chord of a circle: what is the chance that it is longer than
 * the side of the inscribed equilateral triangle? The surprising answer is
 * that the question is ambiguous. Choosing two random endpoints gives one
 * third, choosing a random point on a radius gives one half, and choosing a
 * random midpoint in the disk gives one quarter. Each rule is a different
 * notion of "random chord", and all three are defensible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(samples) for the three simulations
 *   Space: O(1) beyond the frame stream
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A chord is drawn as two circle endpoints and its midpoint, connected by
 *     an edge.
 *   - The center is always shown; long chords switch to a sorted state.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface BertrandInput {
    samples?: number;
    seed?: number;
}

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

const METHODS = ["endpoints", "radial", "midpoint"] as const;
type Method = (typeof METHODS)[number];

/** Build the scene: center node plus an optional chord. */
function makeScene(
    a: number[] | null,
    b: number[] | null,
    mid: number[] | null,
    long: boolean | null,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = [
        {
            id: "center",
            type: "node",
            label: "O",
            value: [0, 0],
            state: "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "center" },
        },
    ];
    const edges: VisualEdge[] = [];
    if (a && b && mid) {
        const state: EntityState = long === null ? "active" : long ? "sorted" : "idle";
        entities.push(
            {
                id: "chord-a",
                type: "node",
                label: "A",
                value: a,
                state,
                x: a[0] ?? 0,
                y: a[1] ?? 0,
                width: 0,
                height: 0,
                metadata: { kind: "endpoint" },
            },
            {
                id: "chord-b",
                type: "node",
                label: "B",
                value: b,
                state,
                x: b[0] ?? 0,
                y: b[1] ?? 0,
                width: 0,
                height: 0,
                metadata: { kind: "endpoint" },
            },
            {
                id: "chord-mid",
                type: "node",
                label: "M",
                value: mid,
                state: long === null ? "comparing" : long ? "sorted" : "highlight",
                x: mid[0] ?? 0,
                y: mid[1] ?? 0,
                width: 0,
                height: 0,
                metadata: { kind: "midpoint" },
            },
        );
        edges.push({
            id: "chord",
            sourceId: "chord-a",
            targetId: "chord-b",
            label: long === null ? "" : long ? "long" : "short",
            state: long === null ? "path" : long ? "sorted" : "idle",
            directed: false,
        });
    }
    return { entities, edges };
}

/** Endpoints of the chord with a given midpoint distance and angle. */
function chordFromMidpoint(r: number, theta: number): { a: number[]; b: number[]; mid: number[] } {
    const half = Math.sqrt(Math.max(0, 1 - r * r));
    const mid = [r * Math.cos(theta), r * Math.sin(theta)];
    const perp = [-Math.sin(theta), Math.cos(theta)];
    return {
        a: [mid[0]! + half * perp[0]!, mid[1]! + half * perp[1]!],
        b: [mid[0]! - half * perp[0]!, mid[1]! - half * perp[1]!],
        mid,
    };
}

/** The Bertrand paradox generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BertrandInput | null) ?? {};
    // shortcut: cap sampled chords so a huge count cannot run forever
    const samples = Number.isFinite(task.samples)
        ? Math.floor(Math.min(10000, Math.max(1, Number(task.samples))))
        : 40;
    const seed = typeof task.seed === "number" ? task.seed : 5;
    const rng = makeRng(seed);
    const threshold = Math.sqrt(3);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeScene(null, null, null, null).entities,
        edges: [],
        description: `Fix the unit circle and count a chord as long when it beats the side length ${threshold.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { threshold, samples },
    };
    step += 1;

    const estimates: Array<{ method: Method; estimate: number; long: number; total: number }> = [];

    for (const method of METHODS) {
        yield {
            stepNumber: step,
            entities: makeScene(null, null, null, null).entities,
            edges: [],
            description: `Sampling rule "${method}": ${
                method === "endpoints"
                    ? "two uniform endpoints"
                    : method === "radial"
                      ? "a uniform point on a random radius"
                      : "a uniform midpoint in the disk"
            }.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { method },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeScene(null, null, null, null).entities,
            edges: [],
            description: `Draw ${samples} chords with this rule.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { method, samples },
        };
        step += 1;

        let long = 0;
        for (let s = 0; s < samples; s += 1) {
            let a: number[];
            let b: number[];
            let mid: number[];
            if (method === "endpoints") {
                const t1 = rng() * Math.PI * 2;
                const t2 = rng() * Math.PI * 2;
                a = [Math.cos(t1), Math.sin(t1)];
                b = [Math.cos(t2), Math.sin(t2)];
                mid = [(a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2];
            } else {
                const theta = rng() * Math.PI * 2;
                const r = method === "radial" ? rng() : Math.sqrt(rng());
                const chord = chordFromMidpoint(r, theta);
                a = chord.a;
                b = chord.b;
                mid = chord.mid;
            }
            const r = Math.hypot(mid[0]!, mid[1]!);
            const length = 2 * Math.sqrt(Math.max(0, 1 - r * r));
            const isLong = length > threshold - 1e-12;

            if (isLong) long += 1;
            // shortcut: draw at most 500 chord frames per rule; the estimate uses every sample
            if (s < 500) {
                const scene = makeScene(a, b, mid, null);
                yield {
                    stepNumber: step,
                    entities: scene.entities,
                    edges: scene.edges,
                    description: `Chord with midpoint distance ${r.toFixed(3)} has length ${length.toFixed(3)}.`,
                    codeLineNumber: 3,
                    layout: "point",
                    meta: { method, sample: s + 1, r, length },
                };
                step += 1;

                const marked = makeScene(a, b, mid, isLong);
                yield {
                    stepNumber: step,
                    entities: marked.entities,
                    edges: marked.edges,
                    description: `${isLong ? "Long" : "Short"}: ${long} of ${s + 1} chords so far.`,
                    codeLineNumber: 4,
                    layout: "point",
                    meta: { method, sample: s + 1, r, length, isLong, long, total: s + 1 },
                };
                step += 1;
            }
        }

        const estimate = long / samples;
        estimates.push({ method, estimate, long, total: samples });
        yield {
            stepNumber: step,
            entities: makeScene(null, null, null, null).entities,
            edges: [],
            description: `Rule "${method}" estimates ${estimate.toFixed(4)} from ${long} long chords.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { method, estimate, long, total: samples },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeScene(null, null, null, null).entities,
        edges: [],
        description: `Finished: ${estimates.map((e) => `${e.method} ${e.estimate.toFixed(3)}`).join(", ")}; the three rules disagree.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { estimates, samples, seed },
    };
}

/** The Bertrand paradox module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The phrase 'a random chord' hides a choice. Picking two endpoints uniformly is not the same as picking a random point on a radius, and neither is the same as picking a random midpoint in the disk. Each choice induces a different distribution on the distance from the center, and that distance decides the chord length.",
        invariants: [
            "A chord has length 2 times the square root of one minus the squared midpoint distance.",
            "It is longer than the inscribed triangle side exactly when its midpoint lies within radius one half.",
            "Every sampling rule produces midpoints inside the unit disk.",
        ],
        correctness:
            "For random endpoints the midpoint angle is uniform and its distance is the absolute cosine of half the angular gap, which exceeds one half with probability one third. A uniform point on a radius gives a midpoint distance uniform on the unit interval, so it exceeds one half with probability one half. A uniform midpoint in the disk has squared radius uniform, so it exceeds one half with probability one quarter. Direct enumeration of the simulated chords confirms each fraction.",
        complexityRationale:
            "Each sample draws a constant number of uniforms and evaluates a constant number of trigonometric functions, so the cost is linear in the number of samples and no storage grows with it.",
        uses: [
            "Teaching why probability spaces must be specified precisely",
            "Testing intuition about geometric probability",
            "Illustrating sampling bias in geometric data",
        ],
        references: [
            "Bertrand, Calcul des probabilites, 1889",
            "Jaynes, The Well-Posed Problem, 1973",
        ],
        workedExample:
            "Draw two endpoints at angles 0 and 120 degrees. The midpoint sits at distance one half from the center, so the chord length is the square root of three, exactly the triangle side. Endpoints closer together push the midpoint outward and shorten the chord.",
    },
    id: "bertrands-paradox",
    name: "Bertrand's Paradox",
    category: "statistics-probability",
    complexity: { time: "O(samples)", space: "O(1)" },
    defaultInput: { samples: 40, seed: 5 },
    visualType: "point",
    run,
    pseudocode: [
        "fix the unit circle and the long-chord threshold of sqrt(3)",
        "for each sampling rule among endpoints, radial point, and midpoint",
        "  for each of many samples",
        "    draw the chord by the rule and find its midpoint",
        "    mark it long when the midpoint lies within radius one half",
        "  estimate the probability as the long fraction",
        "done: report the three estimates",
    ],
};

export default module;
