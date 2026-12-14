/**
 * apery-constant.ts - Approximate zeta(3) with Apery's accelerated series.
 *
 * The Riemann zeta value zeta(3) has the rapidly converging representation
 *
 *   zeta(3) = (5/2) * sum over k >= 1 of (-1)^(k-1) / (k^3 * C(2k, k))
 *
 * where C(2k, k) is the central binomial coefficient. Because the binomial
 * grows like 4^k, each term shrinks by roughly a factor of four, so a handful
 * of terms already give many correct digits.
 *
 *   Time:  O(terms)
 *   Space: O(1)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AperyInput {
    terms?: number;
}

/** Known digits of Apery's constant, used for the closing caption. */
const APERY = 1.2020569031595942;

function makeBars(
    items: Array<{ label: string; value: number }>,
    states: EntityState[] = [],
): VisualEntity[] {
    return items.map((item, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: item.label,
        value: item.value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Apery constant generator.
 *
 * @param input `{ terms }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AperyInput | null) ?? {};
    const terms = Math.min(20, Math.max(1, Math.trunc(typeof task.terms === "number" ? task.terms : 20)));
    let step = 0;
    let sum = 0;
    let central = 1;

    yield {
        stepNumber: step,
        entities: makeBars([{ label: "partial sum S = 0", value: 0 }, { label: `terms = ${terms}`, value: terms }]),
        edges: [],
        description: `Approximate zeta(3) with ${terms} terms of Apery's series.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { terms },
    };
    step += 1;

    for (let k = 1; k <= terms; k += 1) {
        if (k === 1) {
            yield {
                stepNumber: step,
                entities: makeBars([{ label: "k = 1", value: 1 }]),
                edges: [],
                description: "Walk k from 1 upward, one series term at a time.",
                codeLineNumber: 1,
                layout: "array",
                meta: { k },
            };
            step += 1;
        }

        central = (central * (2 * k) * (2 * k - 1)) / (k * k);
        yield {
            stepNumber: step,
            entities: makeBars([
                { label: `k = ${k}`, value: k },
                { label: `C(2k,k) = ${central}`, value: central },
            ]),
            edges: [],
            description: `The central binomial coefficient C(${2 * k}, ${k}) is ${central}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { k, central },
        };
        step += 1;

        const sign = k % 2 === 1 ? 1 : -1;
        const term = (2.5 * sign) / (k * k * k * central);
        sum += term;
        yield {
            stepNumber: step,
            entities: makeBars(
                [
                    { label: `term = ${term}`, value: term },
                    { label: `S = ${sum}`, value: sum },
                ],
                ["comparing", "active"],
            ),
            edges: [],
            description: `Add ${sign > 0 ? "+" : "-"} |term| to get S = ${sum}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { k, term, sum },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            [
                { label: `S = ${sum}`, value: sum },
                { label: `zeta(3) = ${APERY}`, value: APERY },
            ],
            ["sorted", "idle"],
        ),
        edges: [],
        description: `Done: S = ${sum} approximates zeta(3) = ${APERY}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { sum, terms, error: Math.abs(sum - APERY) },
    };
}

/** The Apery constant module. */
const module: AlgorithmModule = {
    id: "apery-constant",
    name: "Apéry's Constant",
    category: "math",
    complexity: { time: "O(terms)", space: "O(1)" },
    defaultInput: { terms: 20 },
    visualType: "array",
    run,
    pseudocode: [
        "set the partial sum S = 0",
        "for k = 1 to the number of terms",
        "compute the central binomial coefficient C(2k, k)",
        "add (5/2) * (-1)^(k-1) / (k^3 * C(2k, k)) to S",
        "report S as an approximation to zeta(3)",
    ],
    education: {
        intuition:
            "The plain series for zeta(3) adds 1/k^3 and crawls. Apery's series divides each term by a central binomial coefficient that grows like 4^k, so the terms collapse exponentially and only a few are needed for high accuracy.",
        invariants: [
            "The central binomial coefficient is updated exactly as C(2k,k) = C(2k-2,k-1) * (2k)(2k-1) / k^2.",
            "The sign alternates, positive for odd k and negative for even k.",
            "After k terms, S equals the partial sum of Apery's series through index k.",
            "Every term is bounded by 2.5 / (k^3 * C(2k,k)), which decreases rapidly.",
        ],
        correctness:
            "Apery's identity expresses zeta(3) as (5/2) times the alternating series over 1/(k^3 C(2k,k)). Truncating after the requested number of terms gives a partial sum of exactly that series, so the difference from zeta(3) is the tail. Since the terms alternate and decrease in magnitude, the error is bounded by the first omitted term, which is tiny for the default count.",
        complexityRationale:
            "One loop iteration updates the binomial coefficient and the sum with constant-time arithmetic, so the total work and storage are linear and constant respectively.",
        uses: [
            "High-precision evaluation of zeta(3)",
            "Benchmarking series acceleration",
            "Demonstrating central binomial identities",
        ],
        references: [
            "Apery, Irrationalite de zeta(2) et zeta(3), Asterisque, 1979",
            "van der Poorten, A proof that Euler missed, The Mathematical Intelligencer, 1979",
            "Beukers, A note on the irrationality of zeta(2) and zeta(3), Bulletin of the London Mathematical Society, 1979",
        ],
        workedExample:
            "For k = 1 the binomial is C(2,1) = 2 and the term is 2.5 / 2 = 1.25. For k = 2 the binomial is 6 and the term is -2.5 / (8 * 6) = -0.052083..., giving S = 1.197916... After a few more terms S is already 1.20205..., close to zeta(3) = 1.2020569...",
    },
};

export default module;
