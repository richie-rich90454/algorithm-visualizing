/**
 * minkowski-question-mark.ts - Minkowski's question mark function.
 *
 * The question mark function maps a real x in [0, 1] to a dyadic rational by
 * reading its continued fraction [0; a1, a2, ...]:
 *
 *   ?(x) = sum over k of (-1)^(k+1) * 2^(-(a1 + ... + ak - 1)).
 *
 * It sends the rationals to the dyadics, maps the golden ratio to a periodic
 * binary value, and turns the Stern-Brocot ordering into the usual order on
 * the binary tree. This module evaluates it exactly with big integers.
 *
 * Time:  O(log q) continued-fraction steps, O(S) bit work for S = sum of terms.
 * Space: O(S) bits for the dyadic numerator.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function gcd(a: bigint, b: bigint): bigint {
    let x = a < 0n ? -a : a;
    let y = b < 0n ? -b : b;
    while (y > 0n) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

function continuedFraction(p: number, q: number): number[] {
    const out: number[] = [];
    let a = p;
    let b = q;
    while (b > 0) {
        out.push(Math.floor(a / b));
        const t = a % b;
        a = b;
        b = t;
    }
    return out;
}

function cell(index: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cf-${index}`,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { col: index },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { numerator?: number; denominator?: number } | null) ?? {};
    const numerator = typeof task.numerator === "number" ? Math.trunc(task.numerator) : 3;
    const denominator = typeof task.denominator === "number" ? Math.trunc(task.denominator) : 8;
    let step = 0;

    if (
        !Number.isFinite(numerator) ||
        !Number.isFinite(denominator) ||
        denominator <= 0 ||
        denominator > 1000000 ||
        numerator < 0 ||
        numerator > denominator
    ) {
        yield {
            stepNumber: 0,
            entities: [cell(0, "bad?", "highlight")],
            edges: [],
            description: "Degenerate input: need 0 <= numerator <= denominator <= 1000000.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { value: null },
        };
        return;
    }

    const coefficients = continuedFraction(numerator, denominator);
    const terms = coefficients.slice(1);
    const total = terms.reduce((a, b) => a + b, 0);
    let acc = 0n;
    let prefix = 0;
    const partials: Array<{ num: bigint; den: bigint }> = [];

    if (numerator === denominator) {
        acc = 1n;
    } else {
        for (let j = 0; j < terms.length; j += 1) {
            prefix += terms[j]!;
            const exponent = Math.max(0, total - (prefix - 1));
            const term = 1n << BigInt(exponent);
            acc += j % 2 === 0 ? term : -term;
            const den = 1n << BigInt(prefix);
            const g = gcd(acc < 0n ? -acc : acc, den) || 1n;
            partials.push({ num: acc / g, den: den / g });
        }
    }

    const denominatorValue = 1n << BigInt(total);
    const g = gcd(acc < 0n ? -acc : acc, denominatorValue) || 1n;
    const valueNum = acc / g;
    const valueDen = denominatorValue / g;

    const frame = (
        description: string,
        codeLineNumber: number,
        hot: number,
        extra: VisualFrame["meta"],
    ): VisualFrame => ({
        stepNumber: step,
        entities: coefficients.map((c, i) =>
            cell(i, String(c), i === hot ? "comparing" : i < hot ? "sorted" : "idle"),
        ),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            cf: coefficients,
            terms,
            valueNum: valueNum.toString(),
            valueDen: valueDen.toString(),
            ...extra,
        },
    });

    yield frame(
        `Question mark of ${numerator}/${denominator}: continued fraction [${coefficients.join("; ")}].`,
        0,
        -1,
        {},
    );
    step += 1;

    yield frame(`Euclidean expansion gives [${coefficients.join("; ")}].`, 1, -1, {});
    step += 1;

    yield frame(`Drop the integer part: terms [${terms.join(", ")}] sum to ${total}.`, 2, -1, {});
    step += 1;

    for (let j = 0; j < partials.length; j += 1) {
        const part = partials[j]!;
        yield frame(
            `After term ${terms[j]} the dyadic partial value is ${part.num}/${part.den}.`,
            3,
            j + 1,
            { partialNum: part.num.toString(), partialDen: part.den.toString() },
        );
        step += 1;
    }

    yield frame(`Reduce ${acc}/${denominatorValue} by gcd ${g}.`, 4, coefficients.length, {});
    step += 1;

    yield frame(
        `Done: ?(${numerator}/${denominator}) = ${valueNum}/${valueDen}.`,
        5,
        coefficients.length,
        {},
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Continued fractions describe a number by a staircase of integer quotients. The question mark function walks that staircase and places the number in a binary tree: the first quotient controls a run of binary digits, the next quotient a run in the opposite direction, and so on. Rationals have finite staircases, so they land exactly on dyadic fractions.",
        invariants: [
            "Each partial value stays between zero and one for inputs in [0, 1].",
            "The denominator of every partial value is a power of two before reduction, and remains a power of two after reduction.",
            "The sign of each term alternates, so the partial sums bracket the final value.",
        ],
        correctness:
            "The defining series converges absolutely because the exponents are nondecreasing and each tail is bounded by a power of two. Evaluating the finite continued fraction term by term with a common denominator of 2^S, where S is the sum of the terms, reproduces the series exactly. Alternating partial sums with decreasing magnitudes stay within [0, 1]. The final big-integer fraction is therefore the exact value of the question mark function at the input rational.",
        complexityRationale:
            "The Euclidean algorithm produces O(log q) continued-fraction terms. Placing each term into a common dyadic denominator uses shifts of total width S, the sum of the terms, which can be as large as q in the worst case, so the bit complexity is O(S) with big integers. The stored numerator and history take O(S) bits.",
        uses: [
            "Mapping continued fractions to binary expansions",
            "Studying the Stern-Brocot and Calkin-Wilf trees",
            "Constructing singular functions with unusual derivative behavior",
            "A bridge between rational enumeration and dyadic grids",
        ],
        references: [
            "Minkowski, Zur Geometrie der Zahlen, 1904",
            "Stern, Ueber eine zahlentheoretische Funktion, 1858",
            "Vepstas, The Minkowski Question Mark, the Modular Group, and Its Higher Dimensional Generalizations, 2004",
        ],
        workedExample:
            "For 2/5 the continued fraction is [0; 2, 2]. The first term contributes 1/2. The second contributes minus 2^-(2+2-1) = 1/8. The result is 3/8, a dyadic rational, matching the binary value 0.011.",
    },
    id: "minkowski-question-mark",
    name: "Minkowski Question Mark",
    category: "math",
    complexity: { time: "O(log q + S)", space: "O(S) bits" },
    defaultInput: { numerator: 3, denominator: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "read p over q with p between zero and q",
        "expand the fraction by the Euclidean algorithm",
        "drop the integer part, keeping the continued-fraction terms",
        "for each term add a signed power of two to the running dyadic value",
        "reduce the accumulated fraction",
        "done: report the exact question mark value",
    ],
};

export default module;
