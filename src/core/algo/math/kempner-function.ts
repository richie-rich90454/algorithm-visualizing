/**
 * kempner-function.ts - Kempner Function
 *
 * K(n) is the smallest m such that n divides m!. Factoring n into prime
 * powers p^a turns the question into one small search per prime power: the
 * exponent of p in m! grows by one for every factor of p in m, so the first m
 * whose accumulated exponent reaches a is that prime power's requirement.
 * The largest requirement over all prime powers is K(n).
 *
 * Time:  O(sqrt(n) + sum over prime powers of p*a*log(p*a)).
 * Space: O(log n) for the factorization and progress rows.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Progress {
    prime: number;
    power: number;
    m: number;
    exponent: number;
    history: string[];
}

function factorize(n: number): [number, number][] {
    const factors: [number, number][] = [];
    let rest = n;
    for (let p = 2; p * p <= rest; p += p === 2 ? 1 : 2) {
        let exponent = 0;
        while (rest % p === 0) {
            rest = Math.floor(rest / p);
            exponent += 1;
        }
        if (exponent > 0) factors.push([p, exponent]);
    }
    if (rest > 1) factors.push([rest, 1]);
    return factors;
}

function cell(
    id: string,
    row: number,
    col: number,
    label: string,
    value: number | string,
    state: EntityState,
): VisualEntity {
    return {
        id,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

/** The Kempner function generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n =
        typeof task.n === "number" && Number.isFinite(task.n)
            ? Math.min(100000, Math.max(1, Math.floor(task.n)))
            : 72;
    const factors = n === 1 ? [] : factorize(n);
    const progress: Progress[] = factors.map(([prime, power]) => ({
        prime,
        power,
        m: 0,
        exponent: 0,
        history: [],
    }));
    const requirements: (number | null)[] = factors.map(() => null);

    const display = (activeRow: number, result: number | null): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        factors.forEach(([prime, power], index) => {
            cells.push(
                cell(
                    `factor-${index}`,
                    0,
                    index,
                    `${prime}^${power}`,
                    prime ** power,
                    index === activeRow ? "highlight" : "idle",
                ),
            );
        });
        progress.forEach((row, index) => {
            row.history.forEach((entry, col) => {
                cells.push(
                    cell(
                        `row-${index}-${col}`,
                        1 + index,
                        col,
                        entry,
                        col,
                        index === activeRow ? "comparing" : "visited",
                    ),
                );
            });
        });
        if (result !== null)
            cells.push(cell("result", 1 + factors.length, 0, `K=${result}`, result, "sorted"));
        if (cells.length === 0) cells.push(cell("n", 0, 0, `n=${n}`, n, "idle"));
        return cells;
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: display(-1, null),
        edges: [],
        description:
            n === 1
                ? "n = 1 divides every factorial, so the answer is 1."
                : `Factoring ${n} into ${factors.map(([p, a]) => `${p}^${a}`).join(" * ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, factors, requirements },
    };
    step += 1;

    for (let index = 0; index < factors.length; index += 1) {
        const row = progress[index];
        if (!row) continue;
        row.m = 1;
        row.exponent = 0;
        row.history = [`m=1,e=0`];
        yield {
            stepNumber: step,
            entities: display(index, null),
            edges: [],
            description: `For ${row.prime}^${row.power}, start at m = 1 with exponent 0.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n, factors, requirements },
        };
        step += 1;

        while (row.exponent < row.power) {
            const before = row.exponent;
            let q = row.m;
            while (q % row.prime === 0) {
                row.exponent += 1;
                q = Math.floor(q / row.prime);
            }
            const added = row.exponent - before;
            row.history.push(`m=${row.m},e=${row.exponent}`);
            yield {
                stepNumber: step,
                entities: display(index, null),
                edges: [],
                description: `m = ${row.m} contributes ${added} factor(s) of ${row.prime}, so e = ${row.exponent}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { n, factors, requirements },
            };
            step += 1;
            if (row.exponent < row.power) {
                yield {
                    stepNumber: step,
                    entities: display(index, null),
                    edges: [],
                    description: `Exponent ${row.exponent} is below ${row.power}, so increase m to ${row.m + 1}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { n, factors, requirements },
                };
                step += 1;
                row.m += 1;
            }
        }

        requirements[index] = row.m;
        yield {
            stepNumber: step,
            entities: display(index, null),
            edges: [],
            description: `${row.prime}^${row.power} first divides ${row.m}! so its requirement is ${row.m}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { n, factors, requirements },
        };
        step += 1;
    }

    const finished = requirements.filter((value): value is number => value !== null);
    const k = finished.length > 0 ? Math.max(...finished) : 1;
    yield {
        stepNumber: step,
        entities: display(-1, k),
        edges: [],
        description: `The largest requirement is ${k}, so K(${n}) = ${k}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { n, factors, requirements, k },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: display(-1, k),
        edges: [],
        description: `Done: ${k}! is divisible by ${n} and no smaller factorial is.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { n, factors, requirements, k },
    };
}

/** The Kempner function module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "To make n divide m!, every prime power p^a in n must be supplied by the factors of 1 through m. A multiple of p adds one p, a multiple of p^2 adds another, and so on. Each prime power therefore has its own smallest m, and the largest of those is the answer.",
        invariants: [
            "The accumulated exponent for a prime equals v_p(m!), the exact exponent of p in m!.",
            "A prime power's search stops at the first m whose exponent reaches its target a.",
            "The final answer is the maximum over independent prime-power requirements.",
        ],
        correctness:
            "By unique factorization, n divides m! exactly when every p^a in n divides m!, which happens exactly when v_p(m!) is at least a for each prime power. The inner loop accumulates v_p(1) + ... + v_p(m), so it reaches a at the smallest valid m for that prime power. Taking the maximum over prime powers gives the smallest m that satisfies all of them at once, which is K(n).",
        complexityRationale:
            "Trial division factors n in O(sqrt n). For a prime power p^a the search runs to at most p*a values of m, and each value costs O(log m) divisions, so the total is small compared with n. Storing the factorization and one history row per prime power uses O(log n) space.",
        uses: [
            "Determining divisibility of factorials without computing them",
            "Constructing small moduli for combinatorial identities",
            "Teaching p-adic valuations and Legendre's formula",
        ],
        references: [
            "Kempner, Concerning the smallest integer m! divisible by a given integer n, American Mathematical Monthly, 1918",
            "OEIS A002034: Kempner numbers",
            "Hardy and Wright, An Introduction to the Theory of Numbers, Chapter 1",
        ],
        workedExample:
            "For n = 72 = 2^3 * 3^2: v_2(m!) reaches 3 at m = 4 (4! = 24 has three factors of 2), and v_3(m!) reaches 2 at m = 6 (6! has two factors of 3). The larger requirement is 6, and indeed 6! = 720 = 10 * 72.",
    },
    id: "kempner-function",
    name: "Kempner Function",
    category: "math",
    complexity: { time: "O(sqrt(n) + K(n) log K(n))", space: "O(log n)" },
    defaultInput: { n: 72 },
    visualType: "grid",
    run,
    pseudocode: [
        "read n and factor it into prime powers p^a",
        "for each prime power, start m = 1 and exponent e = 0",
        "add the exponent of p in m to e",
        "while e < a, increase m and repeat",
        "the first m that reaches e >= a is this prime power's requirement",
        "take the largest requirement over all prime powers",
        "done: that maximum is K(n), the least m with n dividing m!",
    ],
};

export default module;
