/**
 * proof-by-exhaustion.ts - Proof by Exhaustion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Checks a conjecture for every n up to a bound, then announces a proof. The
 * conjecture is Euler's polynomial n^2 + n + 41, which is prime for
 * n = 0 through 39. At n = 40 it equals 1681 = 41^2, so the first unchecked
 * case is exactly the counterexample. Checking finitely many cases is strong
 * evidence, never a proof for an infinite claim.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N^2) trial divisions in total, since C(n) is O(N^2)
 *   Space: O(N) for the displayed case cells
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each cell is one case n, labeled with n and C(n).
 *   - Passing cases are GREEN (sorted); the current case is YELLOW.
 *   - A counterexample is RED (error); unchecked cases stay GRAY.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Smallest divisor of value above one, or zero when value is prime. */
function smallestDivisor(value: number): number {
    if (value < 2) return 0;
    for (let d = 2; d * d <= value; d += 1) {
        if (value % d === 0) return d;
    }
    return 0;
}

function makeCells(
    bound: number,
    divisorOf: (n: number) => number,
    checked: number,
    current: number,
    counterexample: number,
): VisualEntity[] {
    return Array.from({ length: bound + 1 }, (_, n) => {
        const value = n * n + n + 41;
        const divisor = divisorOf(n);
        let state: EntityState = "idle";
        if (n === counterexample) state = "error";
        else if (n === current) state = "comparing";
        else if (n < checked) state = "sorted";
        return {
            id: `cell-${n}`,
            type: "cell" as const,
            label: `${n}:${value}${divisor ? `=${divisor}x` : ""}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { n, value, divisor },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bound?: number } | null) ?? {};
    const requested = Number(task.bound);
    const bound = Number.isFinite(requested)
        ? Math.max(0, Math.min(60, Math.trunc(requested)))
        : 39;

    const divisors = new Map<number, number>();
    for (let n = 0; n <= bound; n += 1) divisors.set(n, smallestDivisor(n * n + n + 41));
    const divisorOf = (n: number): number => divisors.get(n) ?? 0;

    let step = 0;
    let counterexample = -1;
    const snap = (
        line: number,
        description: string,
        current: number,
        checked: number,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(bound, divisorOf, checked, current, counterexample),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid" as const,
        meta: {
            bound,
            checked,
            counterexample,
            claimedProof: counterexample < 0 && checked > bound,
        },
    });

    yield snap(0, `Conjecture: n^2 + n + 41 is prime. Check n = 0 through ${bound}.`, -1, 0);
    step += 1;

    let checked = 0;
    for (let n = 0; n <= bound; n += 1) {
        const value = n * n + n + 41;
        yield snap(1, `Case n = ${n}: evaluate C(${n}) = ${value}.`, n, checked);
        step += 1;

        const limit = Math.floor(Math.sqrt(value));
        yield snap(2, `Trial-divide ${value} by d = 2 through ${limit}.`, n, checked);
        step += 1;

        const divisor = divisorOf(n);
        if (divisor !== 0) {
            counterexample = n;
            yield snap(
                3,
                `Counterexample: ${value} = ${divisor} x ${value / divisor}; the claim fails at n = ${n}.`,
                n,
                checked,
            );
            step += 1;
            break;
        }

        checked = n + 1;
        yield snap(3, `${value} has no divisor up to ${limit}, so case ${n} passes.`, n, checked);
        step += 1;
    }

    if (counterexample < 0) {
        yield snap(
            4,
            `All ${bound + 1} cases passed, so we announce a proof. It is only evidence: n = ${bound + 1} was never checked.`,
            -1,
            checked,
        );
    } else {
        yield snap(
            4,
            `Done: the conjecture is false at n = ${counterexample}; finite checking found it because the bound reached it.`,
            counterexample,
            checked,
        );
    }
}

const module: AlgorithmModule = {
    id: "proof-by-exhaustion",
    name: "Proof by Exhaustion",
    category: "math",
    complexity: { time: "O(N^2)", space: "O(N)" },
    defaultInput: { bound: 39 },
    visualType: "grid",
    run,
    pseudocode: [
        "fix the conjecture C(n) = n^2 + n + 41 and a bound N",
        "for n from zero to N",
        "trial-divide C(n) by every d from two to floor(sqrt(C(n)))",
        "record the verdict for n and stop if C(n) is composite",
        "done: if no case failed, announce a proof (only evidence); otherwise report the counterexample",
    ],
    education: {
        intuition:
            "If a statement holds for every case you can check, it is tempting to conclude it holds forever. This module does exactly that, honestly checking each case and then overclaiming. The polynomial n^2 + n + 41 is a famous trap: it is prime for the first forty values of n and composite at n = 40, where it equals 41 squared.",
        invariants: [
            "Every reported passing case was actually trial-divided up to its square root.",
            "Checked cases are exactly the prefix n = 0 through checked - 1.",
            "The announcement of a proof is made only after the bound is exhausted, and is never a valid proof.",
        ],
        correctness:
            "Trial division is exact: a number is prime exactly when no d with d*d <= value divides it, because a composite has a factor at most its square root. So each per-case verdict is correct. The leap from 'all N+1 cases' to 'all n' is the invalid step, and the counterexample at n = 40 shows the leap can fail one case past the bound.",
        complexityRationale:
            "Case n needs about sqrt(n^2) = n trial divisions, so cases zero through N cost O(N^2) in total. Storing one cell per case is O(N) space. A real proof of an infinite claim needs induction or another argument that covers every n, not more cases.",
        uses: [
            "Verifying a closed form on small cases before proving it",
            "Fuzzing or property testing as evidence, not proof",
            "Teaching the difference between verification and proof",
        ],
        references: [
            "Euler, polynomial n^2 + n + 41, discussed in many number theory texts",
            "Hardy and Wright, An Introduction to the Theory of Numbers",
            "Polya, How to Solve It, on plausible versus demonstrative reasoning",
        ],
        workedExample:
            "For n = 39, C(39) = 1601, which is prime. For n = 40, C(40) = 1681 = 41 x 41. With the default bound of 39 the algorithm sees only primes and announces a proof; with bound 40 it finds the counterexample immediately.",
    },
};

export default module;
