/**
 * faa-di-bruno.ts - Faà di Bruno's formula by enumerating set partitions.
 *
 * The n-th derivative of f(g(x)) is a sum over all set partitions of
 * {1, ..., n}. A partition with k blocks contributes f^(k)(g) times one
 * factor g^(|B|) for each block B. Enumerating the partitions directly shows
 * where every Bell-polynomial term comes from.
 *
 *   Time:  O(Bell(n)) partitions
 *   Space: O(n) recursion depth plus the output
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_N = 4;

function cell(
    row: number,
    col: number,
    label: string,
    state: EntityState = "idle",
    value: number | string = label,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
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

function readN(input: unknown): number {
    const task = (input as { n?: unknown } | null) ?? {};
    const n =
        typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : DEFAULT_N;
    return Math.min(6, Math.max(1, n));
}

/** All set partitions of {1..n} as restricted growth strings. */
function setPartitions(n: number): number[][] {
    const result: number[][] = [];
    const rgs = new Array<number>(n).fill(0);
    const walk = (index: number, max: number): void => {
        if (index === n) {
            result.push([...rgs]);
            return;
        }
        for (let value = 0; value <= max + 1; value += 1) {
            rgs[index] = value;
            walk(index + 1, Math.max(max, value));
        }
    };
    walk(1, 0);
    return result;
}

function blocksOf(rgs: number[]): number[][] {
    const map = new Map<number, number[]>();
    rgs.forEach((value, index) => {
        const block = map.get(value) ?? [];
        block.push(index + 1);
        map.set(value, block);
    });
    return [...map.values()];
}

function format(value: number): string {
    return Number.isInteger(value) ? `${value}` : value.toFixed(3);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const n = readN(input);
    const gDeriv = (size: number): number => [5, 12, 24, 24, 0, 0][size - 1] ?? 0;
    const fDeriv = Math.exp(2);
    const partitions = setPartitions(n);
    let total = 0;
    let step = 0;
    let blockList: number[][] = [];
    let k = 0;
    let term = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        blockList.forEach((block, index) => {
            entities.push(cell(0, index, `{${block.join(",")}}`, "comparing"));
        });
        entities.push(cell(1, 0, `k=${k}`, "highlight", k));
        entities.push(cell(1, 1, `term=${format(term)}`, "active", term));
        entities.push(cell(1, 2, `total=${format(total)}`, "sorted", total));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { n, k, term, total, partitions: partitions.length, ...meta },
        };
    };

    yield frame("Start at zero with the derivatives of g and f known at the point.", 0, {
        g: [5, 12, 24, 24],
        f: fDeriv,
    });
    step += 1;

    for (const rgs of partitions) {
        blockList = blocksOf(rgs);
        k = blockList.length;
        yield frame(
            `Next partition ${blockList.map((block) => `{${block.join(",")}}`).join("")}.`,
            1,
        );
        step += 1;

        yield frame(`It has ${k} block${k === 1 ? "" : "s"}, so use f^(${k}).`, 3);
        step += 1;

        term = fDeriv;
        yield frame(`Start the term at f^(${k})(g) = ${format(term)}.`, 4);
        step += 1;

        for (const block of blockList) {
            const factor = gDeriv(block.length);
            term *= factor;
            yield frame(
                `Block {${block.join(",")}} has size ${block.length}, so multiply by g^(${block.length}) = ${factor}.`,
                5,
            );
            step += 1;
        }

        total += term;
        yield frame(`Add the term: total = ${format(total)}.`, 2);
        step += 1;
    }

    yield frame(`Done: the ${n}-th derivative of f(g(x)) is ${format(total)}.`, 6, {
        result: total,
    });
}

const module: AlgorithmModule = {
    id: "faa-di-bruno",
    name: "Faà di Bruno Formula",
    category: "math",
    complexity: { time: "O(Bell(n))", space: "O(n)" },
    defaultInput: { n: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "total ← 0; derivatives of g and f at the point are known",
        "for each set partition P of {1, …, n}:",
        "total ← total + term from the previous partition",
        "k ← number of blocks in P",
        "term ← f^(k)(g)",
        "for each block B in P: term ← term · g^(|B|)",
        "done: total is the n-th derivative of f(g(x))",
    ],
    education: {
        intuition:
            "The chain rule for a second derivative already shows the shape: (f(g))'' = f''(g)(g')² + f'(g)g''. Each term pairs a derivative of f with a way of grouping the n derivative slots. Faà di Bruno makes that grouping precise: every set partition of {1..n} contributes one term, where a block of size s supplies g^(s) and the number of blocks selects f^(k).",
        invariants: [
            "Each partition contributes exactly one product of derivatives.",
            "The number of f-factors equals the number of blocks.",
            "The block sizes sum to n, so every term has total derivative order n.",
        ],
        correctness:
            "Applying the product rule to the expansion of f(g) differentiates each of the n slots exactly once. Slots that differentiate together form a block, so every differentiation pattern is a set partition, and each partition appears exactly once. The derivative of f is taken once per block, giving f^(k) for k blocks, while a block of size s gives g^(s). Summing over all partitions is therefore the complete n-th derivative.",
        complexityRationale:
            "There are Bell(n) set partitions, each handled in O(n) work for its blocks, so the running time is O(Bell(n)) up to the polynomial factor. The recursion that generates the partitions uses O(n) depth.",
        uses: [
            "Symbolic differentiation and automatic differentiation of compositions",
            "Computing cumulants of composed random variables",
            "Combinatorial identities for Bell and Stirling numbers",
        ],
        references: [
            "Faà di Bruno, Sullo sviluppo delle funzioni, Annali di Scienze Matematiche e Fisiche, 1855",
            "Comtet, Advanced Combinatorics, chapter on Bell polynomials",
        ],
        workedExample:
            "With f(y) = e^y and g(x) = x^4 + x at x = 1, g' = 5, g'' = 12, g''' = 24, g'''' = 24, and every f^(k)(g) = e^2. The fourth derivative is e^2 times the sum over the 15 partitions of {1,2,3,4}.",
    },
};

export default module;
