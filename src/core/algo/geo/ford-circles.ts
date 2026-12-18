/**
 * ford-circles.ts - Ford circles and the Farey graph.
 *
 * For every fraction p/q in lowest terms, the Ford circle sits above the
 * number line, tangent at x = p/q, with radius 1/(2 q^2). Two Ford circles are
 * either disjoint or tangent: they touch exactly when |p d - q c| = 1 for the
 * fractions p/q and c/d. Drawing the tangency edges turns the picture into the
 * Farey graph, whose faces are the Farey triangles. This module adds fractions
 * in order of increasing denominator and records each tangency as it appears.
 *
 * Time: O(F^2) for F fractions, dominated by pairwise tangency checks.
 * Space: O(F) for the circles and edges.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Fraction {
    p: number;
    q: number;
}

function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

/** Are two Ford circles tangent? Exactly when the fractions are Farey neighbors. */
function tangent(a: Fraction, b: Fraction): boolean {
    return Math.abs(a.p * b.q - b.p * a.q) === 1;
}

const module: AlgorithmModule = {
    id: "ford-circles",
    name: "Ford Circles",
    category: "geometry",
    complexity: { time: "O(F^2)", space: "O(F)" },
    defaultInput: { maxDenominator: 8 },
    visualType: "point",
    run: function* run(input: unknown): Generator<VisualFrame, void, unknown> {
        const task = (input as { maxDenominator?: number } | null) ?? {};
        const maxDenominator = Number.isFinite(task.maxDenominator)
            ? Math.max(1, Math.min(16, Math.floor(Number(task.maxDenominator))))
            : 8;

        const fractions: Fraction[] = [];
        for (let q = 1; q <= maxDenominator; q += 1) {
            for (let p = 0; p <= q; p += 1) {
                if (gcd(p, q) === 1) fractions.push({ p, q });
            }
        }
        // 0/1 first keeps the number line anchored, then increasing q.
        fractions.sort((a, b) => a.q - b.q || a.p - b.p);
        const total = fractions.length;
        let step = 0;

        const frame = (
            shown: number,
            newest: number,
            description: string,
            line: number,
        ): VisualFrame => {
            const entities: VisualEntity[] = [];
            const edges: VisualEdge[] = [];
            for (let i = 0; i <= shown && i < total; i += 1) {
                const f = fractions[i]!;
                const radius = 1 / (2 * f.q * f.q);
                const state: EntityState =
                    i === newest ? "active" : i < newest ? "sorted" : "visited";
                entities.push({
                    id: `f-${i}`,
                    type: "node" as const,
                    label: `${f.p}/${f.q}`,
                    value: radius,
                    state,
                    x: 60 + (f.p / f.q) * 680,
                    y: 360 - radius * 640,
                    width: 0,
                    height: 0,
                    metadata: { p: f.p, q: f.q, radius, index: i },
                });
                for (let j = 0; j < i; j += 1) {
                    const g = fractions[j]!;
                    if (!tangent(f, g)) continue;
                    edges.push({
                        id: `t-${j}-${i}`,
                        sourceId: `f-${j}`,
                        targetId: `f-${i}`,
                        label: "",
                        state: i === newest ? "path" : "idle",
                        directed: false,
                    });
                }
            }
            return {
                stepNumber: step++,
                entities,
                edges,
                description,
                codeLineNumber: line,
                layout: "point",
                meta: {
                    maxDenominator,
                    circles: shown + 1,
                    total,
                    fractions: fractions.slice(0, shown + 1).map((f) => `${f.p}/${f.q}`),
                    tangencies: edges.length,
                },
            };
        };

        yield frame(
            0,
            -1,
            `List the ${total} fractions with denominator at most ${maxDenominator}.`,
            0,
        );
        for (let i = 0; i < total; i += 1) {
            const f = fractions[i]!;
            const radius = 1 / (2 * f.q * f.q);
            yield frame(
                i,
                i,
                `Place ${f.p}/${f.q}: center (${(f.p / f.q).toFixed(3)}, ${radius.toFixed(3)}), radius ${radius.toFixed(3)}.`,
                1,
            );
            yield frame(
                i,
                i,
                `Radius of ${f.p}/${f.q} is 1 / (2 * ${f.q}^2) = ${radius.toFixed(4)}.`,
                2,
            );
            let touches = 0;
            for (let j = 0; j < i; j += 1) {
                if (tangent(f, fractions[j]!)) touches += 1;
            }
            yield frame(
                i,
                i,
                `Compare ${f.p}/${f.q} with the ${i} earlier circles; ${touches} are tangent.`,
                3,
            );
            yield frame(
                i,
                i,
                `Tangency holds exactly when |p d - q c| = 1, giving ${touches} Farey edges.`,
                4,
            );
            if (touches > 0) {
                yield frame(
                    i,
                    i,
                    `Draw the ${touches} tangency edge(s) that join ${f.p}/${f.q} to the Farey graph.`,
                    4,
                );
            }
        }
        yield frame(
            total - 1,
            -1,
            `Done: ${total} pairwise disjoint circles with the Farey graph as tangencies.`,
            5,
        );
    },
    pseudocode: [
        "list every fraction p/q in lowest terms with q at most N",
        "place its Ford circle tangent to the line at x = p/q",
        "set the radius to 1/(2 q^2)",
        "for each new circle, compare it with the circles already placed",
        "two circles are tangent exactly when |p d - q c| = 1, so draw that edge",
        "done: the circles are disjoint and the edges form the Farey graph",
    ],
    education: {
        intuition:
            "Start with the two half-planes above the number line and drop a circle at each rational point, sized so that nearby fractions get small circles. The radius 1/(2q^2) is exactly tuned so that fractions whose cross determinant is one touch, while every other pair stays apart. The result is a dense packing whose tangency graph is the Farey graph.",
        invariants: [
            "Every circle is tangent to the number line at its fraction.",
            "Circles never overlap: the center distance is at least the sum of radii.",
            "An edge exists exactly for pairs with |p d - q c| = 1.",
        ],
        correctness:
            "For p/q and c/d the squared center distance minus the squared radius sum factors as ((p d - q c)^2 - ...)/...; in particular the circles are tangent precisely when |p d - q c| = 1 and disjoint otherwise. Since reduced fractions with equal determinant one are precisely the Farey neighbors, the drawn edges are exactly the Farey graph edges.",
        complexityRationale:
            "There are F = 1 + sum of Euler phi values up to N fractions. Each new circle is compared with all earlier ones, so the work is O(F^2), and storing the circles and their edges takes O(F) space.",
        uses: [
            "Visualizing the Farey sequence and its mediants",
            "A geometric model of the Stern-Brocot tree",
            "Teaching circle packing and tangency constraints",
        ],
        references: [
            "Ford, Fractions, The American Mathematical Monthly, 1938",
            "Conway and Guy, The Book of Numbers, Farey fractions",
        ],
        workedExample:
            "With N = 3 the fractions are 0/1, 1/1, 1/2, 1/3, 2/3. Circles 0/1 and 1/1 are tangent because |0*1 - 1*1| = 1. The circle 1/2 touches both: |0*2 - 1*1| = 1 and |1*2 - 1*1| = 1. The circle 1/3 touches 0/1 and 1/2, and 2/3 touches 1/2 and 1/1.",
    },
};

export default module;
