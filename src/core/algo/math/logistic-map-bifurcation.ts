/**
 * logistic-map-bifurcation.ts – Logistic Map Bifurcation Diagram
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The logistic map x ← r x (1 − x) turns a growth rate r into a dynamical
 * system. For small r the orbit settles on a fixed point, then doubles to a
 * 2-cycle, a 4-cycle, and eventually becomes chaotic, with periodic windows
 * hidden inside. Sweeping r and plotting the visited x values after a
 * transient produces the famous bifurcation diagram.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(samples · (transient + iterations))
 *   Space: O(samples · buckets)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is one sampled r and each column is an x bucket.
 *   - Visited buckets are BLUE (active); the current row is YELLOW (comparing).
 *   - The settled attractor is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - For 1 < r < 3 the fixed point 1 − 1/r is attracting.
 *   - Period doubling accumulates near r ≈ 3.56995.
 *   - The map is chaotic on a set of positive measure for r = 4.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of x buckets across the unit interval. */
const BUCKETS = 50;

/**
 * The bifurcation-diagram generator.
 *
 * @param input `{ rMin, rMax, samples, iterations, transient, x0 }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rMin?: number; rMax?: number; samples?: number; iterations?: number; transient?: number; x0?: number } | null) ?? {};
    const clamp = (value: unknown, low: number, high: number, fallback: number): number =>
        typeof value === "number" && Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : fallback;
    const rMin = clamp(task.rMin, 0, 4, 2.5);
    const rMax = Math.max(rMin, clamp(task.rMax, 0, 4, 4));
    const samples = Math.max(1, Math.min(120, Number.isInteger(task.samples) ? (task.samples as number) : 40));
    const iterations = Math.max(10, Math.min(1000, Number.isInteger(task.iterations) ? (task.iterations as number) : 200));
    const transient = Math.max(0, Math.min(1000, Number.isInteger(task.transient) ? (task.transient as number) : 100));
    const x0 = clamp(task.x0, 0.001, 0.999, 0.3);

    const rows: number[][] = [];
    let step = 0;

    const frame = (description: string, line: number, currentRow: number, extra: Record<string, number | string | boolean> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        rows.forEach((buckets, row) => {
            buckets.forEach((col) => {
                const state: EntityState = row === currentRow ? "comparing" : "active";
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label: "",
                    value: 1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                samples,
                rMin,
                rMax,
                buckets: BUCKETS,
                rowsDrawn: rows.length,
                ...extra,
            },
        };
    };

    yield frame("Choose a range of r values and an x window inside (0, 1).", 0, -1);
    step += 1;

    for (let sample = 0; sample < samples; sample += 1) {
        const r = samples === 1 ? rMin : rMin + ((rMax - rMin) * sample) / (samples - 1);
        let x = x0;
        yield frame(`Sample r = ${r.toFixed(5)}.`, 1, sample, { r: Number(r.toFixed(6)) });
        step += 1;

        x = r * x * (1 - x);
        yield frame(`Iterate x ← ${r.toFixed(5)} x (1 − x).`, 2, sample, { r: Number(r.toFixed(6)), x: Number(x.toFixed(6)) });
        step += 1;

        for (let i = 0; i < transient; i += 1) x = r * x * (1 - x);
        yield frame(`After ${transient} transient step(s) the orbit is near x = ${x.toFixed(6)}.`, 3, sample, { r: Number(r.toFixed(6)), x: Number(x.toFixed(6)) });
        step += 1;

        const seen = new Set<number>();
        const attractor: number[] = [];
        for (let i = 0; i < iterations; i += 1) {
            x = r * x * (1 - x);
            const rounded = Math.round(x * 1e6) / 1e6;
            if (!seen.has(rounded) && attractor.length < 64) {
                seen.add(rounded);
                attractor.push(rounded);
            }
        }
        attractor.sort((a, b) => a - b);
        yield frame(`Recorded ${attractor.length} distinct value(s) on this attractor.`, 4, sample, {
            r: Number(r.toFixed(6)),
            attractor: attractor.slice(),
        });
        step += 1;

        const buckets = [...new Set(attractor.map((value) => Math.max(0, Math.min(BUCKETS - 1, Math.floor(value * BUCKETS)))))].sort((a, b) => a - b);
        rows.push(buckets);
        yield frame(`Mark ${buckets.length} bucket(s) in row ${sample}.`, 5, sample, {
            r: Number(r.toFixed(6)),
            attractor: attractor.slice(),
            buckets: buckets.slice(),
        });
        step += 1;
    }

    yield frame(`Done: ${rows.length} row(s) drawn.`, 6, -1, { complete: true });
}

/** The Logistic Map Bifurcation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Feed a number back into r x (1 − x) and watch where it goes. Below r = 1 everything dies to zero, between 1 and 3 it settles on one value, and beyond 3 the single value splits into two, then four, then a cloud. The diagram is simply the set of places the orbit visits, drawn once per r.",
        invariants: [
            "Every orbit stays inside [0, 1] for r in [0, 4] and x in [0, 1].",
            "A fixed point satisfies x = r x (1 − x), so x = 0 or x = 1 − 1/r.",
            "The transient is discarded before values are recorded.",
        ],
        correctness:
            "Iterating the map is a deterministic function, so the recorded set is exactly the post-transient orbit, up to the six-decimal bucketing used for display. The visible split points are where the derivative at the fixed point, 2 − r, leaves the interval (−1, 1), which happens at r = 1 and r = 3; each further period doubling repeats the same stability test on the composed map.",
        complexityRationale:
            "Each sampled r performs transient plus iterations updates, and each update is constant work. Plotting touches at most one cell per bucket per row, so the space is samples times buckets.",
        uses: [
            "Teaching chaos and period doubling",
            "Modeling population dynamics with a carrying capacity",
            "Generating natural-looking textures and random bits",
        ],
        references: [
            "May, Simple Mathematical Models with Very Complicated Dynamics, Nature, 1976",
            "Feigenbaum, Quantitative Universality for a Class of Nonlinear Transformations, 1978",
            "Strogatz, Nonlinear Dynamics and Chaos",
        ],
        workedExample:
            "At r = 2.5 the fixed point is 1 − 1/2.5 = 0.6, so the post-transient orbit stays at 0.6. At r = 3.2 the fixed point is unstable and the orbit alternates between approximately 0.513 and 0.799, a 2-cycle.",
    },
    id: "logistic-map-bifurcation",
    name: "Logistic Map Bifurcation",
    category: "math",
    complexity: { time: "O(samples·iterations)", space: "O(samples·buckets)" },
    defaultInput: { rMin: 2.5, rMax: 4, samples: 40, iterations: 200, transient: 100, x0: 0.3 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose a range of r values and an x window in (0, 1)",
        "for each sampled r",
        "start at x = x0 and iterate x ← r x (1 − x)",
        "discard the transient so the orbit settles on its attractor",
        "record the next values, bucketed into columns",
        "mark every visited bucket in this r's row",
        "done: the bifurcation diagram",
    ],
};

export default module;
