/**
 * paterson-stockmeyer.ts - Paterson-Stockmeyer Polynomial Evaluation
 *
 * Evaluates P(x) = a0 + a1 x + ... + an x^n with about 2 sqrt(n) non-scalar
 * multiplications instead of the n of Horner's rule. Choose m = ceil(sqrt(n+1)),
 * precompute the baby powers x^0 ... x^(m-1), group the coefficients into
 * blocks of length m, evaluate each block as a linear combination of baby
 * powers, and combine the blocks with the giant powers x^(j*m).
 *
 * Time:  O(n) scalar work with O(sqrt n) non-scalar multiplications.
 * Space: O(sqrt n) for the baby and giant power tables.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(id: string, row: number, col: number, label: string, value: number, state: EntityState): VisualEntity {
    return { id, type: "cell", label, value, state, x: 0, y: 0, width: 0, height: 0, metadata: { row, col } };
}

function fmt(value: number): string {
    if (Math.abs(value) < 1e-12) return "0";
    return Number(value.toFixed(4)).toString();
}

/** The Paterson-Stockmeyer generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { coefficients?: number[]; x?: number } | null) ?? {};
    const raw = Array.isArray(task.coefficients)
        ? task.coefficients.filter((value) => typeof value === "number" && Number.isFinite(value))
        : [];
    const coefficients = raw.length > 0 ? raw.slice(0, 64) : [1, -2, 3, 0, -1, 2];
    const x = typeof task.x === "number" && Number.isFinite(task.x) ? task.x : 2;
    const n = coefficients.length - 1;
    const m = Math.max(1, Math.ceil(Math.sqrt(n + 1)));
    const blockCount = Math.ceil((n + 1) / m);

    const baby: number[] = [1];
    for (let i = 1; i < m; i += 1) baby.push((baby[i - 1] ?? 1) * x);

    const blocks: number[] = [];
    for (let j = 0; j < blockCount; j += 1) {
        let sum = 0;
        for (let i = 0; i < m; i += 1) {
            const index = j * m + i;
            if (index <= n) sum += (coefficients[index] ?? 0) * (baby[i] ?? 1);
        }
        blocks.push(sum);
    }

    const xm = (baby[m - 1] ?? 1) * x;
    const giant: number[] = [1];
    for (let j = 1; j < blockCount; j += 1) giant.push((giant[j - 1] ?? 1) * xm);

    let value = 0;
    for (let j = 0; j < blockCount; j += 1) value += (giant[j] ?? 1) * (blocks[j] ?? 0);

    const meta = { coefficients, x, m, baby, blocks, giant, value };

    const rows = (babyCount: number, blockCountShown: number, giantCount: number, active: string): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        coefficients.forEach((coefficient, i) => {
            cells.push(
                cell(`coef-${i}`, 0, i, fmt(coefficient), coefficient, active === `coef-${i}` ? "highlight" : "idle"),
            );
        });
        for (let i = 0; i < babyCount; i += 1) {
            cells.push(cell(`baby-${i}`, 1, i, fmt(baby[i] ?? 0), baby[i] ?? 0, active === `baby-${i}` ? "highlight" : "sorted"));
        }
        for (let j = 0; j < blockCountShown; j += 1) {
            cells.push(cell(`block-${j}`, 2, j, fmt(blocks[j] ?? 0), blocks[j] ?? 0, active === `block-${j}` ? "highlight" : "sorted"));
        }
        for (let j = 0; j < giantCount; j += 1) {
            cells.push(cell(`giant-${j}`, 3, j, fmt(giant[j] ?? 0), giant[j] ?? 0, active === `giant-${j}` ? "highlight" : "sorted"));
        }
        return cells;
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: rows(0, 0, 0, ""),
        edges: [],
        description: `Evaluate a degree ${n} polynomial at x = ${fmt(x)}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: rows(0, 0, 0, ""),
        edges: [],
        description: `Block size m = ceil(sqrt(${n + 1})) = ${m}, giving ${blockCount} block(s).`,
        codeLineNumber: 1,
        layout: "grid",
        meta,
    };
    step += 1;

    for (let i = 0; i < m; i += 1) {
        yield {
            stepNumber: step,
            entities: rows(i + 1, 0, 0, `baby-${i}`),
            edges: [],
            description: i === 0 ? "The zeroth baby power is 1." : `Baby power x^${i} = ${fmt(baby[i] ?? 0)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta,
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: rows(m, 0, 0, ""),
        edges: [],
        description: `Split ${n + 1} coefficients into blocks of length ${m}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta,
    };
    step += 1;

    for (let j = 0; j < blockCount; j += 1) {
        yield {
            stepNumber: step,
            entities: rows(m, j + 1, 0, `block-${j}`),
            edges: [],
            description: `Block ${j} evaluates to ${fmt(blocks[j] ?? 0)} using the baby powers.`,
            codeLineNumber: 4,
            layout: "grid",
            meta,
        };
        step += 1;
    }

    for (let j = 0; j < blockCount; j += 1) {
        yield {
            stepNumber: step,
            entities: rows(m, blockCount, j + 1, `giant-${j}`),
            edges: [],
            description: j === 0 ? "The zeroth giant power is 1." : `Giant power x^${j * m} = ${fmt(giant[j] ?? 0)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta,
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: rows(m, blockCount, blockCount, ""),
        edges: [],
        description: `Done: P(${fmt(x)}) = ${fmt(value)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta,
    };
}

/** The Paterson-Stockmeyer module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Horner's rule reuses one running value, but it needs a multiplication for every coefficient. Paterson-Stockmeyer trades those for a small table: precompute a few consecutive powers of x, use them to evaluate short coefficient blocks by addition and scalar multiplication, then glue the blocks together with the much sparser giant powers.",
        invariants: [
            "baby[i] equals x^i for every i below m.",
            "Block j is exactly the sum of a_(jm+i) x^i over its valid indices.",
            "giant[j] equals x^(j*m), so giant[j] times block j reproduces that block's contribution.",
        ],
        correctness:
            "The polynomial is regrouped as the sum over j of x^(j*m) times the j-th block polynomial. Each block polynomial is evaluated exactly as a linear combination of the baby powers, and each x^(j*m) is built by multiplying x^m repeatedly. Distributing the product back gives every original term a_i x^i exactly once, so the final accumulation equals P(x).",
        complexityRationale:
            "The baby table costs m - 1 multiplications, the giant table costs about n/m multiplications, and no further non-scalar multiplications are needed because the block sums only scale and add baby powers. With m around sqrt(n), that is O(sqrt n) non-scalar multiplications plus O(n) additions. Both tables hold O(sqrt n) values.",
        uses: [
            "Evaluating polynomials over matrix or function algebras",
            "Minimizing multiplication depth in cryptographic and control computations",
            "Teaching multipoint and block evaluation strategies",
        ],
        references: [
            "Paterson and Stockmeyer, On the Number of Nonscalar Multiplications Necessary to Evaluate Polynomials, SIAM Journal on Computing, 1973",
            "Knuth, The Art of Computer Programming, Vol. 2, Section 4.6.4",
        ],
        workedExample:
            "For P(x) = 1 - 2x + 3x^2 - x^4 + 2x^5 at x = 2, m = 3. The baby powers are 1, 2, 4. The first block is 1 - 4 + 12 = 9 and the second is -2 + 8 = 6. The giant powers are 1 and 8, so P(2) = 9 + 8 * 6 = 57, matching Horner's rule.",
    },
    id: "paterson-stockmeyer",
    name: "Paterson-Stockmeyer Evaluation",
    category: "math",
    complexity: { time: "O(sqrt n) non-scalar multiplications, O(n) additions", space: "O(sqrt n)" },
    defaultInput: { coefficients: [1, -2, 3, 0, -1, 2], x: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "read coefficients a0..an and the point x",
        "choose the block size m = ceil(sqrt(n + 1))",
        "compute the baby powers x^0 through x^(m-1)",
        "split the coefficients into blocks of length m",
        "evaluate each block as a combination of baby powers",
        "combine the blocks using the giant powers x^(j*m)",
        "done: return the accumulated value",
    ],
};

export default module;
