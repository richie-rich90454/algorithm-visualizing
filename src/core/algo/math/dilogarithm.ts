/**
 * dilogarithm.ts - Spence's dilogarithm Li2(x) by power series.
 *
 * Li2(x) = sum_{k>=1} x^k / k^2 converges quickly for |x| <= 1/2. Outside that
 * range the reflection identities map the argument back into the fast region:
 *   Li2(x) = pi^2/6 - ln(x) ln(1-x) - Li2(1-x)     for x > 1/2
 *   Li2(x) = -ln^2(1-x)/2 - Li2(-x/(1-x))          for x < -1/2
 * The generator records each partial sum so the convergence is visible.
 *
 *   Time:  O(terms) per evaluation
 *   Space: O(1) working state, O(frames) for the emitted snapshots
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const TOLERANCE = 1e-12;
const MAX_TERMS = 60;

function format(value: number): string {
    if (!Number.isFinite(value)) return String(value);
    if (value === 0) return "0";
    const magnitude = Math.abs(value);
    if (magnitude >= 1e4 || magnitude < 1e-3) return value.toExponential(3);
    return value.toFixed(6);
}

function cells(entries: Array<[string, number]>, active: string): VisualEntity[] {
    return entries.map(([label, value], index) => ({
        id: `cell-${label}`,
        type: "cell" as const,
        label: `${label}=${format(value)}`,
        value,
        state: (label === active ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { x?: number } | null) ?? {};
    const raw = typeof task.x === "number" && Number.isFinite(task.x) ? task.x : 0.5;
    const x = Math.max(-1, Math.min(1, raw));

    let step = 0;
    const display = { k: 0, term: 0, sum: 0 };

    const frame = (
        active: string,
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(
            [
                ["x", x],
                ["k", display.k],
                ["term", display.term],
                ["sum", display.sum],
            ],
            active,
        ),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { x, k: display.k, term: display.term, sum: display.sum, ...extra },
    });

    function* series(t: number): Generator<VisualFrame, number, unknown> {
        let term = 1;
        let sum = 0;
        for (let k = 1; k <= MAX_TERMS; k += 1) {
            term *= t;
            const contribution = term / (k * k);
            sum += contribution;
            display.k = k;
            display.term = contribution;
            display.sum = sum;
            yield frame(
                "sum",
                `Add term ${k}: ${t.toFixed(3)}^${k}/${k}^2 = ${format(contribution)}; partial sum ${format(sum)}.`,
                4,
            );
            if (Math.abs(contribution) < TOLERANCE) {
                yield frame(
                    "sum",
                    `Term ${k} is below the tolerance; the series has converged.`,
                    5,
                );
                break;
            }
        }
        return sum;
    }

    function* evaluate(t: number, depth: number): Generator<VisualFrame, number, unknown> {
        const direct = Math.abs(t) <= 0.5;
        yield frame(
            "x",
            `Depth ${depth}: |${format(t)}| ${direct ? "<=" : ">"} 1/2, so the direct series is ${direct ? "fast enough" : "too slow"}.`,
            1,
        );
        const positive = t > 0.5;
        yield frame(
            "x",
            positive
                ? `Depth ${depth}: x > 1/2, use Li2(x) = pi^2/6 - ln(x)ln(1-x) - Li2(1-x).`
                : `Depth ${depth}: x <= 1/2, no positive reflection.`,
            2,
        );
        const negative = t < -0.5;
        yield frame(
            "x",
            negative
                ? `Depth ${depth}: x < -1/2, use Li2(x) = -ln^2(1-x)/2 - Li2(-x/(1-x)).`
                : `Depth ${depth}: x >= -1/2, no negative transform.`,
            3,
        );

        if (t === 0) return 0;
        if (t === 1) return (Math.PI * Math.PI) / 6;
        if (direct) return yield* series(t);
        if (positive) {
            const inner = yield* evaluate(1 - t, depth + 1);
            return (Math.PI * Math.PI) / 6 - Math.log(t) * Math.log(1 - t) - inner;
        }
        const inner = yield* evaluate(-t / (1 - t), depth + 1);
        return -0.5 * Math.log(1 - t) ** 2 - inner;
    }

    const start: VisualFrame = {
        stepNumber: step++,
        entities: cells(
            [
                ["x", x],
                ["k", 0],
                ["term", 0],
                ["sum", 0],
            ],
            "x",
        ),
        edges: [],
        description: `Compute the dilogarithm Li2(${format(x)}) with tolerance ${TOLERANCE}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { x, k: 0, term: 0, sum: 0 },
    };
    yield start;

    const li2 = yield* evaluate(x, 0);

    yield {
        stepNumber: step,
        entities: cells(
            [
                ["x", x],
                ["k", display.k],
                ["term", display.term],
                ["sum", display.sum],
            ],
            "sum",
        ),
        edges: [],
        description: `Done: Li2(${format(x)}) = ${format(li2)} after ${display.k} series terms.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { x, k: display.k, sum: display.sum, li2 },
    };
}

const module: AlgorithmModule = {
    id: "dilogarithm",
    name: "Dilogarithm (Spence Function)",
    category: "math",
    complexity: { time: "O(terms)", space: "O(1)" },
    defaultInput: { x: 0.5 },
    visualType: "grid",
    run,
    pseudocode: [
        "read x and set a tolerance",
        "if |x| <= 1/2: use the direct series",
        "if x > 1/2: use Li2(x) = pi^2/6 - ln(x)*ln(1-x) - Li2(1-x)",
        "if x < -1/2: use Li2(x) = -ln^2(1-x)/2 - Li2(-x/(1-x))",
        "add term x^k / k^2 to the running sum",
        "stop when |term| < tolerance or k reaches the term cap",
        "return the accumulated sum as Li2(x)",
    ],
    education: {
        intuition:
            "The dilogarithm is the order-two polylogarithm, defined by the power series x + x^2/4 + x^3/9 + ... . Near zero the terms shrink geometrically fast, but near the edges of the real interval they shrink slowly. Reflection identities convert an awkward argument into one close to zero, so the same short series does all the work.",
        invariants: [
            "After k terms the running sum equals the k-th partial sum of the series for the current argument.",
            "Every reflection step preserves the value of Li2(x) exactly in real arithmetic.",
            "The final argument fed to the direct series always satisfies |x| <= 1/2.",
        ],
        correctness:
            "The power series is the defining expansion of Li2 on |x| <= 1 and converges absolutely there. The two reflection identities are standard functional equations of the dilogarithm, so replacing Li2(x) by the transformed expression does not change its value. Recursing until the argument is small, then summing a converged series, therefore returns Li2(x) up to floating-point rounding.",
        complexityRationale:
            "Each series evaluation uses at most MAX_TERMS terms, and reflection at most halves the distance from zero each time, so the recursion depth is bounded by a small constant. Work is proportional to the number of terms summed and no array proportional to the input is allocated.",
        uses: [
            "Evaluating Feynman integrals and polylogarithmic loop amplitudes",
            "Closed forms for entropy and information-theoretic sums",
            "Hyperbolic-volume formulas in geometry",
            "Benchmarking special-function libraries",
        ],
        references: [
            "Spence, An Essay on the Theory of the Various Orders of Logarithmic Transcendants, 1809",
            "Lewin, Polylogarithms and Associated Functions, 1981",
            "NIST Digital Library of Mathematical Functions, section 25.12",
        ],
        workedExample:
            "For x = 0.5 the direct series gives 0.5 + 0.0625 + 0.0138889 + ... and converges to 0.5822405. The closed form pi^2/12 - ln(2)^2/2 gives the same number, confirming the sum.",
    },
};

export default module;
