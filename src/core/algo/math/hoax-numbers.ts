/**
 * hoax-numbers.ts - Hoax numbers up to a limit.
 *
 * A composite number is a hoax number when the sum of its decimal digits
 * equals the sum of the decimal digits of its distinct prime factors. For
 * example 22 = 2 * 11 has digit sum 4, and 2 + (1 + 1) = 4. Unlike Smith
 * numbers, repeated prime factors are counted only once.
 *
 *   Time:  O(limit * sqrt(limit))
 *   Space: O(limit) for the reported list
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function digitSum(value: number): number {
    let sum = 0;
    let rest = value;
    while (rest > 0) {
        sum += rest % 10;
        rest = Math.floor(rest / 10);
    }
    return sum;
}

function distinctPrimeFactors(value: number): number[] {
    const factors: number[] = [];
    let rest = value;
    for (let p = 2; p * p <= rest; p += 1) {
        if (rest % p === 0) {
            factors.push(p);
            while (rest % p === 0) rest /= p;
        }
    }
    if (rest > 1) factors.push(rest);
    return factors;
}

function bars(values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value}`,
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
    const task = (input as { limit?: number } | null) ?? {};
    const requested = typeof task.limit === "number" && Number.isFinite(task.limit) ? Math.trunc(task.limit) : 100;
    const limit = Math.max(2, Math.min(500, requested));

    const hoaxes: number[] = [];
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: bars(hoaxes, hoaxes.length - 1),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta,
    });

    yield frame(`Start the search for hoax numbers up to ${limit}.`, 0, { limit, hoaxes: [] });
    step += 1;

    for (let n = 2; n <= limit; n += 1) {
        yield frame(`Test ${n} of ${limit}.`, 1, { n, hoaxes: hoaxes.slice() });
        step += 1;

        const factors = distinctPrimeFactors(n);
        yield frame(`${n} has distinct prime factors ${factors.join(", ")}.`, 2, {
            n,
            factors,
            hoaxes: hoaxes.slice(),
        });
        step += 1;

        const prime = factors.length === 1 && factors[0] === n;
        if (prime) {
            yield frame(`${n} is prime, so it cannot be a hoax number.`, 3, {
                n,
                factors,
                hoaxes: hoaxes.slice(),
            });
            step += 1;
            continue;
        }

        const nSum = digitSum(n);
        const factorSum = factors.reduce((sum, factor) => sum + digitSum(factor), 0);
        yield frame(
            `Compare digit sums: ${n} gives ${nSum}, while its factors give ${factorSum}.`,
            4,
            { n, factors, digitSum: nSum, factorDigitSum: factorSum, hoaxes: hoaxes.slice() },
        );
        step += 1;

        if (nSum === factorSum) {
            hoaxes.push(n);
            yield frame(`${n} is a hoax number; append it to the list.`, 5, {
                n,
                factors,
                digitSum: nSum,
                factorDigitSum: factorSum,
                hoaxes: hoaxes.slice(),
            });
            step += 1;
        }
    }

    yield frame(`Done: ${hoaxes.length} hoax number(s) up to ${limit}: ${hoaxes.join(", ")}.`, 6, {
        limit,
        hoaxes: hoaxes.slice(),
    });
}

const module: AlgorithmModule = {
    id: "hoax-numbers",
    name: "Hoax Numbers",
    category: "math",
    complexity: { time: "O(limit * sqrt(limit))", space: "O(limit)" },
    defaultInput: { limit: 100 },
    visualType: "array",
    run,
    pseudocode: [
        "start with the limit N and an empty list of hoax numbers",
        "for each n from 2 to N:",
        "collect the distinct prime factors of n",
        "skip n if it is prime",
        "compare the digit sum of n with the digit sum of its distinct prime factors",
        "append n to the list when the two sums are equal",
        "done: report every hoax number up to N",
    ],
    education: {
        intuition:
            "Smith numbers compare the digit sum of a composite with the digit sum of its prime factors counted with multiplicity. A hoax number uses the same comparison but counts each distinct prime only once, which makes the property rarer and the search a bit more delicate. Factoring each candidate and adding decimal digits is all the work required.",
        invariants: [
            "Every number in the reported list is composite.",
            "For every reported number, the digit sum equals the sum of the digit sums of its distinct prime factors.",
            "The prime factors found by trial division are distinct and multiply back to the candidate.",
        ],
        correctness:
            "Trial division removes each prime factor completely before moving on, so the collected list contains every distinct prime factor exactly once. A number is prime exactly when the list is the single entry n itself, which is why that case is skipped. The comparison of digit sums is the definition of a hoax number, so the list contains exactly the qualifying composites up to the limit.",
        complexityRationale:
            "Factoring one number by trial division costs at most the square root of that number, so the whole scan is bounded by N times the square root of N. The only storage that grows with the input is the list of hoax numbers.",
        uses: [
            "Recreational number theory and digit-sum puzzles",
            "Exercising factoring and decimal-digit routines",
            "Comparing multiplicative and digit-based invariants",
        ],
        references: [
            "Sloane, The On-Line Encyclopedia of Integer Sequences, sequence A019506 (hoax numbers)",
            "Ribenboim, The New Book of Prime Number Records, Springer, 1996",
        ],
        workedExample:
            "For 84 the distinct prime factors are 2, 3, and 7. The digit sum of 84 is 12, and 2 + 3 + 7 = 12, so 84 is a hoax number. For 22 the factors are 2 and 11, giving 2 + (1 + 1) = 4, which matches the digit sum 2 + 2 = 4.",
    },
};

export default module;
