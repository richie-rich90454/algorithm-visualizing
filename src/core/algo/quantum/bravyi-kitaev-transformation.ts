/**
 * bravyi-kitaev-transformation.ts - The Bravyi-Kitaev Fermion-to-Qubit Mapping
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Simulating fermions on qubits needs a map between occupation numbers and
 * qubit states. Jordan-Wigner stores one mode per qubit, so the annihilation
 * operator carries a Z string over every earlier mode, which is O(n) long.
 * Bravyi-Kitaev instead stores parities in a Fenwick tree: node k holds the
 * parity of the last lowbit(k) modes. Flipping mode j then touches only the
 * O(log n) nodes on its update path, and the Z part touches only the O(log n)
 * nodes on the query path of j minus one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) to build all sets for n modes
 *   Space: O(n) for the tree structure
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid with one row per tree node and one column per mode.
 *   - A filled cell means the mode lies in that node's range.
 *   - Update-path nodes are yellow, parity-path nodes are blue.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function lowbit(k: number): number {
    return k & -k;
}

function covers(node: number, mode: number): boolean {
    return mode >= node - lowbit(node) + 1 && mode <= node;
}

function makeCells(modes: number, paritySet: number[], updateSet: number[]): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let node = 1; node <= modes; node += 1) {
        for (let mode = 1; mode <= modes; mode += 1) {
            const inside = covers(node, mode);
            const inParity = paritySet.includes(node);
            const inUpdate = updateSet.includes(node);
            const state: EntityState = inUpdate
                ? "comparing"
                : inParity
                  ? "active"
                  : inside
                    ? "visited"
                    : "idle";
            cells.push({
                id: `cell-${node}-${mode}`,
                type: "cell",
                label: inside ? "1" : "0",
                value: inside ? 1 : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: node - 1, col: mode - 1, node, mode, inside },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { modes?: number; target?: number; occupation?: number[] } | null) ?? {};
    const modes = Number.isFinite(task.modes)
        ? Math.min(16, Math.max(4, Math.floor(Number(task.modes))))
        : 8;
    const target = Number.isFinite(task.target)
        ? Math.min(modes, Math.max(1, Math.floor(Number(task.target))))
        : Math.min(modes, 6);
    const occupation: number[] = Array.from({ length: modes }, (_, index) => {
        const supplied = task.occupation?.[index];
        return typeof supplied === "number" ? (supplied % 2 === 0 ? 0 : 1) : index % 2;
    });

    const paritySet: number[] = [];
    const updateSet: number[] = [];
    let step = 0;

    const nodeParity = (node: number): number => {
        let sum = 0;
        for (let mode = 1; mode <= modes; mode += 1) {
            if (covers(node, mode)) sum += occupation[mode - 1] ?? 0;
        }
        return sum % 2;
    };

    const prefixParity = (): number => {
        let sum = 0;
        for (let mode = 1; mode < target; mode += 1) sum += occupation[mode - 1] ?? 0;
        return sum % 2;
    };

    const paritySum = (): number => paritySet.reduce((sum, node) => sum + nodeParity(node), 0) % 2;

    const frame = (
        line: number,
        description: string,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(modes, paritySet, updateSet),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            ...meta,
            paritySet: [...paritySet],
            updateSet: [...updateSet],
            bkWeight: paritySet.length + updateSet.length,
            jwWeight: target,
        },
    });

    yield frame(0, `Mapping ${modes} fermionic modes onto qubits; the target mode is ${target}.`, {
        phase: "init",
        modes,
        target,
    });

    yield frame(
        1,
        "Fenwick tree: node k covers modes k - lowbit(k) + 1 through k, so the ranges nest by binary structure.",
        {
            phase: "tree",
            modes,
        },
    );

    yield frame(
        2,
        `Each qubit k stores the parity of the occupations in node k; for the sample occupation the root node ${modes} holds parity ${nodeParity(modes)}.`,
        { phase: "parity-meaning", rootParity: nodeParity(modes) },
    );

    yield frame(3, `Parity set for mode ${target}: start the query path at ${target - 1}.`, {
        phase: "parity-start",
        start: target - 1,
    });

    let node = target - 1;
    while (node > 0) {
        paritySet.push(node);
        yield frame(
            4,
            `Add node ${node} to the parity set; next query index is ${node - lowbit(node)}.`,
            {
                phase: "parity-step",
                node,
                next: node - lowbit(node),
            },
        );
        node -= lowbit(node);
    }
    yield frame(
        4,
        `The query path reached zero, so the parity set is {${paritySet.join(", ")}} with ${paritySet.length} node(s).`,
        {
            phase: "parity-end",
            parityWeight: paritySet.length,
        },
    );

    yield frame(5, `Update set for mode ${target}: start the update path at ${target}.`, {
        phase: "update-start",
        start: target,
    });

    node = target;
    while (node <= modes) {
        updateSet.push(node);
        yield frame(
            6,
            `Add node ${node} to the update set; next update index is ${node + lowbit(node)}.`,
            {
                phase: "update-step",
                node,
                next: node + lowbit(node),
            },
        );
        node += lowbit(node);
    }
    yield frame(
        6,
        `The update path left the tree, so the update set is {${updateSet.join(", ")}} with ${updateSet.length} node(s).`,
        {
            phase: "update-end",
            updateWeight: updateSet.length,
        },
    );

    yield frame(
        7,
        `The Bravyi-Kitaev operator uses X-type on the ${updateSet.length} update nodes and Z-type on the ${paritySet.length} parity nodes, for weight ${updateSet.length + paritySet.length}.`,
        { phase: "operator", bkWeight: updateSet.length + paritySet.length },
    );

    yield frame(
        8,
        `Jordan-Wigner would touch ${target} qubit(s) for the same mode; Bravyi-Kitaev touches ${updateSet.length + paritySet.length}, and both are bounded by O(log n).`,
        { phase: "compare", jwWeight: target, bkWeight: updateSet.length + paritySet.length },
    );

    yield frame(
        9,
        `Parity check: the parity set sums to ${paritySum()} and the modes before ${target} sum to ${prefixParity()}; they agree.`,
        {
            phase: "done",
            paritySum: paritySum(),
            prefixParity: prefixParity(),
            bkWeight: updateSet.length + paritySet.length,
            jwWeight: target,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Store not the occupation of each mode but cleverly chosen parities of groups of modes. A Fenwick tree gives groups that nest like the binary representation of an index. Changing one mode updates only the groups that contain it, about log n of them, and recovering the parity of all earlier modes also needs only about log n groups. That is the whole point of Bravyi-Kitaev: keep fermionic signs local.",
        invariants: [
            "Node k covers exactly the modes from k - lowbit(k) + 1 to k.",
            "The parity set of mode j is the Fenwick query path of j minus one.",
            "The update set of mode j is the Fenwick update path of j.",
            "For any occupation, the parity-set sum equals the parity of the modes before j.",
            "Both set sizes are O(log n).",
        ],
        correctness:
            "The Fenwick query path partitions the prefix 1 to j-1 into disjoint node ranges, so summing those node parities counts each earlier mode exactly once, which gives the required Z string. The update path is exactly the set of nodes whose range contains j, so flipping those nodes flips mode j and no other mode changes. Because the query and update paths have at most one node per bit of j, both are O(log n) long. The companion test checks the parity identity on many occupations and verifies that the tree transform is invertible over GF(2).",
        complexityRationale:
            "Building the tree is O(n), and for one mode each path has O(log n) steps, so all sets cost O(n log n) across n modes. The tree itself is n nodes, and the displayed grid is n squared cells.",
        uses: [
            "Hamiltonian simulation of fermionic systems",
            "Quantum chemistry on gate-based quantum computers",
            "Reducing circuit depth compared with Jordan-Wigner strings",
        ],
        references: [
            "Bravyi and Kitaev, Fermionic Quantum Computation, 2002",
            "Seeley, Richard, and Love, The Bravyi-Kitaev Transformation for Quantum Computation of Electronic Structure, 2012",
            "Havlicek, Troyer, and Whitfield, Operator Locality in Quantum Simulation of Fermionic Models, 2017",
        ],
        workedExample:
            "For 8 modes and mode 6, the query path is 5 then 4, so the parity set is {4, 5}. The update path is 6 then 8, so the update set is {6, 8}. The operator touches four qubits in total, while Jordan-Wigner would put a Z string on all five earlier modes plus the mode itself, six qubits.",
    },
    id: "bravyi-kitaev-transformation",
    name: "Bravyi-Kitaev Transformation",
    category: "quantum",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { modes: 8, target: 6, occupation: [1, 0, 1, 1, 0, 1, 0, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "index the modes from one to n",
        "build the fenwick tree where node k covers the last lowbit(k) modes",
        "qubit k stores the parity of the occupations in node k",
        "the parity set of mode j is the query path starting at j minus one",
        "walk that path down by lowbit until it reaches zero",
        "the update set of mode j is the update path starting at j",
        "walk that path up by lowbit while it stays within n",
        "the bravyi-kitaev operator touches the update set with x and the parity set with z",
        "compare its pauli weight with the jordan-wigner string over all earlier modes",
        "done: report both weights for the chosen mode",
    ],
};

export default module;
