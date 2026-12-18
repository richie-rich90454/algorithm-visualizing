/**
 * direct-global-optimization.ts – DIRECT Global Optimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * DIRECT (Dividing RECTangles) searches a bounded box for the global minimum
 * of a black-box function without a gradient and without a Lipschitz constant.
 * It starts with the whole box, evaluates the center, and repeatedly splits
 * rectangles that could still hide the optimum. A rectangle is kept when its
 * center value lies on the lower convex hull of the points
 * (half-diagonal, value): for some unknown Lipschitz constant K those are
 * exactly the rectangles minimizing value − K · half-diagonal. Splitting only
 * those rectangles balances global coverage (large boxes are cheap to keep)
 * against local refinement (boxes with good values are worth a closer look).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E² log E) over E evaluations – each round sorts the rectangles
 *          and may evaluate O(1) new centers per selected rectangle
 *   Space: O(E) for the rectangles and the sampled points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every evaluated center is a bar labeled with its objective value.
 *   - The best center so far is GREEN (sorted), the newest is YELLOW
 *     (comparing), and the rest are idle.
 *   - Metadata carries the best point, the round, and the rectangle counts.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: ties are broken by half-diagonal, value, then position.
 *   - Derivative-free and global, unlike a local descent method.
 *   - No Lipschitz constant is needed; the convex hull discovers the useful
 *     trade-off between a rectangle's size and its value.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type ObjectiveName = "sphere" | "himmelblau" | "rastrigin";

interface DirectInput {
    objective?: ObjectiveName;
    evaluations?: number;
}

interface Rectangle {
    x: number;
    y: number;
    w: number;
    h: number;
    value: number;
}

interface Sample {
    x: number;
    y: number;
    value: number;
}

/** The objective functions, all defined on the unit square. */
const OBJECTIVES: Record<ObjectiveName, (x: number, y: number) => number> = {
    sphere: (x, y) => (x - 0.3) ** 2 + (y - 0.7) ** 2,
    himmelblau: (x, y) => (x * x + y - 11) ** 2 + (x + y * y - 7) ** 2,
    rastrigin: (x, y) => {
        const u = 10 * x - 5;
        const v = 10 * y - 5;
        return 20 + u * u - 10 * Math.cos(2 * Math.PI * u) + v * v - 10 * Math.cos(2 * Math.PI * v);
    },
};

/** Read the objective name and the evaluation budget. */
function normalize(input: unknown): { objective: ObjectiveName; budget: number } {
    const task = (input as DirectInput | null) ?? {};
    const name = task.objective;
    const objective: ObjectiveName =
        name === "himmelblau" || name === "rastrigin" || name === "sphere" ? name : "sphere";
    const budget = Math.max(6, Math.min(80, Math.floor(task.evaluations ?? 24)));
    return { objective, budget };
}

/** Half of the rectangle's diagonal. */
function halfDiagonal(rect: Rectangle): number {
    return 0.5 * Math.hypot(rect.w, rect.h);
}

/** Evaluate the objective at a rectangle's center. */
function evaluate(fn: (x: number, y: number) => number, rect: Rectangle): number {
    return fn(rect.x + rect.w / 2, rect.y + rect.h / 2);
}

/**
 * Lower convex hull of the points (half-diagonal, value), one point per
 * distinct half-diagonal (the best value at that distance).
 */
function lowerHull(rectangles: Rectangle[]): Rectangle[] {
    const byDistance = new Map<number, Rectangle>();
    for (const rect of rectangles) {
        const distance = halfDiagonal(rect);
        const previous = byDistance.get(distance);
        if (previous === undefined || rect.value < previous.value) {
            byDistance.set(distance, rect);
        }
    }
    const points = [...byDistance.entries()]
        .map(([distance, rect]) => ({ distance, value: rect.value, rect }))
        .sort(
            (a, b) =>
                a.distance - b.distance ||
                a.value - b.value ||
                a.rect.x - b.rect.x ||
                a.rect.y - b.rect.y,
        );

    const hull: typeof points = [];
    for (const point of points) {
        while (hull.length >= 2) {
            const first = hull[hull.length - 2] as (typeof points)[number];
            const second = hull[hull.length - 1] as (typeof points)[number];
            const cross =
                (second.value - first.value) * (point.distance - second.distance) -
                (point.value - second.value) * (second.distance - first.distance);
            if (cross >= 0) {
                hull.pop();
            } else {
                break;
            }
        }
        hull.push(point);
    }
    return hull.map((point) => point.rect);
}

