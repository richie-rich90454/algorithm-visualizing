/**
 * hp-lattice-protein-folding.ts - HP Model on a Square Lattice
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The hydrophobic-polar (HP) model reduces a protein to a two-letter sequence:
 * H residues repel water and P residues are indifferent. A fold is a
 * self-avoiding walk on the square lattice, one vertex per residue, and its
 * energy counts the H-H pairs that become lattice neighbors even though they
 * are not consecutive in the chain. More such contacts mean a more compact,
 * more favorable core, so the search maximizes the contact count.
 *
 * The search is a depth-first enumeration of every non-reversing direction.
 * A residue is placed only on a free cell, contacts with earlier H residues
 * are counted and remembered, and the recursion undoes both on the way back.
 * The best fold seen so far is kept, so an exhaustive search returns an
 * optimum and a budget-limited search returns the best fold found.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(c^n) self-avoiding walks, exponential in the chain length n
 *   Space: O(n) for the coordinates, the occupancy set, and the contact list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Residues are nodes at their lattice coordinates; the backbone is a path.
 *   - H-H contact edges are drawn between non-consecutive neighbors.
 *   - The residue being placed is YELLOW (comparing); placed residues are BLUE
 *     (path); contacts are GREEN (sorted); an occupied candidate is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The walk is self-avoiding: no two residues share a lattice cell.
 *   - Consecutive residues are always Manhattan distance one apart.
 *   - A contact joins two H residues that are at least two apart in the chain.
 *   - The contact count equals the number of H-H lattice adjacencies.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

const DIRECTIONS: Array<[number, number]> = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
];

const DEFAULT_SEQUENCE = "HPPHPH";

function normalize(input: unknown): string {
    const task = (input as { sequence?: unknown } | null) ?? {};
    const raw =
        typeof task.sequence === "string" ? task.sequence.toUpperCase().replace(/[^HP]/g, "") : "";
    return raw.length >= 2 && raw.length <= 10 ? raw : DEFAULT_SEQUENCE;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const sequence = normalize(input);
    const n = sequence.length;
    const budget = 200000;

    const coords: Array<[number, number]> = [[0, 0]];
    const occupied = new Map<string, number>([["0,0", 0]]);
    const contacts: Array<[number, number]> = [];
    let contactCount = 0;
    let bestContacts = -1;
    let bestFold: Array<[number, number]> = [[0, 0]];
    let expansions = 0;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
        candidate: [number, number] | null = null,
    ): VisualFrame => {
        const offset = n;
        const spot = (point: [number, number]): { x: number; y: number } => ({
            x: 140 + 70 * (point[0] + offset),
            y: 140 + 70 * (point[1] + offset),
        });
        const entities: VisualEntity[] = coords.map((point, index) => {
            const position = spot(point);
            const isCurrent = index === coords.length - 1;
            let state: EntityState = isCurrent ? "comparing" : "path";
            if (candidate !== null && point[0] === candidate[0] && point[1] === candidate[1])
                state = "error";
            return {
                id: `residue-${index}`,
                type: "node",
                label: `${index}${sequence[index]}`,
                value: [point[0], point[1]],
                state,
                x: position.x,
                y: position.y,
                width: 0,
                height: 0,
                metadata: { index, residue: sequence[index] ?? "P", gx: point[0], gy: point[1] },
            };
        });
        if (candidate !== null) {
            const position = spot(candidate);
            entities.push({
                id: "candidate",
                type: "node",
                label: `?${sequence[coords.length] ?? ""}`,
                value: [candidate[0], candidate[1]],
                state: occupied.has(`${candidate[0]},${candidate[1]}`) ? "error" : "comparing",
                x: position.x,
                y: position.y,
                width: 0,
                height: 0,
                metadata: { candidate: true, gx: candidate[0], gy: candidate[1] },
            });
        }
        const edges: VisualEdge[] = [];
        for (let index = 0; index + 1 < coords.length; index += 1) {
            edges.push({
                id: `backbone-${index}`,
                sourceId: `residue-${index}`,
                targetId: `residue-${index + 1}`,
                label: "",
                state: "path",
                directed: false,
            });
        }
        contacts.forEach(([a, b], index) => {
            edges.push({
                id: `contact-${index}`,
                sourceId: `residue-${a}`,
                targetId: `residue-${b}`,
                label: "c",
                state: "sorted",
                directed: false,
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                sequence,
                contacts: contactCount,
                contactPairs: contacts.map(([a, b]) => `${a}-${b}`),
                bestContacts,
                bestFold: bestFold.map(([x, y]) => `${x},${y}`),
                expansions,
                budget,
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Sequence ${sequence} has ${n} residues; place residue 0 at the origin heading east.`,
    );

    function* place(k: number, lastDir: number): Generator<VisualFrame, void, unknown> {
        if (k >= n || expansions >= budget) return;
        const [px, py] = coords[k - 1] as [number, number];
        for (const dir of [lastDir, (lastDir + 1) % 4, (lastDir + 3) % 4]) {
            if (expansions >= budget) return;
            expansions += 1;
            const [dx, dy] = DIRECTIONS[dir] as [number, number];
            const next: [number, number] = [px + dx, py + dy];
            const key = `${next[0]},${next[1]}`;
            const free = !occupied.has(key);
            yield frame(
                1,
                `Residue ${k} candidate (${next[0]}, ${next[1]}) is ${free ? "free" : "occupied"}.`,
                { direction: dir },
                free ? null : next,
            );
            if (!free) continue;

            coords.push(next);
            occupied.set(key, k);
            const newContacts: Array<[number, number]> = [];
            if (sequence[k] === "H") {
                for (let j = 0; j + 1 < k; j += 1) {
                    if (sequence[j] !== "H") continue;
                    const [qx, qy] = coords[j] as [number, number];
                    if (Math.abs(qx - next[0]) + Math.abs(qy - next[1]) === 1)
                        newContacts.push([j, k]);
                }
            }
            contactCount += newContacts.length;
            contacts.push(...newContacts);
            yield frame(
                1,
                `Place residue ${k} (${sequence[k]}) at (${next[0]}, ${next[1]}) with ${newContacts.length} new contact(s); total ${contactCount}.`,
                { placed: k },
            );

            if (k + 1 === n) {
                if (contactCount > bestContacts) {
                    bestContacts = contactCount;
                    bestFold = coords.map(([x, y]) => [x, y]);
                    yield frame(
                        2,
                        `Chain complete with ${contactCount} contact(s): a new best fold.`,
                        { improved: true },
                    );
                } else {
                    yield frame(
                        2,
                        `Chain complete with ${contactCount} contact(s); the best is still ${bestContacts}.`,
                        {
                            improved: false,
                        },
                    );
                }
            } else {
                yield frame(3, `Recurse to residue ${k + 1}.`, { placed: k });
                yield* place(k + 1, dir);
            }

            yield frame(
                4,
                `Backtrack: remove residue ${k} and undo its ${newContacts.length} contact(s).`,
                {
                    removed: k,
                },
            );
            contacts.splice(contacts.length - newContacts.length, newContacts.length);
            contactCount -= newContacts.length;
            occupied.delete(key);
            coords.pop();
        }
    }

    yield* place(1, 0);

    yield frame(
        5,
        `Done: best fold ${bestFold.map(([x, y]) => `(${x},${y})`).join(" ")} with ${bestContacts} H-H contact(s) after ${expansions} expansion(s).`,
        {
            exhausted: expansions >= budget,
        },
    );
}

const module: AlgorithmModule = {
    id: "hp-lattice-protein-folding",
    name: "HP Lattice Protein Folding",
    category: "computational-biology",
    complexity: { time: "O(c^n) walks", space: "O(n)" },
    defaultInput: { sequence: DEFAULT_SEQUENCE },
    visualType: "point",
    run,
    pseudocode: [
        "start: place residue 0 at the origin heading east",
        "for each non-reversing direction with a free next cell: place it and count H-H contacts",
        "if the chain is complete, keep the fold when it beats the best",
        "otherwise recurse on the next residue",
        "remove the residue and undo its contacts",
        "done: return the fold with the most H-H contacts",
    ],
    education: {
        intuition:
            "Protein folding is hard for the same reason the lattice model is hard: the chain can wander in exponentially many ways. The HP model keeps only the part that matters for the shape, namely which residues want to hide in the core. Every self-avoiding walk is a legal fold, and the ones that bring several H residues next to each other are the favorable ones, so exhaustive search with a best-so-far record is the honest baseline.",
        invariants: [
            "All occupied cells are distinct, so the walk never visits a cell twice.",
            "Each backbone edge connects residues k-1 and k, which are one lattice step apart.",
            "Every recorded contact joins two H residues with chain distance at least two.",
            "The contact count equals the number of recorded contact pairs.",
        ],
        correctness:
            "The recursion tries every non-reversing direction at every residue. Any self-avoiding walk can be rotated so its first step points east, and non-reversal is exactly the condition that keeps consecutive residues distinct, so the enumeration covers a rotation of every legal fold. New contacts are counted exactly when a residue is placed, against all earlier non-consecutive H residues, and removed on backtrack, so the running count is always the contact count of the current walk. Keeping the maximum over complete walks therefore returns the maximum contact fold, or the best found when the budget stops the search early.",
        complexityRationale:
            "The number of self-avoiding walks grows roughly as 2.6^n on the square lattice, and the search may visit every one, which is exponential. At each step the algorithm stores one coordinate per residue, a set of occupied cells, and the contact list, all linear in n. The frames are proportional to the explored search nodes.",
        uses: [
            "Teaching protein structure prediction with a minimal energy model",
            "Benchmarking search heuristics such as pruning and Monte Carlo",
            "Illustrating self-avoiding walks and lattice combinatorics",
            "Comparing exact enumeration with folding heuristics",
        ],
        references: [
            'K. F. Lau and K. A. Dill, "A lattice statistical mechanics model of the conformational and sequence spaces of proteins", Macromolecules 1989',
            'H. S. Chan and K. A. Dill, "The protein folding problem", Physics Today 1993',
            'S. Iuchi et al., "HP lattice model" in Computational Methods for Protein Folding, Advances in Chemical Physics 2002',
        ],
        workedExample:
            "For HPPHPH, placing residues in a tight U shape brings residues 0, 3, and 5 pairwise adjacent. Only H residues count, so the H at 0 and the H at 3 form one contact and the H at 0 and the H at 5 form another when the cells touch, for a total of two. A straight line gives zero contacts, so the search keeps the U fold.",
    },
};

export default module;
