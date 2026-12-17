import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
function N(
    id: string,
    label: string,
    x: number,
    y: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [x, y],
        state,
        x: x * 30,
        y: -y * 30,
        width: 0,
        height: 0,
        metadata: { index: id },
    };
}
/**
 * elliptic-curve-point-addition – EC Point Addition.
 * Chord-and-tangent on y^2 = x^3+2x+2 over F_17.
 * Default P(5,1)+Q(6,3) = R(10,6). Time O(log p), space O(1).
 */
function modInv(a: number, p: number): number {
    const v = ((a % p) + p) % p;
    for (let x = 1; x < p; x += 1) if ((v * x) % p === 1) return x;
    return 0;
}
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { px?: number; py?: number; qx?: number; qy?: number } | null) ?? {};
    const p = 17,
        A = 2,
        B = 2;
    const reduce = (v: number): number => ((Math.trunc(v) % p) + p) % p;
    const px = reduce(typeof t.px === "number" ? t.px : 5);
    const py = reduce(typeof t.py === "number" ? t.py : 1);
    const qx = reduce(typeof t.qx === "number" ? t.qx : 6);
    const qy = reduce(typeof t.qy === "number" ? t.qy : 3);
    let step = 0;
    const onCurve = (x: number, y: number): boolean =>
        (((y * y) % p) + p) % p === (((((x * x) % p) * x + A * x + B) % p) + p) % p;
    if (!onCurve(px, py) || !onCurve(qx, qy)) {
        yield {
            stepNumber: 0,
            entities: [N("P", `P(${px},${py})`, px, py, "highlight")],
            edges: [],
            description: `Point off curve – degenerate input.`,
            codeLineNumber: 0,
            layout: "point",
            meta: { step },
        };
        return;
    }
    yield {
        stepNumber: step,
        entities: [N("P", `P(${px},${py})`, px, py, "comparing")],
        edges: [],
        description: `Curve y^2 = x^3+2x+2 over F_17; P = (${px},${py}).`,
        codeLineNumber: 0,
        layout: "point",
        meta: { step },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [
            N("P", `P(${px},${py})`, px, py, "idle"),
            N("Q", `Q(${qx},${qy})`, qx, qy, "comparing"),
        ],
        edges: [],
        description: `Q = (${qx},${qy}) – draw the chord P-Q.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { step },
    };
    step += 1;
    if (px === qx && (py + qy) % p === 0) {
        yield {
            stepNumber: step,
            entities: [
                N("P", `P(${px},${py})`, px, py, "swapped"),
                N("Q", `Q(${qx},${qy})`, qx, qy, "swapped"),
            ],
            edges: [],
            description: `Vertical chord – sum is the point at infinity.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { infinity: true },
        };
        return;
    }
    let lam: number;
    if (px === qx) {
        const den = (2 * py) % p;
        if (((den % p) + p) % p === 0) {
            yield {
                stepNumber: step,
                entities: [N("P", `P(${px},${py})`, px, py, "swapped")],
                edges: [],
                description: `Tangent vertical – sum is infinity.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { infinity: true },
            };
            return;
        }
        lam = (((((3 * px * px + A) % p) * modInv(den, p)) % p) + p) % p;
    } else {
        lam = (((((qy - py) % p) + p) % p) * modInv((((qx - px) % p) + p) % p, p)) % p;
    }
    yield {
        stepNumber: step,
        entities: [
            N("P", `P(${px},${py})`, px, py, "comparing"),
            N("Q", `Q(${qx},${qy})`, qx, qy, "comparing"),
        ],
        edges: [],
        description: `Slope λ = ${lam} mod ${p}.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { lam },
    };
    step += 1;
    const rx = (((lam * lam - px - qx) % p) + p) % p;
    const ry = (((lam * (px - rx) - py) % p) + p) % p;
    yield {
        stepNumber: step,
        entities: [
            N("P", `P(${px},${py})`, px, py, "idle"),
            N("Q", `Q(${qx},${qy})`, qx, qy, "idle"),
            N("R", `R(${rx},${ry})`, rx, ry, "highlight"),
        ],
        edges: [],
        description: `R = (${rx},${ry}): x = λ^2-Px-Qx, y = λ(Px-Rx)-Py.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { rx, ry },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [
            N("P", `P(${px},${py})`, px, py, "idle"),
            N("Q", `Q(${qx},${qy})`, qx, qy, "idle"),
            N("R", `R(${rx},${ry})`, rx, ry, "sorted"),
        ],
        edges: [],
        description: onCurve(rx, ry)
            ? `R lies on the curve – P+Q = (${rx},${ry}).`
            : `R off curve – stopping honestly.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { rx, ry, ok: onCurve(rx, ry) },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "Points on an elliptic curve form a group under a geometric chord-and-tangent rule. To add P and Q, draw the line through them, find its third intersection with the curve, and reflect that point across the x-axis. Algebraically this becomes a slope computation followed by formulas for the resulting coordinates over a finite field.",
        invariants: [
            "Both inputs and the result satisfy the curve equation y^2 = x^3 + 2x + 2 over F_17.",
            "A vertical line means the result is the point at infinity.",
            "The slope lambda is computed with a modular inverse when the points differ, or a tangent slope when they coincide.",
        ],
        correctness:
            "The chord through P and Q meets the cubic in exactly three points counting multiplicity, so the third point is well defined. Reflecting it gives the group sum, and the algebraic formulas derive directly from substituting the line into the curve equation. The group law is associative, making repeated addition a valid operation.",
        complexityRationale:
            "Each addition needs a few field operations plus one modular inverse costing O(log p), so the time is O(log p). Only the involved point coordinates are kept, giving O(1) space.",
        uses: [
            "Elliptic-curve cryptography key exchange and signatures",
            "Point multiplication in curve-based cryptosystems",
            "Arithmetic in finite-field algebraic geometry",
        ],
        references: [
            "Koblitz, Elliptic Curve Cryptosystems (1987)",
            "Silverman, The Arithmetic of Elliptic Curves, Chapter 1",
        ],
        workedExample:
            "On y^2 = x^3+2x+2 over F_17 add P = (5,1) and Q = (6,3). The slope lambda = (3-1)/(6-5) = 2, so x_R = 4-5-6 = -7 = 10 mod 17 and y_R = 2*(5-10)-1 = -11 = 6 mod 17. The sum is (10,6).",
    },
    id: "elliptic-curve-point-addition",
    name: "Elliptic Curve Point Addition",
    category: "math",
    complexity: { time: "O(log p)", space: "O(1)" },
    defaultInput: { px: 5, py: 1, qx: 6, qy: 3 },
    visualType: "point",
    run,
    pseudocode: [
        "check P on y^2 = x^3+2x+2 over F_17",
        "draw the chord (or tangent) through P and Q",
        "vertical lines sum to infinity; else take slope λ",
        "reflect: x_R = λ²−Px−Qx, y_R = λ(Px−x_R)−Py",
        "done: P + Q = R on the curve, or infinity",
    ],
};
export default module;
