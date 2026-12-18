/**
 * rsa-accumulator.ts - RSA Cryptographic Accumulator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An accumulator compresses a whole set into one short value. With modulus N
 * and base g, the accumulator of a set of distinct primes is g raised to their
 * product modulo N. A membership witness is g raised to the product of every
 * other element, so a verifier only checks witness^element = accumulator.
 * Adding an element costs one exponentiation; deleting one uses the modular
 * inverse of the element modulo the totient that the holder of the
 * factorization knows.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log exponent) modular multiplications per update
 *   Space: O(1) beyond the stored scalars
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A two-row grid holds the modulus, base, product, accumulator, element,
 *     witness, verification flag, and totient.
 *   - The cell being computed is yellow; settled cells are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const LABELS = ["N", "g", "product", "A", "element", "witness", "check", "phi"];

/** Square-and-multiply modular exponentiation. */
function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1 % modulus;
    let b = ((base % modulus) + modulus) % modulus;
    let e = Math.abs(Math.floor(exponent));
    while (e > 0) {
        if (e % 2 === 1) {
            result = (result * b) % modulus;
        }
        b = (b * b) % modulus;
        e = Math.floor(e / 2);
    }
    return result;
}

/** Modular inverse by the extended Euclidean algorithm, or -1 if none exists. */
function modInverse(value: number, modulus: number): number {
    let oldR = ((value % modulus) + modulus) % modulus;
    let r = modulus;
    let oldS = 1;
    let s = 0;
    while (r !== 0) {
        const q = Math.floor(oldR / r);
        [oldR, r] = [r, oldR - q * r];
        [oldS, s] = [s, oldS - q * s];
    }
    return oldR === 1 ? ((oldS % modulus) + modulus) % modulus : -1;
}