/**
 * Rectangles that can still be optimal for some nonnegative Lipschitz
 * constant: the part of the lower hull from the best value rightward.
 */
function potentiallyOptimal(rectangles: Rectangle[]): Rectangle[] {
    const hull = lowerHull(rectangles);
    let best = 0;
    for (let i = 1; i < hull.length; i += 1) {
        if ((hull[i] as Rectangle).value < (hull[best] as Rectangle).value) {
            best = i;
        }
    }
    return hull.slice(best);
}

/** Bars for every sampled center, in evaluation order. */
function makeBars(samples: Sample[], best: number, latest: number): VisualEntity[] {
    return samples.map((sample, index) => {
        let state: EntityState = "idle";
        if (index === best) {
            state = "sorted";
        } else if (index === latest) {
            state = "comparing";
        }
        return {
            id: `sample-${index}`,
            type: "bar",
            label: sample.value.toFixed(3),
            value: sample.value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, x: sample.x, y: sample.y },
        };
    });
}

/** The DIRECT generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { objective, budget } = normalize(input);
    const fn = OBJECTIVES[objective];

    const samples: Sample[] = [];
    const rectangles: Rectangle[] = [];
    let step = 0;
    let round = 0;
    let selected = 0;
    let best = 0;

    const sample = (x: number, y: number): void => {
        samples.push({ x, y, value: fn(x, y) });
        for (let i = 0; i < samples.length; i += 1) {
            if ((samples[i] as Sample).value < (samples[best] as Sample).value) {
                best = i;
            }
        }
    };

    const frame = (
        codeLineNumber: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const champion = samples[best] as Sample;
        return {
            stepNumber: step++,
            entities: makeBars(samples, best, samples.length - 1),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                objective,
                evaluations: samples.length,
                budget,
                round,
                rectangles: rectangles.length,
                selected,
                bestValue: champion.value,
                bestX: champion.x,
                bestY: champion.y,
                ...extra,
            },
        };
    };

    // Seed the search with the center of the whole unit square.
    const root: Rectangle = { x: 0, y: 0, w: 1, h: 1, value: 0 };
    root.value = evaluate(fn, root);
    rectangles.push(root);
    sample(0.5, 0.5);
    yield frame(0, `Evaluating the center of the unit square for ${objective}.`);

    while (samples.length < budget) {
        round += 1;
        yield frame(1, `Round ${round}: ${rectangles.length} rectangle(s) to measure.`);

        const chosen = potentiallyOptimal(rectangles);
        selected = chosen.length;
        yield frame(
            2,
            `Keeping ${selected} rectangle(s) on the lower convex hull of (half-diagonal, value).`,
        );

        chosen.sort(
            (a, b) =>
                halfDiagonal(b) - halfDiagonal(a) || a.value - b.value || a.x - b.x || a.y - b.y,
        );

        for (const rect of chosen) {
            const splitX = rect.w >= rect.h;
            const splitY = rect.h >= rect.w;
            const originX = rect.x;
            const originY = rect.y;
            const originW = rect.w;
            const originH = rect.h;
            const thirdsW = originW / 3;
            const thirdsH = originH / 3;
            const children = (splitX ? 3 : 1) * (splitY ? 3 : 1);
            // A split replaces the parent with all of its children; only do that
            // when the whole set fits in the budget, so the rectangles keep
            // partitioning the box.
            const fits = samples.length + children - 1 <= budget;

            for (let iy = 0; iy < (splitY ? 3 : 1); iy += 1) {
                for (let ix = 0; ix < (splitX ? 3 : 1); ix += 1) {
                    // The middle child keeps the parent's already-evaluated center.
                    if ((!splitX || ix === 1) && (!splitY || iy === 1)) {
                        continue;
                    }
                    if (samples.length >= budget) {
                        break;
                    }
                    const child: Rectangle = {
                        x: originX + ix * thirdsW,
                        y: originY + iy * thirdsH,
                        w: splitX ? thirdsW : originW,
                        h: splitY ? thirdsH : originH,
                        value: 0,
                    };
                    child.value = evaluate(fn, child);
                    rectangles.push(child);
                    sample(child.x + child.w / 2, child.y + child.h / 2);
                    yield frame(
                        3,
                        `Sampling (${(child.x + child.w / 2).toFixed(3)}, ${(child.y + child.h / 2).toFixed(3)}) = ${child.value.toFixed(3)}.`,
                    );
                }
            }
            if (fits) {
                rect.x = originX + (splitX ? thirdsW : 0);
                rect.y = originY + (splitY ? thirdsH : 0);
                rect.w = splitX ? thirdsW : originW;
                rect.h = splitY ? thirdsH : originH;
            }
        }

        const champion = samples[best] as Sample;
        yield frame(
            4,
            `Round ${round} best is ${champion.value.toFixed(4)} at (${champion.x.toFixed(3)}, ${champion.y.toFixed(3)}).`,
        );
    }

    const champion = samples[best] as Sample;
    yield frame(
        5,
        `Done after ${samples.length} evaluations: minimum ${champion.value.toFixed(4)} at (${champion.x.toFixed(3)}, ${champion.y.toFixed(3)}).`,
        { done: true },
    );
}

/** The DIRECT module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Split the search box into rectangles and trust two signals: big rectangles deserve attention because they are unexplored, and rectangles with low center values deserve attention because the function is already promising there. Plotting each rectangle as a point (size, value) and keeping the lower convex hull picks exactly the rectangles that are optimal for some trade-off between those signals, without ever choosing a Lipschitz constant.",
        invariants: [
            "Every rectangle has its center evaluated exactly once.",
            "The union of the rectangles always covers the original box.",
            "A rectangle whose center value is above the best value plus K times its half-diagonal can be discarded for that K.",
        ],
        correctness:
            "For a Lipschitz-continuous function with constant K, the true minimum inside a rectangle is at least its center value minus K times its half-diagonal. A rectangle that minimizes value − K · half-diagonal among all rectangles is therefore the most promising place to refine for that K. The lower convex hull enumerates those minimizers as K varies, so refining every hull rectangle never ignores a rectangle that could still contain the global optimum. Repeating the refinement drives the sampled minimum toward the true minimum.",
        complexityRationale:
            "With E evaluations there are O(E) rectangles. Each round sorts them in O(E log E) time, computes the hull in linear time, and adds O(1) samples per selected rectangle, so the total is O(E² log E) time. Storing the rectangles and samples takes O(E) space. The worst case is usually far better because only hull rectangles are split.",
        uses: [
            "Global optimization of expensive black-box simulations",
            "Hyperparameter search when gradients are unavailable",
            "Engineering design where the objective has many local minima",
        ],
        references: [
            "D. R. Jones, C. D. Perttunen, and B. E. Stuckman, Lipschitzian Optimization without the Lipschitz Constant, Journal of Optimization Theory and Applications, 1993",
            "D. R. Jones, A Taxonomy of Global Optimization Methods Based on Response Surfaces, Journal of Global Optimization, 2001",
        ],
        workedExample:
            "On the sphere objective with minimum 0 at (0.3, 0.7), the first center (0.5, 0.5) scores 0.08. The initial square has the only point on the hull, so it is split into ninths; the child centered at (0.167, 0.5) is far from the minimum, while the child near (0.5, 0.833) scores lower. The next hull keeps the promising small rectangles and the largest unexplored ones, concentrating samples around (0.3, 0.7).",
    },
    id: "direct-global-optimization",
    name: "DIRECT Global Optimization",
    category: "searching",
    complexity: { time: "O(E² log E)", space: "O(E)" },
    defaultInput: { objective: "sphere", evaluations: 24 },
    visualType: "array",
    run,
    pseudocode: [
        "start with one rectangle covering the whole box and evaluate its center",
        "for each round: measure every rectangle's center value and half-diagonal",
        "keep the rectangles on the lower convex hull of (half-diagonal, value)",
        "for each kept rectangle: split along its longest side(s) and sample the new centers",
        "update the best point whenever a sample improves it",
        "done: report the best point found within the evaluation budget",
    ],
};

export default module;
