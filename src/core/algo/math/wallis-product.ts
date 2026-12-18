/**
 * wallis-product.ts - Wallis' infinite product for pi.
 *
 * Wallis observed that
 *
 *   pi / 2 = (2/1)(2/3)(4/3)(4/5)(6/5)(6/7) ...
 *          = product over k >= 1 of (2k)^2 / ((2k)^2 - 1)
 *
 * so doubling the running product gives a sequence of estimates that slowly
 * closes in on pi. The factors are just above one, which is why convergence
 * is logarithmic in the number of terms.
 *
 *   Time:  O(terms)
 *   Space: O(terms) for the displayed estimates
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function bars(values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(6),
        value,
        state: (index === active ? "active" : index < active ? "sorted" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: number } | null) ?? {};
    const requested =
        typeof task.terms === "number" && Number.isFinite(task.terms) ? Math.trunc(task.terms) : 12;
    const terms = Math.max(1, Math.min(50, requested));

    const estimates: number[] = [2];
    let product = 1;
    let estimate = 2;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"],
    ): VisualFrame => ({
        stepNumber: step,
        entities: bars(estimates, estimates.length - 1),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta,
    });

    yield frame("Start with the running product 1 and the estimate 2.", 0, { product, estimate });
    step += 1;

    for (let k = 1; k <= terms; k += 1) {
        yield frame(`Term ${k} of ${terms}.`, 1, { k, product, estimate });
        step += 1;
        const numerator = 2 * k * (2 * k);
        yield frame(`Numerator (2·${k})² = ${numerator}.`, 2, { k, numerator });
        step += 1;
        const denominator = numerator - 1;
        yield frame(`Denominator (2·${k})² − 1 = ${denominator}.`, 2, { k, denominator });
        step += 1;
        product = (product * numerator) / denominator;
        yield frame(`Multiply the running product by ${numerator}/${denominator}.`, 4, {
            k,
            product,
        });
        step += 1;
        estimate = 2 * product;
        estimates.push(estimate);
        yield frame(`Double the product to estimate pi as ${estimate.toFixed(8)}.`, 3, {
            k,
            product,
            estimate,
        });
        step += 1;
    }

    yield frame(`Done: ${terms} terms give pi ≈ ${estimate.toFixed(8)}.`, 5, {
        terms,
        product,
        estimate,
        error: Math.abs(estimate - Math.PI),
    });
}

const module: AlgorithmModule = {
    id: "wallis-product",
    name: "Wallis Product",
    category: "math",
    complexity: { time: "O(terms)", space: "O(terms)" },
    defaultInput: { terms: 12 },
    visualType: "array",
    run,
    pseudocode: [
        "start with product ← 1 and pi estimate ← 2",
        "for k = 1 to the number of terms:",
        "numerator ← (2k)² and denominator ← (2k)² − 1",
        "estimate ← 2 × product",
        "product ← product × numerator / denominator",
        "done: report the final estimate of pi",
    ],
    education: {
        intuition:
            "Wallis' product writes pi as twice an infinite product of simple fractions built from even and odd numbers. Each new factor nudges the product toward pi/2, so doubling it gives an estimate that oscillates around pi and slowly settles. The fractions are all slightly above one, so many terms are needed for a few correct digits.",
        invariants: [
            "After k terms the product equals the exact finite product over 1..k.",
            "The estimate is always twice that product, so it is exactly reproducible.",
            "Every factor is greater than one, so the partial products increase.",
        ],
        correctness:
            "The loop multiplies the exact factor (2k)²/((2k)²−1) for each k, so by induction the running product equals the finite Wallis product. Wallis' limit theorem states that these finite products converge to pi/2, hence doubling them converges to pi. The animation shows the partial products, not a proof of the limit.",
        complexityRationale:
            "There is one multiplication and one division per term, so the time is linear in the number of terms. Storing every estimate for the bar display costs one number per term.",
        uses: [
            "Teaching infinite products and slow convergence",
            "A historical route to pi before fast series",
            "Illustrating how error shrinks with more factors",
        ],
        references: [
            "Wallis, Arithmetica Infinitorum, 1656",
            "Finch, Mathematical Constants, Cambridge University Press, 2003",
        ],
        workedExample:
            "With two terms the product is (4/3)·(16/15) = 64/45, so the estimate is 128/45 ≈ 2.8444. Adding terms moves it toward pi ≈ 3.14159.",
    },
};

export default module;
