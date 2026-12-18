/**
 * poisson-image-editing.ts – Seamless cloning in the gradient domain.
 * Inside the mask the output solves a Poisson equation whose right-hand side
 * is the divergence of the source gradients, while the boundary keeps the
 * target values. Jacobi passes relax the interior. Time O(passes*maskArea),
 * Space O(rows*cols).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function clamp(value: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, value));
}

function defaultTarget(): number[][] {
    return Array.from({ length: 8 }, (_, r) =>
        Array.from({ length: 8 }, (_, c) => 40 + r * 8 + c * 4),
    );
}

function defaultSource(): number[][] {
    return Array.from({ length: 8 }, (_, r) =>
        Array.from({ length: 8 }, (_, c) => {
            const disc = Math.hypot(r - 3.5, c - 3.5) < 3 ? 200 : 30;
            return disc + r * 2 + c * 2;
        }),
    );
}

function defaultMask(): boolean[][] {
    return Array.from({ length: 8 }, (_, r) =>
        Array.from({ length: 8 }, (_, c) => r >= 2 && r <= 5 && c >= 2 && c <= 5),
    );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            source?: number[][];
            target?: number[][];
            mask?: boolean[][];
            iterations?: number;
        } | null) ?? {};
    const target = task.target ?? defaultTarget();
    const source = task.source ?? defaultSource();
    const mask = task.mask ?? defaultMask();
    const passes = clamp(Math.floor(task.iterations ?? 12), 1, 40);
    const rows = target.length;
    const cols = target[0]?.length ?? 0;
    const inside = (r: number, c: number): boolean =>
        r >= 0 && r < rows && c >= 0 && c < cols && mask[r]?.[c] === true;
    const sourceAt = (r: number, c: number): number =>
        source[clamp(r, 0, rows - 1)]?.[clamp(c, 0, cols - 1)] ?? 0;
    const targetAt = (r: number, c: number): number =>
        target[clamp(r, 0, rows - 1)]?.[clamp(c, 0, cols - 1)] ?? 0;

    const masked: Array<[number, number]> = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            if (inside(r, c)) masked.push([r, c]);
        }
    }

    const neighbors: Array<[number, number]> = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
    ];
    let current = target.map((row) => row.slice());
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const value = current[r]?.[c] ?? 0;
                const maskedCell = inside(r, c);
                const state: EntityState = final
                    ? maskedCell
                        ? "sorted"
                        : "idle"
                    : maskedCell
                      ? "active"
                      : "unvisited";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: String(Math.round(value)),
                    value: Math.round(value),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: r,
                        col: c,
                        value: Number(value.toFixed(6)),
                        masked: maskedCell,
                    },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { rows, cols, passes, maskedCount: masked.length, ...meta },
        };
    };

    yield snapshot(`Copy the target image and mark the ${masked.length}-pixel mask.`, 0);

    for (let pass = 0; pass < passes; pass += 1) {
        yield snapshot(`Relaxation pass ${pass + 1} of ${passes}.`, 1, { pass });
        yield snapshot(`Update every masked pixel p in the interior.`, 2, { pass });

        const next = current.map((row) => row.slice());
        let maxDivergence = 0;
        let residual = 0;
        for (const [r, c] of masked) {
            const center = sourceAt(r, c);
            let divergence = 0;
            let sum = 0;
            for (const [dr, dc] of neighbors) {
                const nr = r + dr;
                const nc = c + dc;
                const guidance = center - sourceAt(nr, nc);
                divergence += guidance;
                const fixed = inside(nr, nc) ? (current[nr]?.[nc] ?? 0) : targetAt(nr, nc);
                sum += fixed + guidance;
            }
            (next[r] as number[])[c] = sum / 4;
            maxDivergence = Math.max(maxDivergence, Math.abs(divergence));
            residual = Math.max(residual, Math.abs((next[r]?.[c] ?? 0) - (current[r]?.[c] ?? 0)));
        }

        yield snapshot(`Sum the boundary values and the guidance divergence.`, 3, {
            pass,
            maxDivergence: Number(maxDivergence.toFixed(4)),
        });
        yield snapshot(`Average the four contributions for each masked pixel.`, 3, {
            pass,
            residual: Number(residual.toFixed(6)),
        });

        current = next;
        yield snapshot(`Write the updated pixels after the pass.`, 4, {
            pass,
            residual: Number(residual.toFixed(6)),
        });
    }

    yield snapshot(
        `Poisson editing complete: the region matches the source gradients.`,
        5,
        {},
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A naive paste shows a visible seam because the pasted colors jump at the border. Poisson editing keeps the border of the target and copies only the gradients of the source: inside the mask it asks for an image whose differences between neighboring pixels match the source's differences, while the pixels just outside the mask stay fixed. The result has the source's texture and lighting variation but the target's surrounding colors, so the seam disappears.",
        invariants: [
            "Pixels outside the mask never change from the target.",
            "Inside the mask the discrete Laplacian equals the divergence of the source gradient field.",
            "With source equal to target the fixed point is the target itself.",
        ],
        correctness:
            "The problem is a discrete Poisson equation with Dirichlet boundary data. It has a unique solution because the matrix is symmetric positive definite, and Jacobi iteration converges to it. At the fixed point each masked value is the average of its four neighbors plus the guidance divergence, which is exactly the first-order optimality condition of the least-squares energy that penalizes disagreement between the output gradient and the source gradient. Outside the mask the values are copied from the target by construction.",
        complexityRationale:
            "Each pass touches only masked pixels and four neighbors each, so a pass costs O(maskArea) and the full run O(passes*maskArea). The current and next images are each rows*cols values, giving O(rows*cols) space.",
        uses: [
            "Seamless photo compositing and object removal",
            "Texture transfer and gradient-domain retouching",
            "HDR blending and exposure fusion",
        ],
        references: [
            "Perez, Gangnet and Blake, Poisson Image Editing, SIGGRAPH (2003)",
            "Briggs, Henson and McCormick, A Multigrid Tutorial, SIAM (2000)",
        ],
        workedExample:
            "Paste a bright disc onto a dark gradient with a 4x4 mask. At the first pass each masked pixel gets the average of its neighbors plus the source divergence. After about a dozen passes the interior values form a smooth ramp that starts and ends at the target border values while carrying the disc's local contrast in the middle.",
    },
    id: "poisson-image-editing",
    name: "Poisson Image Editing",
    category: "geometry",
    complexity: { time: "O(passes * maskArea)", space: "O(rows * cols)" },
    defaultInput: {
        source: defaultSource(),
        target: defaultTarget(),
        mask: defaultMask(),
        iterations: 12,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "copy the target image and mark the masked region",
        "for each relaxation pass",
        "for every masked pixel p",
        "add the fixed boundary values and the guidance divergence, then average into the new value",
        "write the updated pixels after the pass",
        "done: the region matches the source gradients",
    ],
};

export default module;
