import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { q?: number; n?: number } | null) ?? {};
    const rawQ = typeof task.q === "number" ? task.q : 0.5;
    const rawN = typeof task.n === "number" ? Math.trunc(task.n) : 6;
    const q = rawQ > 0 && rawQ < 1 ? rawQ : 0.5;
    const limit = rawN >= 1 && rawN <= 8 ? rawN : 6;

    const terms: Array<{ n: number; exponent: number; term: number }> = [];
    let sum = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active = -1,
        activeState: EntityState = "comparing",
    ): VisualFrame => {
        const entities: VisualEntity[] =
            terms.length === 0
                ? [
                      {
                          id: "info",
                          type: "bar" as const,
                          label: `q=${q}`,
                          value: 1,
                          state: "idle",
                          x: 0,
                          y: 0,
                          width: 0,
                          height: 0,
                          metadata: { index: 0 },
                      },
                  ]
                : terms.map((entry, index) => ({
                      id: `bar-${index}`,
                      type: "bar" as const,
                      label: `n=${entry.n}`,
                      value: entry.term,
                      state: index === active ? activeState : "sorted",
                      x: 0,
                      y: 0,
                      width: 0,
                      height: 0,
                      metadata: { index, n: entry.n, exponent: entry.exponent },
                  }));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { q, limit, theta: sum, terms: terms.length },
        };
    };

    yield frame(`Choose q = ${q} and truncate the theta series at N = ${limit}.`, 0);

    for (let n = -limit; n <= limit; n += 1) {
        const exponent = n * n;
        yield frame(`n = ${n}: the exponent is n² = ${exponent}.`, 1);

        const term = q ** exponent;
        terms.push({ n, exponent, term });
        yield frame(`n = ${n}: q^${exponent} = ${term}.`, 2, terms.length - 1);

        sum += term;
        yield frame(`Add the term; the partial sum is ${sum}.`, 3, terms.length - 1, "highlight");

        if (n > 0) {
            yield frame(
                `n = ${n} and n = ${-n} share the exponent ${exponent}, so their terms are equal.`,
                4,
                terms.length - 1,
            );
        }
    }

    yield frame(`Done: the partial sum ${sum} approximates θ₃(${q}).`, 5, -1, "sorted");
}

const module: AlgorithmModule = {
    id: "jacobi-theta-function",
    name: "Jacobi Theta Function",
    category: "math",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: { q: 0.5, n: 6 },
    visualType: "array",
    run,
    pseudocode: [
        "choose q with 0 < q < 1 and a truncation N",
        "for each n from −N to N compute the exponent n²",
        "raise q to that exponent to get the term",
        "add the term to the running sum",
        "note that n and −n give the same term, so half the powers suffice",
        "done: the partial sum approximates θ₃(q)",
    ],
    education: {
        intuition:
            "The Jacobi theta function θ₃(q) is the sum of q raised to every perfect square, q^(n²), over all integers n. Because q lies between 0 and 1, the terms shrink very quickly and a short symmetric range of n already gives an accurate value.",
        invariants: [
            "The partial sum over −N to N includes exactly the exponents 0, 1, 4, ..., N², each twice except 0.",
            "Every term is positive, so the partial sums increase as N grows.",
            "The term for n equals the term for −n.",
        ],
        correctness:
            "The definition is an absolutely convergent series for 0 < q < 1, so reordering or grouping terms does not change its value. Truncating at N omits only terms q^(n²) with |n| > N, each at most q^((N+1)²), which bounds the truncation error by 2 q^((N+1)²) / (1 − q^(2N+3)). The generated sum is therefore the exact N-th partial sum of θ₃.",
        complexityRationale:
            "The loop visits 2N + 1 exponents and performs one power and one addition each, so time is O(N). Storing the terms for the frame entities also takes O(N) space; the truncation error falls geometrically in N².",
        uses: [
            "Computing elliptic and modular functions",
            "Approximating lattice sums in statistical mechanics",
            "High-precision constants such as π and the lemniscate constant",
        ],
        references: [
            "Jacobi, Fundamenta Nova Theoriae Functionum Ellipticarum, 1829",
            "Whittaker and Watson, A Course of Modern Analysis, 1927 (Chapter 21)",
            "Abramowitz and Stegun, Handbook of Mathematical Functions, Section 16.27",
        ],
        workedExample:
            "For q = 0.5 and N = 1 the sum is 0.5 + 1 + 0.5 = 2. Increasing N to 6 adds q^4, q^9, and so on, moving the value toward the true θ₃(0.5) ≈ 2.1289.",
    },
};

export default module;
