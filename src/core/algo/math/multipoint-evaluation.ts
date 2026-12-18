/**
 * multipoint-evaluation.ts - Multipoint Polynomial Evaluation.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Evaluates one polynomial f at many points x0 ... x(m-1) faster than calling
 * Horner m times. It first builds a product tree whose leaves are (x - xi) and
 * whose internal nodes multiply their children. Then it reduces f modulo the
 * root polynomial and pushes each remainder down to the children. At a leaf
 * the remainder is a constant, which is exactly f(xi).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(M(n) log n) with fast multiplication; the naive version here is
 *          O(n * m * deg f) in the worst case
 *   Space: O(n * deg f) for the tree of polynomials
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being processed is highlighted in the table.
 *   - Remainders already pushed to a child are GREEN (sorted).
 *   - The final row lists the evaluated values in point order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Poly = number[];

/** Naive polynomial product, low-order coefficient first. */
function polyMul(a: Poly, b: Poly): Poly {
    const out = new Array<number>(Math.max(1, a.length + b.length - 1)).fill(0);
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < b.length; j += 1) {
            out[i + j] = (out[i + j] ?? 0) + (a[i] ?? 0) * (b[j] ?? 0);
        }
    }
    return out;
}

/** Polynomial remainder a mod b by long division. */
function polyMod(a: Poly, b: Poly): Poly {
    const remainder = a.slice();
    const degreeB = b.length - 1;
    const lead = b[degreeB] ?? 0;
    if (degreeB <= 0 || lead === 0) return [0];

    let guard = 0;
    while (remainder.length - 1 >= degreeB && guard < 10000) {
        guard += 1;
        const degreeR = remainder.length - 1;
        const factor = (remainder[degreeR] ?? 0) / lead;
        for (let k = 0; k <= degreeB; k += 1) {
            remainder[degreeR - degreeB + k] =
                (remainder[degreeR - degreeB + k] ?? 0) - factor * (b[k] ?? 0);
        }
        while (remainder.length > 0 && Math.abs(remainder[remainder.length - 1] ?? 0) < 1e-12) {
            remainder.pop();
        }
    }
    return remainder.length > 0 ? remainder : [0];
}

interface Node {
    lo: number;
    hi: number;
    poly: Poly;
    left?: Node;
    right?: Node;
}

/** Build the product tree over points[lo, hi). */
function build(points: number[], lo: number, hi: number): Node {
    if (hi - lo === 1) return { lo, hi, poly: [-(points[lo] ?? 0), 1] };
    const mid = (lo + hi) >> 1;
    const left = build(points, lo, mid);
    const right = build(points, mid, hi);
    return { lo, hi, poly: polyMul(left.poly, right.poly), left, right };
}

/** Format a polynomial compactly. */
function fmt(poly: Poly): string {
    const parts = poly
        .map((value, power) => {
            if (Math.abs(value) < 1e-9) return "";
            const rounded = Math.round(value);
            const shown = Math.abs(value - rounded) < 1e-9 ? `${rounded}` : value.toFixed(3);
            return power === 0 ? shown : `${shown}x^${power}`;
        })
        .filter((part) => part.length > 0);
    return parts.length === 0 ? "0" : parts.join(" + ");
}

/**
 * Render a fixed-row table describing the current node.
 *
 * @param points The evaluation points.
 * @param f The polynomial being evaluated.
 * @param node Current node, if any.
 * @param remainder Current remainder, if any.
 * @param value Leaf value, if any.
 * @param active Which row is highlighted.
 * @returns Cell entities.
 */
