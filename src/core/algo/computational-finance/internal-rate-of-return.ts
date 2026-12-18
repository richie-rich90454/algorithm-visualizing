/**
 * internal-rate-of-return.ts - Internal Rate of Return by Bisection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A project pays c0 now (usually negative) and c1..cn at later periods. Its net
 * present value at a discount rate r is
 *
 *   NPV(r) = sum over t of c_t / (1 + r)^t
 *
 * The internal rate of return is the r that makes NPV zero, the rate at which
 * the discounted inflows exactly repay the outlay. For conventional cash flows
 * NPV is decreasing in r, so a sign change on a rate grid brackets a unique
 * root that bisection narrows to any tolerance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(G·n + I·n) for G grid rates, I bisection steps, n periods
 *   Space: O(G) for the NPV curve
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per sampled rate; its value is the net present value there.
 *   - The bracket endpoints are PURPLE (pivot); the midpoint is YELLOW.
 *   - Rates inside the bracket are BLUE (active).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_FLOWS = [-1000, 300, 420, 680];
const RATE_MIN = -0.5;
const RATE_MAX = 1;
const RATE_STEP = 0.05;
const TOLERANCE = 1e-10;

function npv(rate: number, flows: number[]): number {
    let total = 0;
    for (let t = 0; t < flows.length; t += 1) {
        total += (flows[t] ?? 0) / Math.pow(1 + rate, t);
    }
    return total;
}

function normalize(input: unknown): number[] {
    const task = (input as { cashFlows?: unknown } | null) ?? {};
    if (!Array.isArray(task.cashFlows)) return [...DEFAULT_FLOWS];
    const flows = task.cashFlows.map(Number).filter((value) => Number.isFinite(value));
    return flows.length >= 2 ? flows : [...DEFAULT_FLOWS];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const flows = normalize(input);
    const rates = Array.from(
        { length: Math.round((RATE_MAX - RATE_MIN) / RATE_STEP) + 1 },
        (_, i) => RATE_MIN + i * RATE_STEP,
    );
    const curve = rates.map((rate) => npv(rate, flows));
    let lo = rates[0] ?? RATE_MIN;
    let hi = rates[1] ?? RATE_MAX;
    let mid = lo;
    let midValue = 0;
    let bracket = -1;
    let step = 0;

    const nearest = (target: number): number =>
        Math.max(0, Math.min(rates.length - 1, Math.round((target - RATE_MIN) / RATE_STEP)));

    const snap = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const loIndex = nearest(lo);
        const hiIndex = nearest(hi);
        const midIndex = nearest(mid);
        const entities: VisualEntity[] = rates.map((rate, index) => {
            let state: EntityState = "idle";
            if (index === midIndex && bracket >= 0) state = "comparing";
            else if (index === loIndex || index === hiIndex) state = "pivot";
            else if (rate > lo && rate < hi) state = "active";
            const value = curve[index] ?? 0;
            return {
                id: `rate-${index}`,
                type: "bar" as const,
                label: `${(rate * 100).toFixed(0)}%`,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: Math.abs(value),
                metadata: { index, rate, npv: value },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                periods: flows.length,
                cashFlows: flows,
                rates,
                curve,
                lo,
                hi,
                mid,
                midValue,
                bracket,
                ...extra,
            },
        };
    };

    yield snap(`Read ${flows.length} cash flow(s) at periods 0..${flows.length - 1}.`, 0);
    yield snap(`NPV(r) = sum of c_t / (1 + r)^t; for r = 0 it is ${npv(0, flows).toFixed(3)}.`, 1);

    for (let i = 0; i + 1 < rates.length; i += 1) {
        const left = curve[i] ?? 0;
        const right = curve[i + 1] ?? 0;
        yield snap(
            `Check rates ${((rates[i] ?? 0) * 100).toFixed(0)}% and ${((rates[i + 1] ?? 0) * 100).toFixed(0)}%: ${left.toFixed(3)} and ${right.toFixed(3)}.`,
            2,
            { checking: i },
        );
        if (left * right <= 0) {
            bracket = i;
            lo = rates[i] ?? RATE_MIN;
            hi = rates[i + 1] ?? RATE_MAX;
            break;
        }
    }
    if (bracket < 0) {
        // NPV never changes sign on the grid, so there is no real IRR. Report
        // that instead of bisecting an arbitrary range and inventing a root.
        yield snap("No sign change on the rate grid – this cash flow has no IRR.", 2);
        yield snap("Done: no internal rate of return to report.", 7);
        return;
    }
    mid = (lo + hi) / 2;
    yield snap(
        `Bracket the root in [${lo.toFixed(4)}, ${hi.toFixed(4)}] where NPV changes sign.`,
        3,
    );

    while (hi - lo > TOLERANCE) {
        yield snap(`Width ${(hi - lo).toExponential(2)} is above the tolerance.`, 4);
        mid = (lo + hi) / 2;
        midValue = npv(mid, flows);
        const loValue = npv(lo, flows);
        if (midValue * loValue > 0) lo = mid;
        else hi = mid;
        yield snap(
            `mid = ${mid.toFixed(6)} gives NPV = ${midValue.toFixed(6)}; keep the half that still changes sign.`,
            5,
            { side: midValue * loValue > 0 ? "left" : "right" },
        );
    }

    const irr = (lo + hi) / 2;
    yield snap(`Internal rate of return is ${(irr * 100).toFixed(4)}%.`, 6, { irr });
    yield snap(`Done: NPV at the IRR is ${npv(irr, flows).toExponential(2)}.`, 7, {
        irr,
        finalNpv: npv(irr, flows),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A dollar later is worth less than a dollar now, so future cash flows are discounted back at some rate. The internal rate of return is the discount rate that makes the discounted inflows exactly equal the initial outlay: the break-even cost of capital. Plot NPV against the rate and it is where the curve crosses zero.",
        invariants: [
            "NPV is continuous on every rate greater than -1.",
            "The bracket endpoints keep opposite signs after every bisection step.",
            "The root stays inside [lo, hi] until the interval is below the tolerance.",
        ],
        correctness:
            "For a conventional project with one sign change in the cash-flow sequence, NPV is strictly decreasing in r because each term c_t/(1+r)^t has a derivative of the same sign as -t·c_t/(1+r)^(t+1), and the discounted sums preserve the single crossing. A sign change on the grid therefore brackets the unique root. Bisection keeps the endpoint whose NPV shares the sign of the midpoint, so the sign change survives while the interval halves, and the midpoint converges to the zero.",
        complexityRationale:
            "Evaluating NPV over n periods is O(n). The grid costs O(G·n), and I bisection steps cost O(I·n) with I = O(log(range / tolerance)). The NPV curve for G samples is the only stored structure, O(G).",
        uses: [
            "Capital budgeting and ranking investment projects",
            "Comparing loans or bonds by their effective yield",
            "Deciding whether a project clears the cost of capital",
            "Sensitivity analysis of a business case",
        ],
        references: [
            "Brealey, Myers, and Allen, Principles of Corporate Finance, Chapter on investment criteria",
            "Kellison, The Theory of Interest, Irwin",
            "G. C. Robison, 'The Internal Rate of Return as a Discounting Criterion', 1957",
        ],
        workedExample:
            "For cash flows -1000, 300, 420, 680 the NPV at 0% is 400 and at 20% it is about -65, so the root lies between them. Bisection homes in near 16.5%: discounting the three inflows at that rate returns almost exactly the 1000 outlay.",
    },
    id: "internal-rate-of-return",
    name: "Internal Rate of Return",
    category: "computational-finance",
    complexity: { time: "O(G·n + I·n)", space: "O(G)" },
    defaultInput: { cashFlows: DEFAULT_FLOWS },
    visualType: "array",
    run,
    pseudocode: [
        "read the cash flows c0..cn at periods 0..n",
        "define NPV(r) <- sum of c_t / (1 + r)^t",
        "scan a grid of rates to find a sign change of NPV",
        "set lo and hi to the endpoints of that bracket",
        "while hi - lo > tolerance",
        "  mid <- (lo + hi) / 2; if NPV(mid) and NPV(lo) share a sign, lo <- mid else hi <- mid",
        "set the internal rate of return to (lo + hi) / 2",
        "done: report the IRR and the final net present value",
    ],
};

export default module;