/** Build the eight cells, coloring the indices in the active set. */
function makeCells(values: number[], active: Set<number>): VisualEntity[] {
    return values.map((value, index) => {
        const state: EntityState = active.has(index)
            ? "active"
            : index < 4 || active.size === 0
              ? "sorted"
              : "visited";
        return {
            id: `cell-${index}`,
            type: "cell" as const,
            label: `${LABELS[index] ?? String(index)}=${value}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: index < 4 ? 0 : 1, col: index % 4, index },
        };
    });
}

/** The RSA accumulator generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            modulus?: number;
            base?: number;
            elements?: number[];
            witness?: number;
            remove?: number;
        } | null) ?? {};
    const N = Math.max(15, Math.floor(Number(task.modulus ?? 3233)));
    const g = Math.max(2, Math.floor(Number(task.base ?? 5))) % N;
    const elements =
        Array.isArray(task.elements) && task.elements.length > 0
            ? task.elements.map((e) => Math.max(2, Math.floor(Number(e) || 2)))
            : [3, 5, 7];
    const witnessed = Math.max(2, Math.floor(Number(task.witness ?? 5)));
    const removed = Math.max(2, Math.floor(Number(task.remove ?? 7)));
    // The totient is known only to the accumulator manager in a real system.
    const phi = Math.max(1, Math.floor(Number((task as { phi?: number }).phi ?? 3120)));

    const product = elements.reduce((acc, e) => acc * e, 1);
    let accumulator = modPow(g, product, N);
    const witnessProduct = elements.filter((e) => e !== witnessed).reduce((acc, e) => acc * e, 1);
    const witness = modPow(g, witnessProduct, N);
    const check = modPow(witness, witnessed, N) === accumulator;

    const inverse = modInverse(removed, phi);
    const productAfter = elements.filter((e) => e !== removed).reduce((acc, e) => acc * e, 1);
    const accumulatorAfter = inverse > 0 ? modPow(accumulator, inverse, N) : accumulator;
    const witnessAfter = inverse > 0 ? modPow(witness, inverse, N) : witness;
    const checkAfter = modPow(witnessAfter, witnessed, N) === accumulatorAfter;

    const base = { modulus: N, phi, witnessed, removed };
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells([N, g, 1, g, witnessed, 0, 0, phi], new Set([0, 1])),
        edges: [],
        description: `Accumulator over modulus N = ${N} with base g = ${g} and empty product.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base, product: 1, accumulator: g, element: witnessed, witness: 0, check: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells([N, g, 1, g, witnessed, 0, 0, phi], new Set([2, 3])),
        edges: [],
        description: `Start the product at 1 and the accumulator at g = ${g}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...base, product: 1, accumulator: g, element: witnessed, witness: 0, check: false },
    };
    step += 1;

    let running = 1;
    let current = g;
    for (let i = 0; i < elements.length; i += 1) {
        const element = elements[i]!;
        running *= element;
        current = modPow(current, element, N);
        yield {
            stepNumber: step,
            entities: makeCells([N, g, running, current, element, 0, 0, phi], new Set([2, 3, 4])),
            edges: [],
            description: `Add ${element}: product ${running}, accumulator g^${running} mod N = ${current}.`,
            codeLineNumber: i === 0 ? 2 : 3,
            layout: "grid",
            meta: {
                ...base,
                product: running,
                accumulator: current,
                element,
                witness: 0,
                check: false,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells([N, g, product, accumulator, witnessed, witness, 0, phi], new Set([5])),
        edges: [],
        description: `Witness for ${witnessed} is g raised to the other elements: ${witness}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...base, product, accumulator, element: witnessed, witness, check: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            [N, g, product, accumulator, witnessed, witness, check ? 1 : 0, phi],
            new Set([6]),
        ),
        edges: [],
        description: `Verify witness^${witnessed} mod N equals the accumulator: ${check}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...base, product, accumulator, element: witnessed, witness, check },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            [N, g, productAfter, accumulatorAfter, removed, witness, check ? 1 : 0, phi],
            new Set([2, 3, 4]),
        ),
        edges: [],
        description: `Delete ${removed} by raising the accumulator to its inverse modulo phi: ${accumulatorAfter}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            ...base,
            product: productAfter,
            accumulator: accumulatorAfter,
            element: removed,
            witness,
            check,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            [
                N,
                g,
                productAfter,
                accumulatorAfter,
                witnessed,
                witnessAfter,
                checkAfter ? 1 : 0,
                phi,
            ],
            new Set([5]),
        ),
        edges: [],
        description: `Update the witness with the same inverse: ${witnessAfter}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            ...base,
            product: productAfter,
            accumulator: accumulatorAfter,
            element: witnessed,
            witness: witnessAfter,
            check: checkAfter,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            [
                N,
                g,
                productAfter,
                accumulatorAfter,
                witnessed,
                witnessAfter,
                checkAfter ? 1 : 0,
                phi,
            ],
            new Set(),
        ),
        edges: [],
        description: `Updated witness verifies against the updated accumulator: ${checkAfter}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: {
            ...base,
            product: productAfter,
            accumulator: accumulatorAfter,
            element: witnessed,
            witness: witnessAfter,
            check: checkAfter,
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A set can be huge, but often you only need to prove that one item is inside it. An accumulator squeezes the whole set into a single number by raising a base to the product of all members. To prove membership you show a second number built from everyone except you; raising it back to your own value reproduces the squeezed value. Because the modulus is chosen so factoring is hard, nobody can forge that second number without knowing the set.",
        invariants: [
            "The accumulator always equals the base raised to the product of the current set.",
            "A witness for x equals the base raised to the product of the set divided by x.",
            "Verification succeeds exactly when witness^x equals the accumulator.",
        ],
        correctness:
            "By construction the witness exponent is the product of every element except x, so raising the witness to x gives the full product and therefore the accumulator. Adding e multiplies the accumulator exponent by e and every old witness exponent by e as well. Deleting e divides the exponent by e, which is multiplication by the inverse of e modulo the totient, and the same inverse updates the witnesses. The identity is preserved by each update, so the final verification of the reduced set still succeeds.",
        complexityRationale:
            "Each add, delete, or witness update is one modular exponentiation, which costs O(log exponent) modular multiplications by square and multiply. No structure beyond a handful of scalars is retained, so the extra space is constant.",
        uses: [
            "Anonymous credentials and zero-knowledge membership proofs",
            "Certificate revocation without shipping every revoked serial",
            "Compact authenticated sets in blockchains and databases",
        ],
        references: [
            "Benaloh and de Mare, One-Way Accumulators: A Decentralized Alternative to Digital Signatures, EUROCRYPT 1993",
            "Camenisch and Lysyanskaya, Dynamic Accumulators and Application to Efficient Revocation of Anonymous Credentials, CRYPTO 2002",
        ],
        workedExample:
            "With N = 3233, g = 5, and the set {3, 5, 7}, the product is 105 and the accumulator is 5^105 mod 3233. The witness for 5 is 5^(3*7) = 5^21 mod 3233, and raising it to the fifth power reproduces the accumulator. Deleting 7 uses the inverse of 7 modulo the totient to shrink both the accumulator and the witness, and the fifth power check still holds.",
    },
    id: "rsa-accumulator",
    name: "RSA Accumulator",
    category: "cryptography-security",
    complexity: { time: "O(log exponent) per update", space: "O(1)" },
    defaultInput: { modulus: 3233, base: 5, elements: [3, 5, 7], witness: 5, remove: 7, phi: 3120 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose a modulus N and a base g coprime to N",
        "start the product at one and the accumulator at g",
        "to add an element, raise the accumulator to that element",
        "multiply the element into the accumulated product",
        "to prove membership, raise g to the product of all other elements",
        "a verifier checks the witness raised to the element equals the accumulator",
        "to delete an element, raise the accumulator to its modular inverse",
        "update the remaining witnesses with the same modular inverse",
        "done: confirm the updated witness still verifies",
    ],
};

export default module;
