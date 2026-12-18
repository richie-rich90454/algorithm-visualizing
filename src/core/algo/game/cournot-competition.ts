/**
 * cournot-competition.ts - Cournot Duopoly Best-Response Dynamics
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two firms choose quantities q1 and q2 of the same good. The market price is
 * P = a - b(q1 + q2), and each firm earns (P - c) times its quantity for a
 * marginal cost c. Taking the other quantity as fixed, each firm's profit is a
 * downward parabola, so its best response is (a - c - b q_other) / (2b),
 * clamped at zero. Updating the firms in turn converges to the Cournot-Nash
 * equilibrium q* = (a - c) / (3b).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations) for the best-response updates
 *   Space: O(1) for the quantities and derived values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Five bars show q1, q2, price, profit1, and profit2.
 *   - The value updated in the current step is yellow.
 *   - The final equilibrium frame is green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SLOT_NAMES = ["q1", "q2", "price", "profit1", "profit2"];

function makeBars(values: number[], active: number, done: boolean): VisualEntity[] {
    return SLOT_NAMES.map((name, index) => {
        const value = values[index] ?? 0;
        const state: EntityState = index === active ? "active" : done ? "sorted" : "idle";
        return {
            id: `slot-${index}`,
            type: "bar" as const,
            label: `${name}=${value.toFixed(2)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { name },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            a?: number;
            b?: number;
            c?: number;
            q1?: number;
            q2?: number;
            iterations?: number;
        } | null) ?? {};
    const a = Math.max(1, task.a ?? 100);
    const b = Math.max(0.1, task.b ?? 1);
    const c = Math.max(0, task.c ?? 10);
    let q1 = Math.max(0, task.q1 ?? 0);
    let q2 = Math.max(0, task.q2 ?? 0);
    const iterations = Math.max(1, Math.min(30, Math.floor(task.iterations ?? 6)));

    const price = () => Math.max(0, a - b * (q1 + q2));
    const profit1 = () => (price() - c) * q1;
    const profit2 = () => (price() - c) * q2;
    const values = () => [q1, q2, price(), profit1(), profit2()];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(values(), -1, false),
        edges: [],
        description: `Two firms start with quantities ${q1} and ${q2}; demand is P = ${a} - ${b}Q and cost is ${c}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { q1, q2, price: price(), profit1: profit1(), profit2: profit2(), iteration: 0 },
    };
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(values(), 2, false),
            edges: [],
            description: `Iteration ${iteration}: price is ${price().toFixed(2)} at total quantity ${(q1 + q2).toFixed(2)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { q1, q2, price: price(), profit1: profit1(), profit2: profit2(), iteration },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(values(), 3, false),
            edges: [],
            description: `Profits are ${profit1().toFixed(2)} and ${profit2().toFixed(2)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { q1, q2, price: price(), profit1: profit1(), profit2: profit2(), iteration },
        };
        step += 1;

        q1 = Math.max(0, (a - c - b * q2) / (2 * b));
        yield {
            stepNumber: step,
            entities: makeBars(values(), 0, false),
            edges: [],
            description: `Firm one best-responds to ${q2.toFixed(2)} by producing ${q1.toFixed(2)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { q1, q2, price: price(), profit1: profit1(), profit2: profit2(), iteration },
        };
        step += 1;

        q2 = Math.max(0, (a - c - b * q1) / (2 * b));
        yield {
            stepNumber: step,
            entities: makeBars(values(), 1, false),
            edges: [],
            description: `Firm two best-responds to ${q1.toFixed(2)} by producing ${q2.toFixed(2)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { q1, q2, price: price(), profit1: profit1(), profit2: profit2(), iteration },
        };
        step += 1;
    }

    const nash = (a - c) / (3 * b);
    const converged = Math.abs(q1 - nash) < 1e-3 && Math.abs(q2 - nash) < 1e-3;
    yield {
        stepNumber: step,
        entities: makeBars(values(), -1, false),
        edges: [],
        description: converged
            ? `Quantities have settled near the Nash level ${nash.toFixed(2)}.`
            : `Quantities are still moving after ${iterations} iterations.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { q1, q2, price: price(), profit1: profit1(), profit2: profit2(), nash, converged },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values(), -1, true),
        edges: [],
        description: `Done: equilibrium quantity ${nash.toFixed(2)} each at price ${price().toFixed(2)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { q1, q2, price: price(), profit1: profit1(), profit2: profit2(), nash },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each firm wants to produce more when the other produces little and less when the other floods the market. Repeatedly solving one firm's profit parabola while holding the other fixed walks the pair toward the point where neither wants to change. That intersection of the two best-response lines is the Cournot-Nash equilibrium.",
        invariants: [
            "The price is never negative and falls as total quantity rises.",
            "Each firm's quantity is the best response to the other's latest quantity.",
            "At the fixed point each quantity equals (a - c) / (3b).",
        ],
        correctness:
            "Profit for firm one is (a - b(q1 + q2) - c)q1, a concave parabola in q1 whose vertex is (a - c - b q2)/(2b). Best response reaches the vertex or the boundary zero. At the symmetric fixed point q1 = q2 = q, each satisfies q = (a - c - b q)/(2b), which solves to q = (a - c)/(3b). The contraction factor of the best-response map is 1/2, so the update converges.",
        complexityRationale:
            "Each iteration performs a constant amount of arithmetic per firm, so the run costs O(iterations). Only two quantities and their derived price and profits are stored.",
        uses: [
            "Oligopoly and market-structure analysis",
            "Spectrum and capacity competition models",
            "Teaching Nash equilibrium in continuous games",
        ],
        references: [
            "Cournot, Recherches sur les Principes Mathematiques de la Theorie des Richesses, 1838",
            "Tirole, The Theory of Industrial Organization",
            "Wikipedia, Cournot competition",
        ],
        workedExample:
            "With a=100, b=1, c=10 the equilibrium is q=30 each. Starting at zero, firm one moves to 50, firm two to 25, firm one to 37.5, firm two to 31.25, and the pair approaches 30.",
    },
    id: "cournot-competition",
    name: "Cournot Competition",
    category: "game",
    complexity: { time: "O(iterations)", space: "O(1)" },
    defaultInput: { a: 100, b: 1, c: 10, q1: 0, q2: 0, iterations: 10 },
    visualType: "array",
    run,
    pseudocode: [
        "read demand intercept, slope, marginal cost, and initial quantities",
        "compute the market price from total quantity",
        "compute each firm's profit",
        "update firm one's quantity to its best response to firm two",
        "update firm two's quantity to its best response to firm one",
        "stop when the quantities stop changing",
        "done: report the Nash quantities and profits",
    ],
};

export default module;
