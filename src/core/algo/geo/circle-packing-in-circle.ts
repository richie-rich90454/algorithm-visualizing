/**
 * circle-packing-in-circle.ts – Greedy circle packing in a circle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Place circles one at a time inside a circular container. A candidate center
 * is sampled uniformly in the disk, then its radius is the largest that fits:
 * it is limited by the container wall and by every circle already placed. If
 * that radius clears a minimum, the circle is kept; otherwise the candidate is
 * thrown away. This is the classic rejection-sampling packer used to seed
 * stippling, foam, and decorative layouts.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(attempts · placed) – each candidate checks every placed circle
 *   Space: O(placed)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Placed circles are GREEN nodes (sorted).
 *   - The candidate center is YELLOW (comparing).
 *   - The container boundary is a GRAY node (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every kept circle lies inside the container.
 *   - No two kept circles overlap.
 *   - The result is fully determined by the seed.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

interface Circle {
    x: number;
    y: number;
    r: number;
}

const CONTAINER_RADIUS = 10;
const MIN_RADIUS = 0.4;
const TARGET = 24;
const SEED = 12345;

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { radius?: number; minRadius?: number; target?: number; seed?: number } | null) ??
        {};
    const radius = Math.max(1, task.radius ?? CONTAINER_RADIUS);
    const minRadius = Math.max(0.01, task.minRadius ?? MIN_RADIUS);
    const target = Math.max(1, Math.min(200, Math.floor(task.target ?? TARGET)));
    const rand = lcg(Math.floor(task.seed ?? SEED));

    const placed: Circle[] = [];
    let candidate: Pt | null = null;
    let candidateRadius = 0;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, number | number[] | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [
            {
                id: "container",
                type: "node" as const,
                label: `R=${radius}`,
                value: [0, 0],
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { radius },
            },
        ];
        placed.forEach((c, index) => {
            entities.push({
                id: `c-${index}`,
                type: "node" as const,
                label: c.r.toFixed(2),
                value: [c.x, c.y],
                state: "sorted",
                x: c.x * 20,
                y: -c.y * 20,
                width: 0,
                height: 0,
                metadata: { index, x: c.x, y: c.y, radius: c.r },
            });
        });
        if (candidate) {
            entities.push({
                id: "candidate",
                type: "node" as const,
                label: candidateRadius.toFixed(2),
                value: candidate,
                state: "comparing",
                x: candidate[0] * 20,
                y: -candidate[1] * 20,
                width: 0,
                height: 0,
                metadata: { x: candidate[0], y: candidate[1], radius: candidateRadius },
            });
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                placed: placed.length,
                circles: placed.map((c) => [c.x, c.y, c.r]),
                candidateRadius,
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Container radius ${radius}, minimum circle radius ${minRadius}, target ${target}.`,
    );
    step += 1;

    let attempts = 0;
    let rejectedOnce = false;
    const maxAttempts = 20000;
    while (placed.length < target && attempts < maxAttempts) {
        attempts += 1;

        // Uniform sample in the disk by rejection.
        let x = 0;
        let y = 0;
        for (let guard = 0; guard < 1000; guard += 1) {
            x = (rand() * 2 - 1) * radius;
            y = (rand() * 2 - 1) * radius;
            if (x * x + y * y <= radius * radius) break;
        }
        candidate = [x, y];
        const detail = attempts <= 60 || attempts % 25 === 0;

        if (detail) {
            yield frame(
                1,
                `Attempt ${attempts}: sampled candidate center (${x.toFixed(2)}, ${y.toFixed(2)}).`,
            );
            step += 1;
        }

        let fit = radius - Math.hypot(x, y);
        if (detail) {
            yield frame(2, `The container wall allows radius ${fit.toFixed(3)}.`, {
                attempt: attempts,
            });
            step += 1;
        }

        for (const c of placed) {
            fit = Math.min(fit, Math.hypot(x - c.x, y - c.y) - c.r);
        }
        candidateRadius = Math.max(0, fit);
        if (detail) {
            yield frame(
                3,
                `After clearing ${placed.length} circles the radius is ${candidateRadius.toFixed(3)}.`,
                {
                    attempt: attempts,
                },
            );
            step += 1;
        }

        if (candidateRadius >= minRadius) {
            placed.push({ x, y, r: candidateRadius });
            yield frame(
                4,
                `Kept circle ${placed.length} with radius ${candidateRadius.toFixed(3)}.`,
                {
                    attempt: attempts,
                },
            );
            step += 1;
        } else if (detail || !rejectedOnce) {
            rejectedOnce = true;
            yield frame(
                4,
                `Discarded the candidate: ${candidateRadius.toFixed(3)} is below the minimum.`,
                {
                    attempt: attempts,
                },
            );
            step += 1;
        }
    }

    yield frame(5, `Finished after ${attempts} attempts with ${placed.length} circles.`, {
        attempts,
    });
    step += 1;

    yield frame(6, "Done: the circles are disjoint and inside the container.", {
        attempts,
        finished: true,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Grow circles greedily. Throw a dart into the container, find the biggest circle centered there that still fits, and keep it if it is big enough. Small gaps fill in over time, and the result looks like foam. Because the radius is always the largest that fits, kept circles touch the wall, another circle, or both.",
        invariants: [
            "Every kept circle is inside the container.",
            "No two kept circles overlap, since each new radius is at most the gap to every existing circle.",
            "The sequence of candidates is reproducible from the seed.",
        ],
        correctness:
            "For a candidate center, the largest inscribed circle is bounded by the container wall, giving radius R - |p|, and by each placed circle, giving radius |p - c| - r_c. Taking the minimum over all constraints yields exactly the maximal radius. Accepting only when that radius reaches the minimum guarantees that every kept circle satisfies all constraints, so the final set is disjoint and contained.",
        complexityRationale:
            "Each attempt computes a distance to the wall and to every placed circle, so an attempt costs O(placed). Over A attempts the total is O(A · placed) time. The placed circles need O(placed) space, and the frames store a copy of them.",
        uses: [
            "Seeding stippling and blue-noise-like point sets",
            "Generating foam, pebble, and bubble textures",
            "Space-filling tests for packing heuristics",
        ],
        references: [
            "Graham and Lubachevsky, Repeated Patterns of Dense Packings of Equal Disks in a Square, 1996",
            "Secord, Weighted Voronoi Stippling, NPAR 2002",
        ],
        workedExample:
            "In a container of radius 10, a candidate at distance 3 from the center may have radius at most 7. If an existing circle of radius 2 sits 4 units away, the gap is 4 - 2 = 2, so the candidate radius drops to 2. It is kept because 2 exceeds the minimum of 0.4.",
    },

    id: "circle-packing-in-circle",
    name: "Circle Packing in a Circle",
    category: "geometry",
    complexity: { time: "O(attempts · placed)", space: "O(placed)" },
    defaultInput: { radius: CONTAINER_RADIUS, minRadius: MIN_RADIUS, target: TARGET, seed: SEED },
    visualType: "graph",
    run,
    pseudocode: [
        "fix the container circle and a minimum radius",
        "sample a candidate center uniformly inside the container",
        "shrink its radius until it fits the container boundary",
        "shrink it further until it clears every placed circle",
        "if the radius is at least the minimum, keep the circle; otherwise discard it",
        "repeat until the requested number of circles is placed",
        "done: the circles are disjoint and inside the container",
    ],
};

export default module;
