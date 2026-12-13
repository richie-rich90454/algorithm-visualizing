/**
 * exterior-algebra-wedge-product.ts - Multiply multivectors in an exterior algebra.
 *
 * A basis blade e_S is indexed by a set S of vector-space directions. The
 * wedge product is zero when the two sets overlap, and otherwise it is the
 * blade for the union, with a sign equal to (-1) raised to the number of
 * inversions between the two ordered index lists. Multiplying two
 * multivectors sums the signed contributions over every pair of blades.
 *
 * Time:  O(4^n) for n directions
 * Space: O(2^n)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A blade together with its coefficient. */
interface Term {
    mask: number;
    c: number;
}

/** Readable name of a basis blade, such as e13 or 1 for the scalar. */
function bladeName(mask: number, n: number): string {
    let out = "";
    for (let bit = 0; bit < n; bit += 1) {
        if ((mask & (1 << bit)) !== 0) {
            out += String(bit + 1);
        }
    }
    return out === "" ? "1" : `e${out}`;
}

/** One drawable blade cell. */
function C(index: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `blade-${index}`,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, blade: index },
    };
}

/** The wedge product generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { dim?: number; u?: Term[]; v?: Term[] } | null) ?? {};
    const n = Math.max(1, Math.min(5, Math.trunc(task.dim ?? 3)));
    const u = Array.isArray(task.u) ? task.u : [{ mask: 1, c: 1 }, { mask: 2, c: 2 }];
    const v = Array.isArray(task.v) ? task.v : [{ mask: 1, c: 1 }, { mask: 4, c: 1 }];

    const size = 1 << n;
    const result = new Map<number, number>();
    let step = 0;
    let activeA = -1;
    let activeB = -1;
    let sign = 1;

    const frame = (
        codeLineNumber: number,
        description: string,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let mask = 0; mask < size; mask += 1) {
            const value = result.get(mask) ?? 0;
            const state: EntityState =
                mask === activeA || mask === activeB
                    ? "comparing"
                    : value !== 0
                      ? "sorted"
                      : "idle";
            entities.push(
                C(mask, `${bladeName(mask, n)}${value === 0 ? "" : `:${value}`}`, state),
            );
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                bladeA: activeA < 0 ? "" : bladeName(activeA, n),
                bladeB: activeB < 0 ? "" : bladeName(activeB, n),
                sign,
                result: [...result.entries()]
                    .filter(([, value]) => value !== 0)
                    .sort((x, y) => x[0] - y[0])
                    .map(([mask, value]) => ({ name: bladeName(mask, n), coeff: value })),
                ...extra,
            },
        };
    };

    yield frame(0, `Read ${u.length} term(s) of u and ${v.length} term(s) of v over ${n} direction(s).`);

    for (const a of u) {
        for (const b of v) {
            activeA = a.mask;
            activeB = b.mask;
            yield frame(1, `Pair ${bladeName(a.mask, n)} with ${bladeName(b.mask, n)}.`);

            if ((a.mask & b.mask) !== 0) {
                sign = 1;
                yield frame(
                    2,
                    `${bladeName(a.mask, n)} and ${bladeName(b.mask, n)} share an index, so the product is zero.`,
                );
                continue;
            }

            let inversions = 0;
            for (let x = 0; x < n; x += 1) {
                if ((a.mask & (1 << x)) === 0) {
                    continue;
                }
                for (let y = 0; y < n; y += 1) {
                    if ((b.mask & (1 << y)) !== 0 && x > y) {
                        inversions += 1;
                    }
                }
            }
            sign = inversions % 2 === 0 ? 1 : -1;
            yield frame(
                3,
                `${inversions} inversion(s), so the sign is ${sign}.`,
            );

            const mask = a.mask | b.mask;
            const contribution = a.c * b.c * sign;
            result.set(mask, (result.get(mask) ?? 0) + contribution);
            yield frame(
                4,
                `Add ${a.c} * ${b.c} * ${sign} = ${contribution} to ${bladeName(mask, n)}.`,
            );
        }
    }

    activeA = -1;
    activeB = -1;
    for (const [mask, value] of [...result.entries()]) {
        if (value === 0) {
            result.delete(mask);
        }
    }
    yield frame(5, "Drop blades whose coefficient canceled to zero.");

    const terms = [...result.entries()]
        .sort((x, y) => x[0] - y[0])
        .map(([mask, value]) => `${value}*${bladeName(mask, n)}`);
    yield frame(
        6,
        `Done: the wedge product is ${terms.length === 0 ? "0" : terms.join(" + ")}.`,
        { final: true },
    );
}

/** The exterior algebra module. */
const module: AlgorithmModule = {
    id: "exterior-algebra-wedge-product",
    name: "Exterior Algebra Wedge Product",
    category: "math",
    complexity: { time: "O(4^n)", space: "O(2^n)" },
    defaultInput: {
        dim: 3,
        u: [{ mask: 1, c: 1 }, { mask: 2, c: 2 }],
        v: [{ mask: 1, c: 1 }, { mask: 4, c: 1 }],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the two multivectors over basis blades",
        "for each pair of blades A from u and B from v:",
        "if A and B share an index, their wedge product is zero",
        "count inversions to get the sign (-1)^k",
        "add coefficient a*b*sign to the blade A union B",
        "drop blades whose coefficient cancels to zero",
        "done: report the wedge product",
    ],
    education: {
        intuition:
            "The wedge product measures oriented area. Swapping two directions flips the orientation, so repeated directions vanish and out-of-order directions pick up a minus sign. Summing over all blade pairs is just distributing the product over the multivector components.",
        invariants: [
            "Each stored blade coefficient is the signed sum of contributions from pairs processed so far.",
            "The sign of a pair is (-1) raised to the inversion count of its index lists.",
            "A blade with a repeated index never receives a contribution.",
        ],
        correctness:
            "Bilinearity lets the algorithm distribute u ∧ v over all pairs of basis blades. For each pair, the exterior algebra rules give zero on overlap, the union blade otherwise, and the inversion parity gives exactly the required sign. Summing the contributions therefore equals the true wedge product, and deleting zero coefficients only removes terms that cancel.",
        complexityRationale:
            "There are up to 2^n blades in each multivector, so the double loop runs at most 4^n times, each costing O(n^2) for the inversion count. Storage for the result is one coefficient per basis blade, O(2^n).",
        uses: [
            "Differential forms and geometric algebra",
            "Oriented volume and determinant computations",
            "Exterior calculus in physics and graphics",
        ],
        references: [
            "Cartan, Leçons sur les invariants intégraux, 1922",
            "Flanders, Differential Forms with Applications to the Physical Sciences, 1963",
        ],
        workedExample:
            "With u = e1 + 2e2 and v = e1 + e3, the pair e1,e1 vanishes, e1,e3 gives e13, 2e2,e1 gives -2e12, and 2e2,e3 gives 2e23. The result is e13 - 2e12 + 2e23.",
    },
};

export default module;
