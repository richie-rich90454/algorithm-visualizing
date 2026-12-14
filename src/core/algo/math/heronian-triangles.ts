/**
 * heronian-triangles.ts - Enumerate integer-sided triangles with integer area.
 *
 * A Heronian triangle has integer side lengths and integer area, such as the
 * familiar 3-4-5 right triangle with area 6. Writing A for the area, Heron's
 * formula gives 16A^2 = (a+b+c)(-a+b+c)(a-b+c)(a+b-c). For each ordered triple
 * a <= b <= c within a perimeter bound the module evaluates the product and
 * keeps the triple when the product is a positive perfect square whose root is
 * a multiple of four.
 *
 *   Time:  O(limit^3)
 *   Space: O(t) for t triangles found
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HeronianInput {
    limit?: number;
}

function makeBars(
    items: Array<{ label: string; value: number | string }>,
    states: EntityState[] = [],
): VisualEntity[] {
    return items.map((item, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: item.label,
        value: item.value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Heronian triangle generator.
 *
 * @param input `{ limit }`, the maximum perimeter.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HeronianInput | null) ?? {};
    const limit = Math.min(120, Math.max(12, Math.trunc(typeof task.limit === "number" ? task.limit : 50)));
    const triangles: Array<[number, number, number, number]> = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars([{ label: `perimeter <= ${limit}`, value: limit }]),
        edges: [],
        description: `Search integer-sided triangles with perimeter at most ${limit} and an integer area.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { limit },
    };
    step += 1;

    for (let a = 1; 3 * a <= limit; a += 1) {
        for (let b = a; a + 2 * b <= limit; b += 1) {
            for (let c = b; a + b + c <= limit; c += 1) {
                const p16 = (a + b + c) * (-a + b + c) * (a - b + c) * (a + b - c);
                if (p16 <= 0) continue;
                const root = Math.round(Math.sqrt(p16));
                if (root * root !== p16 || root % 4 !== 0) continue;
                const area = root / 4;
                triangles.push([a, b, c, area]);

                yield {
                    stepNumber: step,
                    entities: makeBars([
                        { label: `a = ${a}`, value: a },
                        { label: `b = ${b}`, value: b },
                        { label: `c = ${c}`, value: c },
                    ]),
                    edges: [],
                    description: `Try sides ${a}, ${b}, ${c} with perimeter ${a + b + c}.`,
                    codeLineNumber: 1,
                    layout: "array",
                    meta: { a, b, c },
                };
                step += 1;

                yield {
                    stepNumber: step,
                    entities: makeBars([{ label: `16A^2 = ${p16}`, value: p16 }]),
                    edges: [],
                    description: `Heron's product is ${p16}.`,
                    codeLineNumber: 2,
                    layout: "array",
                    meta: { a, b, c, p16 },
                };
                step += 1;

                yield {
                    stepNumber: step,
                    entities: makeBars(
                        [
                            { label: `sqrt = ${root}`, value: root },
                            { label: `${root} is a multiple of 4`, value: root % 4 },
                        ],
                        ["comparing", "sorted"],
                    ),
                    edges: [],
                    description: `${p16} is ${root} squared and ${root} is divisible by 4, so the area is an integer.`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: { a, b, c, root },
                };
                step += 1;

                yield {
                    stepNumber: step,
                    entities: makeBars(
                        [
                            { label: `area A = ${area}`, value: area },
                            { label: `perimeter = ${a + b + c}`, value: a + b + c },
                        ],
                        ["sorted", "idle"],
                    ),
                    edges: [],
                    description: `Record the Heronian triangle (${a}, ${b}, ${c}) with area ${area}.`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: { a, b, c, area },
                };
                step += 1;
            }
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            triangles.length === 0
                ? [{ label: "none found", value: 0 }]
                : triangles.map(([a, b, c, area]) => ({ label: `(${a},${b},${c}) A=${area}`, value: area })),
            ["sorted"],
        ),
        edges: [],
        description: `Found ${triangles.length} Heronian triangles with perimeter at most ${limit}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { limit, count: triangles.length, triangles: triangles.map((t) => [...t]) },
    };
}

/** The Heronian triangle module. */
const module: AlgorithmModule = {
    id: "heronian-triangles",
    name: "Heronian Triangles",
    category: "math",
    complexity: { time: "O(limit^3)", space: "O(t)" },
    defaultInput: { limit: 50 },
    visualType: "array",
    run,
    pseudocode: [
        "set the perimeter bound and an empty list",
        "enumerate integer sides a <= b <= c with a + b + c within the bound",
        "compute 16A^2 = (a+b+c)(-a+b+c)(a-b+c)(a+b-c)",
        "accept the triple when 16A^2 is a positive square and its root is a multiple of 4",
        "record the Heronian triangle (a, b, c) with area A = sqrt(16A^2) / 4",
        "report every Heronian triangle found",
    ],
    education: {
        intuition:
            "Heron's formula turns three side lengths into an area through one product of four factors. Asking for an integer area is asking that product to be a perfect square of the right size, so a brute-force search over side lengths becomes a simple arithmetic filter.",
        invariants: [
            "Sides are kept in nondecreasing order a <= b <= c, so each triangle is visited once.",
            "The product is positive exactly when the three lengths satisfy the triangle inequality.",
            "When the product is r squared and r is a multiple of 4, the area r/4 is a positive integer.",
            "Every recorded triangle has a perimeter at most the bound and integer area.",
        ],
        correctness:
            "For any triangle with sides a, b, c, Heron's formula gives A^2 = s(s-a)(s-b)(s-c) with s the semiperimeter, and multiplying by 16 yields the four-factor product. The nested loops visit every unordered triple within the bound exactly once. A triple is recorded only when the product is a positive perfect square and the root is divisible by 4, which is precisely the condition that the area is a positive integer. Hence the list contains exactly the Heronian triangles within the bound.",
        complexityRationale:
            "The three nested loops enumerate O(limit^3) triples, each tested with constant-time arithmetic. Storing the t accepted triangles costs O(t) space.",
        uses: [
            "Recreational and computational number theory",
            "Generating test meshes with exact areas",
            "Teaching Heron's formula and perfect-square checks",
        ],
        references: [
            "Heron of Alexandria, Metrica, circa 60 CE",
            "Weisstein, Heronian Triangle, MathWorld",
            "OEIS A120131, Heronian triangles by area",
        ],
        workedExample:
            "For sides 3, 4, 5 the perimeter is 12 and the product is 12 * 6 * 4 * 2 = 576 = 24^2. Since 24 is a multiple of 4, the area is 6, so 3-4-5 is Heronian. For 2, 3, 4 the product is 9 * 3 * 5 * 1 = 135, not a square, so it is rejected.",
    },
};

export default module;