function table(
    points: number[],
    f: Poly,
    node: Node | null,
    remainder: Poly | null,
    value: number | null,
    active: string,
): VisualEntity[] {
    const rows: Array<{ field: string; text: string }> = [
        { field: "f", text: fmt(f) },
        { field: "points", text: `[${points.join(", ")}]` },
        { field: "node", text: node ? `[${node.lo}, ${node.hi})` : "-" },
        { field: "poly", text: node ? fmt(node.poly) : "-" },
        { field: "remainder", text: remainder ? fmt(remainder) : "-" },
        { field: "value", text: value === null ? "-" : `${Math.round(value * 1e6) / 1e6}` },
    ];
    return rows.map((row, i) => ({
        id: `cell-${i}`,
        type: "cell" as const,
        label: `${row.field}: ${row.text}`,
        value: row.text,
        state: (row.field === active ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: i, col: 0, field: row.field },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { coefficients?: number[]; points?: number[] } | null) ?? {};
    const rawCoefficients = Array.isArray(task.coefficients) ? task.coefficients : [2, 1, 1];
    const rawPoints = Array.isArray(task.points) ? task.points : [0, 1, 2, 3];

    const f: Poly = rawCoefficients
        .filter((value) => typeof value === "number" && Number.isFinite(value))
        .slice(0, 9);
    if (f.length === 0) f.push(0);
    const points = rawPoints
        .filter((value) => typeof value === "number" && Number.isFinite(value))
        .slice(0, 8);

    let step = 0;

    yield {
        stepNumber: step,
        entities: table(points, f, null, null, null, "f"),
        edges: [],
        description: `Evaluate ${fmt(f)} at ${points.length} point${points.length === 1 ? "" : "s"}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: 6, cols: 1, degree: f.length - 1, pointCount: points.length },
    };
    step += 1;

    if (points.length === 0) {
        yield {
            stepNumber: step,
            entities: table(points, f, null, null, null, "value"),
            edges: [],
            description: "No points to evaluate; the result is empty.",
            codeLineNumber: 5,
            layout: "grid",
            meta: { rows: 6, cols: 1, values: [] },
        };
        return;
    }

    // Build the product tree, one frame per internal node.
    const root = build(points, 0, points.length);
    const buildFrames: Node[] = [];
    const collect = (node: Node): void => {
        if (!node.left || !node.right) return;
        collect(node.left);
        collect(node.right);
        buildFrames.push(node);
    };
    collect(root);

    for (const node of buildFrames) {
        yield {
            stepNumber: step,
            entities: table(points, f, node, null, null, "poly"),
            edges: [],
            description: `Product of the children gives the polynomial for [${node.lo}, ${node.hi}).`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows: 6, cols: 1, lo: node.lo, hi: node.hi, degree: node.poly.length - 1 },
        };
        step += 1;
    }

    // Reduce f modulo the root.
    const rootRemainder = polyMod(f, root.poly);
    yield {
        stepNumber: step,
        entities: table(points, f, root, rootRemainder, null, "remainder"),
        edges: [],
        description: `Reduce f modulo the root polynomial: ${fmt(rootRemainder)}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { rows: 6, cols: 1, remainder: fmt(rootRemainder) },
    };
    step += 1;

    const values = new Array<number>(points.length).fill(0);

    // Push remainders down the tree, breadth first.
    const pending: Array<[Node, Poly]> = [[root, rootRemainder]];
    while (pending.length > 0) {
        const [node, remainder] = pending.shift() as [Node, Poly];
        if (!node.left || !node.right) {
            values[node.lo] = remainder[0] ?? 0;
            yield {
                stepNumber: step,
                entities: table(points, f, node, remainder, values[node.lo] ?? 0, "value"),
                edges: [],
                description: `Leaf for x = ${points[node.lo]}: f(${points[node.lo]}) = ${Math.round((values[node.lo] ?? 0) * 1e6) / 1e6}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { rows: 6, cols: 1, index: node.lo, value: values[node.lo] },
            };
            step += 1;
            continue;
        }

        for (const child of [node.left, node.right]) {
            const childRemainder = polyMod(remainder, child.poly);
            yield {
                stepNumber: step,
                entities: table(points, f, child, childRemainder, null, "remainder"),
                edges: [],
                description: `Remainder for [${child.lo}, ${child.hi}) is ${fmt(childRemainder)}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { rows: 6, cols: 1, lo: child.lo, hi: child.hi },
            };
            step += 1;
            pending.push([child, childRemainder]);
        }
    }

    yield {
        stepNumber: step,
        entities: table(points, f, null, null, null, "value"),
        edges: [],
        description: `Values: ${values.map((v) => Math.round(v * 1e6) / 1e6).join(", ")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { rows: 6, cols: 1, values },
    };
}

const module: AlgorithmModule = {
    id: "multipoint-evaluation",
    name: "Multipoint Evaluation",
    category: "math",
    complexity: { time: "O(M(n) log n)", space: "O(n deg f)" },
    defaultInput: { coefficients: [2, 1, 1], points: [0, 1, 2, 3] },
    visualType: "grid",
    run,
    pseudocode: [
        "build a product tree with a leaf (x - xi) for each point",
        "multiply child polynomials to get every internal node",
        "reduce f modulo the root polynomial",
        "push remainders down: child remainder = parent remainder mod child",
        "at a leaf the remainder is the constant f(xi)",
        "return the values in point order",
    ],
    education: {
        intuition:
            "Evaluating the same polynomial at many points repeats a lot of work. The product tree captures what all the points have in common: dividing f by (x - x0)(x - x1)... leaves a remainder that already encodes f at those points, and the same division can be repeated on smaller and smaller groups until each leaf holds a single number.",
        invariants: [
            "Each node's polynomial is the product of (x - xi) over its range.",
            "The remainder stored at a node is congruent to f modulo that node's polynomial.",
            "For any node, the remainders of its children are the node remainder reduced modulo each child.",
        ],
        correctness:
            "Because the node polynomial divides the parent polynomial, reducing a remainder again preserves the congruence to f. At a leaf the modulus is (x - xi), so the remainder is a constant r with f(xi) = r modulo zero, hence r = f(xi). Induction over the tree proves every leaf value is correct.",
        complexityRationale:
            "Building the tree costs one multiplication per internal node, and the downward pass costs one division per child. With fast polynomial arithmetic the total is O(M(n) log n) for n points, where M(n) is the multiplication cost; the naive arithmetic used here trades that for simpler code.",
        uses: [
            "Fast evaluation of polynomials at many points",
            "Interpolation and polynomial commitment schemes",
            "Error-correcting codes and computer algebra systems",
        ],
        references: [
            "Aho, Hopcroft, and Ullman, The Design and Analysis of Computer Algorithms, 1974",
            "von zur Gathen and Gerhard, Modern Computer Algebra",
        ],
        workedExample:
            "For f(x) = 2 + x + x^2 at points 0, 1, 2, 3: the root polynomial is x(x-1)(x-2)(x-3), reducing f gives a cubic, and pushing it down to the leaves yields 2, 4, 8, 14.",
    },
};

export default module;
