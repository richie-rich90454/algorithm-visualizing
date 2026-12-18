import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
function C(
    r: number,
    c: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${r}-${c}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: r, col: c },
    };
}
/**
 * shamir-secret-sharing – Shamir Secret Sharing.
 * Deals f(x) = s + c1 x (+...); any threshold points rebuild s.
 * Default s=7 mod 13, f=7+3x, shares (1,10),(2,0),(3,3).
 */
function isPrime(n: number): boolean {
    if (n < 2) return false;
    for (let d = 2; d * d <= n; d += 1) if (n % d === 0) return false;
    return true;
}
function modInv(a: number, p: number): number {
    const v = ((a % p) + p) % p;
    for (let x = 1; x < p; x += 1) if ((v * x) % p === 1) return x;
    return 0;
}
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { secret?: number; mod?: number } | null) ?? {};
    const s = typeof t.secret === "number" ? Math.trunc(t.secret) : 7;
    const p = Math.min(100000, Math.max(2, typeof t.mod === "number" ? Math.trunc(t.mod) : 13));
    const c1 = 3;
    let step = 0;
    if (!(p >= 2) || !isPrime(p) || !(s >= 0) || s >= p) {
        yield {
            stepNumber: 0,
            entities: [C(0, 0, "bad?", 0, "highlight")],
            edges: [],
            description: `Degenerate (needs prime mod and 0 <= secret < mod).`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    yield {
        stepNumber: step,
        entities: [C(0, 0, `s=${s}`, s, "highlight"), C(0, 1, `mod=${p}`, p, "idle")],
        edges: [],
        description: `Secret ${s} mod ${p}, threshold 2: f(x) = ${s}+${c1}x.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { step },
    };
    step += 1;
    const shares: Array<[number, number]> = [];
    for (let x = 1; x <= 3; x += 1) shares.push([x, (s + c1 * x) % p]);
    for (let i = 0; i < shares.length; i += 1) {
        const [x, y] = shares[i] as [number, number];
        yield {
            stepNumber: step,
            entities: shares
                .slice(0, i + 1)
                .map(([sx, sy], j) =>
                    C(0, j, `(${sx},${sy})`, sy, j === i ? "comparing" : "sorted"),
                ),
            edges: [],
            description: `Share ${i + 1}: f(${x}) = ${y}.`,
            codeLineNumber: i % 2 === 0 ? 1 : 2,
            layout: "grid",
            meta: { x, y },
        };
        step += 1;
    }
    const [x0, y0] = shares[0] as [number, number];
    const [x1, y1] = shares[1] as [number, number];
    const l0 = (((((0 - x1) % p) + p) % p) * modInv((((x0 - x1) % p) + p) % p, p)) % p;
    const l1 = (((((0 - x0) % p) + p) % p) * modInv((((x1 - x0) % p) + p) % p, p)) % p;
    yield {
        stepNumber: step,
        entities: [C(0, 0, `L0=${l0}`, l0, "comparing"), C(0, 1, `L1=${l1}`, l1, "comparing")],
        edges: [],
        description: `Lagrange at 0: L0=${l0}, L1=${l1}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { l0, l1 },
    };
    step += 1;
    const rec = (y0 * l0 + y1 * l1) % p;
    yield {
        stepNumber: step,
        entities: [C(0, 0, `s=${rec}`, rec, "sorted")],
        edges: [],
        description: `Rebuilt ${y0}x${l0} + ${y1}x${l1} = ${rec} mod ${p} – secret recovered.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rec },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "Shamir secret sharing hides a secret by making it the constant term of a random polynomial over a finite field. Each participant receives a point on the polynomial, and any threshold number of points can reconstruct it by Lagrange interpolation. Fewer points leave the secret undetermined, giving information-theoretic security.",
        invariants: [
            "The secret is the value f(0) of a degree t-1 polynomial.",
            "Every share is a distinct nonzero x with the value f(x).",
            "Any t shares uniquely determine f and hence the secret.",
        ],
        correctness:
            "A polynomial of degree t-1 is uniquely determined by t points, so Lagrange interpolation from t shares reconstructs f and evaluating at 0 recovers the secret. With fewer than t shares the remaining coefficients are unconstrained, so no information about f(0) is revealed. This is exactly the threshold property.",
        complexityRationale:
            "Interpolating t shares with Lagrange weights costs O(t^2) field operations. Storing the shares uses O(n) space for n participants.",
        uses: [
            "Distributing signing keys across multiple parties",
            "Threshold decryption and multi-party computation",
            "Protecting backups so no single holder can reconstruct",
        ],
        references: [
            "Shamir, How to share a secret (1979)",
            "Menezes et al., Handbook of Applied Cryptography, Chapter 12",
        ],
        workedExample:
            "Hide secret 7 mod 13 in a line f(x) = 7 + a*x with random a. Any two shares (x1, f(x1)), (x2, f(x2)) determine the line, and Lagrange interpolation at 0 returns f(0) = 7.",
    },
    id: "shamir-secret-sharing",
    name: "Shamir Secret Sharing",
    category: "math",
    complexity: { time: "O(t^2)", space: "O(n)" },
    defaultInput: { secret: 7, mod: 13 },
    visualType: "grid",
    run,
    pseudocode: [
        "hide the secret as f(0) of a random line mod p",
        "for each x compute f(x)",
        "hand out shares (x, f(x))",
        "rebuild the Lagrange weights at 0",
        "combine shares into the recovered secret; done: it matches the secret",
    ],
};
export default module;
