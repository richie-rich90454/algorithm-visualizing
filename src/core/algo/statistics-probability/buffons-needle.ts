/**
 * buffons-needle.ts - Buffon's Needle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Drop needles of length L at random positions and orientations onto a floor
 * ruled with parallel lines a distance d apart. A needle crosses a line when
 * its center is close enough to the line and its angle is steep enough. The
 * crossing probability is 2L / (pi d), so counting crossings over many drops
 * estimates pi. The module keeps a running estimate and compares it with the
 * true value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(needles)
 *   Space: O(1) beyond the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show each needle's center distance, angle, and crossing threshold.
 *   - Crossing frames show the running count and the pi estimate.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface BuffonInput {
    needles?: number;
    length?: number;
    spacing?: number;
    seed?: number;
}

function makeRng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return (s + 0.5) / 4294967296;
    };
}

function bars(values: number[], labels: string[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${labels[index] ?? "value"} ${value.toFixed(4)}`,
        value,
        state: index === 0 ? ("highlight" as const) : ("visited" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BuffonInput | null) ?? {};
    const needles = Math.max(10, Math.min(5000, Math.floor(Number(task.needles ?? 200)) || 200));
    const spacing = typeof task.spacing === "number" && task.spacing > 0 ? task.spacing : 1;
    const length = Math.min(spacing, typeof task.length === "number" && task.length > 0 ? task.length : 1);
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 9)) || 9);
    const rng = makeRng(seed);

    let crossings = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars([spacing, length], ["line spacing", "needle length"]),
        edges: [],
        description: `Buffon's needle with spacing ${spacing} and length ${length}; the crossing probability is 2L/(pi d).`,
        codeLineNumber: 0,
        layout: "array",
        meta: { spacing, length, needles: 0, crossings: 0, piEstimate: 0 },
    };
    step += 1;

    for (let i = 0; i < needles; i += 1) {
        const centerY = (rng() * spacing) / 2;
        const theta = rng() * (Math.PI / 2);
        yield {
            stepNumber: step,
            entities: bars([centerY, theta], ["center distance", "angle"]),
            edges: [],
            description: `Needle ${i + 1}: center ${centerY.toFixed(4)} from the nearest line and angle ${theta.toFixed(4)} radians.`,
            codeLineNumber: 0,
            layout: "array",
            meta: { spacing, length, index: i, centerY, theta, crossings, piEstimate: crossings > 0 ? (2 * length * i) / (spacing * crossings) : 0 },
        };
        step += 1;

        const threshold = (length / 2) * Math.sin(theta);
        const hit = centerY <= threshold;
        yield {
            stepNumber: step,
            entities: bars([centerY, threshold], ["center distance", "half length sine"]),
            edges: [],
            description: hit
                ? `Crossing: center ${centerY.toFixed(4)} is within ${threshold.toFixed(4)} of the line.`
                : `No crossing: center ${centerY.toFixed(4)} exceeds ${threshold.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { spacing, length, index: i, centerY, theta, threshold, hit, crossings, piEstimate: crossings > 0 ? (2 * length * i) / (spacing * crossings) : 0 },
        };
        step += 1;

        if (hit) {
            crossings += 1;
            const piEstimate = (2 * length * (i + 1)) / (spacing * crossings);
            yield {
                stepNumber: step,
                entities: bars([crossings, piEstimate], ["crossings", "pi estimate"]),
                edges: [],
                description: `Counted crossing ${crossings}; the estimate of pi is now ${piEstimate.toFixed(5)}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { spacing, length, index: i, crossings, piEstimate },
            };
            step += 1;
        }

        if ((i + 1) % 10 === 0 && crossings > 0) {
            const piEstimate = (2 * length * (i + 1)) / (spacing * crossings);
            yield {
                stepNumber: step,
                entities: bars([piEstimate, (piEstimate - Math.PI) / Math.PI], ["pi estimate", "relative error"]),
                edges: [],
                description: `After ${i + 1} needles and ${crossings} crossings: pi is about ${piEstimate.toFixed(5)}, relative error ${(((piEstimate - Math.PI) / Math.PI) * 100).toFixed(2)}%.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { spacing, length, index: i, crossings, piEstimate },
            };
            step += 1;
        }
    }

    const piEstimate = crossings > 0 ? (2 * length * needles) / (spacing * crossings) : 0;
    yield {
        stepNumber: step,
        entities: bars([piEstimate, Math.abs(piEstimate - Math.PI)], ["pi estimate", "absolute error"]),
        edges: [],
        description: `Done after ${needles} needles and ${crossings} crossings: pi is estimated at ${piEstimate.toFixed(5)} with absolute error ${Math.abs(piEstimate - Math.PI).toFixed(5)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { spacing, length, needles, crossings, piEstimate, truePi: Math.PI, acceptance: crossings / needles },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A needle crosses a line only when it is both close to the line and tilted enough to reach it. The center distance is uniform between zero and half the spacing, and the angle is uniform, so the chance of a crossing is the average over angles of the fraction of centers that are close enough. That average evaluates to 2L/(pi d), which is why counting crossings estimates pi.",
        invariants: [
            "The center distance lies between zero and half the spacing.",
            "A needle crosses exactly when its center distance is at most half its length times the sine of its angle.",
            "The running estimate is 2L N / (d H) with N needles and H crossings.",
        ],
        correctness:
            "Condition on the angle theta. The center is uniform on [0, d/2], so the crossing probability given theta is (L/2) sin(theta) divided by d/2, which is (L/d) sin(theta). Averaging over theta uniform on [0, pi/2] gives (L/d)(2/pi) = 2L/(pi d). The indicator of a crossing is unbiased for that probability, so the count-based estimate converges to pi by the law of large numbers, and the test verifies the inline crossing test and the estimate from the recorded counts.",
        complexityRationale:
            "Each needle needs one position, one angle, and one comparison, so n needles cost O(n) time. The counters and the running estimate are constant memory, O(1).",
        uses: [
            "Classic demonstration of geometric probability and Monte Carlo estimation",
            "Teaching how a physical experiment can estimate a mathematical constant",
            "A sanity check for random number generators and simulation harnesses",
        ],
        references: [
            "Buffon, Essai d'arithmetique morale, 1777",
            "Laplace, Theorie analytique des probabilites, 1812",
        ],
        workedExample:
            "With length equal to spacing, the crossing probability is 2/pi, about 0.6366. Over 1000 needles expect about 637 crossings, and the estimate 2 times 1000 over 637 is about 3.14.",
    },
    id: "buffons-needle",
    name: "Buffon's Needle",
    category: "statistics-probability",
    complexity: { time: "O(needles)", space: "O(1)" },
    defaultInput: { needles: 200, length: 1, spacing: 1, seed: 9 },
    visualType: "array",
    run,
    pseudocode: [
        "place each needle center uniformly between two lines and its angle uniformly",
        "test whether the center distance is at most half the length times the sine of the angle",
        "count the needle as a crossing when the test succeeds",
        "estimate pi as two times the length times the number of needles over spacing times crossings",
        "done: report the estimate and its relative error",
    ],
};

export default module;
