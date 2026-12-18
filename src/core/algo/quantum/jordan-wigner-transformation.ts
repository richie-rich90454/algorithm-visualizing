/**
 * jordan-wigner-transformation.ts - Jordan-Wigner Transformation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Qubits are distinguishable spins, but fermions obey the Pauli exclusion
 * principle and anticommute. The Jordan-Wigner transformation maps fermionic
 * creation and annihilation operators onto qubit Pauli operators:
 *
 *   a[j]   = (product of Z on sites < j) (X[j] + iY[j]) / 2
 *   a[j]+  = (product of Z on sites < j) (X[j] - iY[j]) / 2
 *
 * The trailing Z string supplies the minus signs that make operators on
 * different sites anticommute instead of commute.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) per site, O(n^2) for the whole chain
 *   Space: O(n) for the displayed Pauli strings
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One character per qubit shows I, Z, X, or Y.
 *   - The Z parity string is blue, the active site is yellow.
 *   - Metadata records the term and its coefficient.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface JordanWignerInput {
    qubits?: number;
}

function makeChars(
    n: number,
    site: number,
    kind: "Z" | "X" | "Y",
    activeState: EntityState,
): VisualEntity[] {
    return Array.from({ length: n }, (_, index) => {
        const pauli = index < site ? "Z" : index === site ? kind : "I";
        const state: EntityState = index < site ? "visited" : index === site ? activeState : "idle";
        return {
            id: `qubit-${index}`,
            type: "character" as const,
            label: pauli,
            value: pauli,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, pauli, parity: index < site },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as JordanWignerInput | null) ?? {};
    const n = Math.max(1, Math.min(5, Math.floor(Number(task.qubits ?? 3)) || 3));
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        site: number,
        kind: "Z" | "X" | "Y",
        activeState: EntityState,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeChars(n, site, kind, activeState),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            qubits: n,
            site,
            term: kind === "Z" ? "parity" : kind === "X" ? "lowering" : "raising",
            pauli: Array.from({ length: n }, (_, index) =>
                index < site ? "Z" : index === site ? kind : "I",
            ).join(""),
            coefficientReal: kind === "X" ? 1 / 2 : 0,
            coefficientImag: kind === "Y" ? -1 / 2 : 0,
            ...meta,
        },
    });

    yield emit(`Label ${n} qubit(s) from site 0 to site ${n - 1}.`, 0, -1, "Z", "idle");

    for (let site = 0; site < n; site += 1) {
        yield emit(
            `Site ${site}: put Z on qubits 0 through ${site - 1} to build the parity string.`,
            1,
            site,
            "Z",
            "active",
        );
        yield emit(
            `The Z string on site ${site} flips the sign when a fermion on a lower site is crossed.`,
            2,
            site,
            "Z",
            "visited",
        );
        yield emit(
            `Lowering term a[${site}] uses X on site ${site} with coefficient 1/2.`,
            3,
            site,
            "X",
            "comparing",
            {
                coefficientReal: 1 / 2,
                coefficientImag: 0,
            },
        );
        yield emit(
            `Raising term a[${site}]+ uses Y on site ${site} with coefficient -i/2.`,
            4,
            site,
            "Y",
            "comparing",
            {
                coefficientReal: 0,
                coefficientImag: -1 / 2,
            },
        );
    }

    yield emit(
        `Done: the ${n} fermionic modes are represented by ${n} Pauli strings and obey canonical anticommutation.`,
        5,
        -1,
        "Z",
        "sorted",
        { qubits: n },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A qubit flip looks like X and a phase flip looks like Z. A fermion is different: two operators on different sites must anticommute, meaning swapping them changes the sign. The Jordan-Wigner trick attaches a chain of Z operators to the left of each site, and those Z operators contribute a minus sign exactly when another fermion sits farther left. Locally the fermion is a mix of X and Y.",
        invariants: [
            "Site j carries Z on every site to its left and identity to its right.",
            "The lowering term is (X + iY) over two and the raising term is (X - iY) over two.",
            "The Pauli string for site j contains exactly j Z operators before the local X or Y.",
            "The number of qubits equals the number of fermionic modes.",
        ],
        correctness:
            "On the same site, (X + iY)/2 and (X - iY)/2 are the two nilpotent ladder operators, so their anticommutator is one and their squares vanish. On different sites the local factors commute, but the Z strings each cross the other site's X or Y, and each crossing contributes a factor of minus one. With two crossings the anticommutator picks up minus one while the commutator vanishes. The resulting algebra is exactly the canonical fermionic anticommutation relation.",
        complexityRationale:
            "Each site builds a string of length n and is visited once, so the whole chain costs O(n^2) character writes and O(n) storage for the displayed string.",
        uses: [
            "Mapping fermionic Hamiltonians to qubit hardware",
            "Quantum chemistry and materials simulation",
            "Defining the surface code's fermionic excitations",
            "Converting fermionic tensor networks to spin models",
        ],
        references: [
            "Jordan and Wigner, Uber das Paulische Aquivalenztheorem, 1928",
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Chapter 4",
            "Seeley, Richard, and Love, The Bravyi-Kitaev Transformation for Quantum Computation of Electronic Structure, 2012",
        ],
        workedExample:
            "For three qubits, site 0 is X + iY over 2 with no Z prefix, site 1 is Z(X + iY)/2, and site 2 is ZZ(X + iY)/2. The two Z operators in front of site 2 are what make a[2] anticommute with a[0] even though their local factors act on different qubits.",
    },
    id: "jordan-wigner-transformation",
    name: "Jordan-Wigner Transformation",
    category: "quantum",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { qubits: 3 },
    visualType: "text",
    run,
    pseudocode: [
        "label the qubit chain from zero to n minus one",
        "for each site j, place a Z on every qubit to its left",
        "these Z operators supply the parity string that enforces anticommutation",
        "add a lowering term X plus iY on site j, halved",
        "the matching raising term is X minus iY on site j, halved",
        "done: the fermionic operators obey the canonical anticommutation relations",
    ],
};

export default module;
