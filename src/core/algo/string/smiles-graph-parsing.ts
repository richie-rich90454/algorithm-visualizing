/**
 * smiles-graph-parsing.ts - Parse a SMILES string into a molecular graph.
 *
 * SMILES writes a molecule as a walk over its atoms. Atoms are element
 * symbols, bonds are the symbols -, =, #, and :, parentheses open and close
 * branches, and a digit marks a ring: the first occurrence remembers an atom,
 * the second closes the ring back to it. The parser keeps the current atom and
 * a stack of branch points while it builds the graph.
 *
 * Time:  O(n)
 * Space: O(atoms + bonds)
 */

import type {
    AlgorithmModule,
    EntityState,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

/** One atom of the molecule. */
interface Atom {
    element: string;
}

/** One bond between two atom indices. */
interface Bond {
    a: number;
    b: number;
    order: string;
}

const ELEMENTS = ["C", "N", "O", "S", "P", "F", "Cl", "Br", "I"];

/** Render the atom graph as node entities for the graph layout. */
function makeNodes(atoms: Atom[], active: number): VisualEntity[] {
    return atoms.map((atom, index) => {
        const state: EntityState =
            index === active ? "comparing" : index < active ? "visited" : "unvisited";
        return {
            id: `atom-${index}`,
            type: "node",
            label: atom.element,
            value: atom.element,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, element: atom.element },
        };
    });
}

/** Render the bonds as directed edges between atom nodes. */
function makeEdges(bonds: Bond[]): VisualEdge[] {
    return bonds.map((bond, index) => ({
        id: `bond-${index}`,
        sourceId: `atom-${bond.a}`,
        targetId: `atom-${bond.b}`,
        label: bond.order,
        state: "sorted",
        directed: false,
    }));
}

/** Count heavy atoms per element, e.g. "C3O". */
function formula(atoms: Atom[]): string {
    const counts = new Map<string, number>();
    for (const atom of atoms) {
        counts.set(atom.element, (counts.get(atom.element) ?? 0) + 1);
    }
    return [...counts.keys()]
        .sort()
        .map((element) => `${element}${counts.get(element)}`)
        .join("");
}

/** The SMILES parser generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { smiles?: string } | null) ?? {};
    const text = (typeof task.smiles === "string" ? task.smiles : "CC(=O)C1CC1").slice(0, 80);

    const atoms: Atom[] = [];
    const bonds: Bond[] = [];
    const branches: number[] = [];
    const rings = new Map<string, { atom: number; bond: string }>();
    let prev = -1;
    let pending = "-";
    let closedRings = 0;
    let step = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeNodes(atoms, prev),
        edges: makeEdges(bonds),
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            index: prev,
            atoms: atoms.length,
            bonds: bonds.length,
            rings: closedRings,
            branches: branches.length,
            formula: formula(atoms),
            ...extra,
        },
    });

    yield frame(0, "Start with an empty graph and no current atom.");

    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i] as string;

        if (ch === "(") {
            branches.push(prev);
            yield frame(4, `Open a branch at atom ${prev}; remember it on the stack.`, {
                stackDepth: branches.length,
            });
        } else if (ch === ")") {
            prev = branches.pop() ?? prev;
            yield frame(5, `Close the branch and continue from atom ${prev}.`, {
                stackDepth: branches.length,
            });
        } else if ("-=#:~".includes(ch)) {
            pending = ch;
            yield frame(3, `Read bond symbol "${ch}" for the next atom.`, { pending });
        } else if (/[0-9]/.test(ch)) {
            const open = rings.get(ch);
            if (open) {
                if (prev >= 0) {
                    bonds.push({ a: open.atom, b: prev, order: open.bond });
                    closedRings += 1;
                }
                rings.delete(ch);
                yield frame(6, `Close ring ${ch} between atoms ${open.atom} and ${prev}.`, {
                    ring: ch,
                    ringClosed: true,
                });
            } else {
                rings.set(ch, { atom: prev, bond: pending });
                yield frame(6, `Open ring ${ch} at atom ${prev}; it closes later.`, {
                    ring: ch,
                    ringClosed: false,
                });
            }
            pending = "-";
        } else if (/[A-Za-z]/.test(ch)) {
            let element = ch;
            const two = text.slice(i, i + 2);
            if (ELEMENTS.includes(two)) {
                element = two;
                i += 1;
            }
            const previous = prev;
            const index = atoms.length;
            atoms.push({ element });
            prev = index;
            yield frame(1, `Add atom ${index}: ${element}.`, { atom: index, element });
            if (previous >= 0) {
                bonds.push({ a: previous, b: index, order: pending });
                yield frame(2, `Bond atom ${previous} to atom ${index} with "${pending}".`, {
                    bond: pending,
                });
            }
            pending = "-";
        }
    }

    yield frame(
        7,
        `Done: ${atoms.length} atom(s), ${bonds.length} bond(s), ${closedRings} ring closure(s), formula ${formula(atoms)}.`,
        { final: true },
    );
}

/** The SMILES parser module. */
const module: AlgorithmModule = {
    id: "smiles-graph-parsing",
    name: "SMILES Graph Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(atoms + bonds)" },
    defaultInput: { smiles: "CC(=O)C1CC1" },
    visualType: "graph",
    run,
    pseudocode: [
        "start with an empty graph and no current atom",
        "read an atom and add it as a node",
        "bond it to the previous atom using the pending bond",
        "read a bond symbol for the next atom",
        "on ( : push the current atom and start a branch",
        "on ) : pop back to the branch atom",
        "on a ring digit: open it at this atom, or close the ring if already open",
        "done: report the molecular graph",
    ],
    education: {
        intuition:
            "SMILES describes a molecule by walking through it. Most of the string is a path: each new atom attaches to the previous one. Parentheses let the walk jump into a side branch and come back, and a repeated digit ties the two ends of a ring together. A few pieces of state, the current atom, a branch stack, and a table of open rings, are enough to reconstruct the graph.",
        invariants: [
            "Every atom added so far appears exactly once as a node.",
            "The current atom is the atom that the next bond will attach to.",
            "Each ring digit is either open at one atom or closed by an edge, never both.",
        ],
        correctness:
            "Each token performs one local action: an atom creates a node and optionally an edge from the previous atom, a branch token saves or restores the current atom, and a ring digit stores or consumes a matching endpoint. Because SMILES is defined as this walk, replaying the actions in order builds exactly the graph the string denotes.",
        complexityRationale:
            "Each character is read once and does constant work, so parsing is linear in the string length. The graph stores one node per atom and one edge per bond, and the branch stack holds at most the nesting depth.",
        uses: [
            "Cheminformatics toolkits such as RDKit and Open Babel",
            "Chemical database storage and search",
            "Machine learning over molecular graphs",
        ],
        references: [
            "Weininger, SMILES, a chemical language and information system, 1988",
            "Daylight, SMILES Theory Manual",
        ],
        workedExample:
            "For CC(=O)C1CC1 the walk visits C, then C, opens a branch and double-bonds O, closes the branch, adds another C, opens ring 1, adds two carbons, and closes ring 1. The result is six heavy atoms with six bonds and one ring.",
    },
};

export default module;
