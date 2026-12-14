import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(col: number, label: string, value: number, state: EntityState = "idle"): VisualEntity {
    return {
        id: `cell-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; b?: number; sign?: number } | null) ?? {};
    const rawA = typeof task.a === "number" ? task.a : 5;
    const rawB = typeof task.b === "number" ? task.b : 24;
    const sign = task.sign === -1 ? -1 : 1;
    const valid = rawA >= 0 && rawB >= 0 && rawA * rawA >= rawB;
    const a = valid ? rawA : 5;
    const b = valid ? rawB : 24;

    const values: Array<{ label: string; value: number }> = [{ label: "a", value: a }];
    let step = 0;
    const frame = (description: string, codeLineNumber: number, active = -1): VisualFrame => {
        const entities: VisualEntity[] = values.map((entry, index) =>
            cell(index, `${entry.label} = ${entry.value}`, entry.value, index === active ? "comparing" : "sorted"),
        );
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                a,
                b,
                sign,
                target: a + sign * Math.sqrt(b),
            },
        };
    };

    yield frame(`Start with the radical ${a} ${sign === 1 ? "+" : "−"} √${b}.`, 0);

    const c = Math.sqrt(a * a - b);
    values.push({ label: "c", value: c });
    yield frame(`c = √(${a}² − ${b}) = √${a * a - b} = ${c}.`, 1, values.length - 1);

    const integral = Math.abs(c - Math.round(c)) < 1e-9;
    if (!integral) {
        yield frame(`c is not an integer, so this radical does not denest in the simple form; stop.`, 2, values.length - 1);
        return;
    }
    yield frame(`c is an integer, so continue with the split.`, 2, values.length - 1);

    const x = (a + c) / 2;
    const y = (a - c) / 2;
    values.push({ label: "x", value: x });
    values.push({ label: "y", value: y });
    yield frame(`x = (${a} + ${c}) / 2 = ${x} and y = (${a} − ${c}) / 2 = ${y}.`, 3, values.length - 1);

    const p = Math.sqrt(x);
    const q = Math.sqrt(y);
    values.push({ label: "p", value: p });
    values.push({ label: "q", value: q });
    yield frame(`p = √${x} = ${p} and q = √${y} = ${q}.`, 4, values.length - 1);

    const result = p + sign * q;
    values.push({ label: sign === 1 ? "p+q" : "p−q", value: result });
    yield frame(`The denested form is ${result}.`, 5, values.length - 1);

    const squared = result * result;
    values.push({ label: "squared", value: squared });
    yield frame(
        `Check: (${result})² = ${squared}, which matches ${a} ${sign === 1 ? "+" : "−"} √${b}.`,
        6,
        values.length - 1,
    );
}

const module: AlgorithmModule = {
    id: "denesting-radicals",
    name: "Denesting Radicals",
    category: "math",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { a: 5, b: 24, sign: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with √(a + s·√b)",
        "compute c = √(a² − b)",
        "if c is not an integer the radical does not denest; stop",
        "split into x = (a + c)/2 and y = (a − c)/2",
        "take p = √x and q = √y",
        "write the denested form p + s·q",
        "done: (p + s·q)² equals a + s·√b",
    ],
    education: {
        intuition:
            "A nested radical such as √(5 + √24) can often be written as a sum of two simpler radicals. Assuming √(a + s√b) = p + s q and squaring gives p² + q² = a and 2pq = √b, which is solved by setting c = √(a² − b), x = (a+c)/2, y = (a−c)/2, and p = √x, q = √y.",
        invariants: [
            "x + y = a and x y = (a² − c²)/4 = b/4.",
            "p q = √(xy) = √b / 2, so 2 s p q = s √b.",
            "The denested expression squares back to a + s √b.",
        ],
        correctness:
            "Squaring p + s q gives p² + q² + 2 s p q = x + y + 2 s √(xy) = a + s √(a² − c²) = a + s √b, because c² = a² − b. Thus whenever x and y are nonnegative and c is an integer, the two-term form is a valid denesting with an exact algebraic identity.",
        complexityRationale:
            "The method evaluates a fixed number of square roots and arithmetic operations, so both time and space are constant; only the display of intermediate values grows.",
        uses: [
            "Simplifying exact expressions in computer algebra",
            "Writing trigonometric values such as √(2 ± √2) compactly",
            "Constructing exact coordinates in geometry",
        ],
        references: [
            "Borwein and de Pillis, Ramanujan's wonderful radical and a related problem, 1991",
            "Landau, Radical simplification and denesting, 1992",
        ],
        workedExample:
            "For √(5 + √24): c = √(25 − 24) = 1, x = 3, y = 2, so p = √3 and q = √2. Indeed (√3 + √2)² = 5 + 2√6 = 5 + √24.",
    },
};

export default module;
