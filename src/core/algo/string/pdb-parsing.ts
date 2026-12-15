/**
 * pdb-parsing.ts - Reading fixed-column PDB records.
 *
 * PDB files describe macromolecular structures with fixed-width records. An
 * ATOM or HETATM record packs a serial number, atom and residue names, a chain
 * identifier, a residue number, three coordinates, occupancy, and an element
 * symbol into exact columns. Because the columns are fixed, parsing is slicing
 * rather than splitting, and any field may be blank.
 *
 *   Time:  O(lines)
 *   Space: O(atoms)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Atom {
    serial: number;
    atom: string;
    residue: string;
    chain: string;
    resSeq: number;
    x: number;
    y: number;
    z: number;
    element: string;
}

const COLUMNS = ["serial", "atom", "residue", "chain", "x", "y", "z"];

function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function grid(atoms: Atom[], current: number, revealed: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    COLUMNS.forEach((name, col) => entities.push(cell(0, col, name, "sorted")));
    atoms.forEach((atom, row) => {
        const values = [String(atom.serial), atom.atom, atom.residue, atom.chain, atom.x.toFixed(2), atom.y.toFixed(2), atom.z.toFixed(2)];
        values.forEach((value, col) => {
            let state: EntityState = "idle";
            if (row === current) state = col < revealed ? "sorted" : col === revealed ? "active" : "unvisited";
            else if (row < current) state = "visited";
            entities.push(cell(row + 1, col, value, state));
        });
    });
    if (atoms.length === 0) entities.push(cell(1, 0, "no atoms", "idle"));
    return entities;
}

function toNumber(text: string): number {
    const value = Number.parseFloat(text);
    return Number.isFinite(value) ? value : 0;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pdb?: string } | null) ?? {};
    const text = typeof task.pdb === "string" && task.pdb.length > 0
        ? task.pdb
        : [
            "HEADER    DEMO PROTEIN",
            "ATOM      1  N   ALA A   1      11.104  13.207   2.100  1.00 20.00           N",
            "ATOM      2  CA  ALA A   1      12.560  13.207   2.100  1.00 20.00           C",
            "ATOM      3  C   ALA A   1      13.000  14.500   2.100  1.00 20.00           C",
            "ATOM      4  O   GLY B   2       5.000   6.000   7.000  1.00 30.00           O",
            "END",
        ].join("\n");

    const atoms: Atom[] = [];
    let title = "";
    let step = 0;
    let skipped = 0;

    const frame = (entities: VisualEntity[], description: string, line: number, meta: Record<string, number | string | boolean>): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { atoms: atoms.length, skipped, ...meta },
    });

    yield frame([cell(0, 0, "PDB", "idle")], "Read the file one fixed-width record at a time.", 0, {});
    step += 1;

    for (const line of text.split(/\r?\n/)) {
        const record = line.slice(0, 6).trim();
        if (record === "HEADER" || record === "TITLE") {
            title += line.slice(10).trim();
            yield frame(grid(atoms, -1, -1), `${record} record: ${line.slice(10).trim()}.`, 1, { title });
            step += 1;
            continue;
        }
        if (record !== "ATOM" && record !== "HETATM") {
            skipped += 1;
            yield frame(grid(atoms, -1, -1), `Skip ${record || "blank"} record.`, 6, { record });
            step += 1;
            continue;
        }

        const serial = Number.parseInt(line.slice(6, 11).trim(), 10) || 0;
        const atom = line.slice(12, 16).trim();
        const residue = line.slice(17, 20).trim();
        const chain = line.slice(21, 22).trim() || "?";
        const resSeq = Number.parseInt(line.slice(22, 26).trim(), 10) || 0;
        const x = toNumber(line.slice(30, 38));
        const y = toNumber(line.slice(38, 46));
        const z = toNumber(line.slice(46, 54));
        const element = line.slice(76, 78).trim() || atom.slice(0, 1);

        atoms.push({ serial, atom, residue, chain, resSeq, x, y, z, element });
        const row = atoms.length - 1;

        yield frame(grid(atoms, row, 1), `Slice record columns for atom ${serial}.`, 2, { serial });
        step += 1;

        yield frame(grid(atoms, row, 4), `Atom ${atom} of residue ${residue}${resSeq} in chain ${chain}.`, 3, { atom, residue, chain });
        step += 1;

        yield frame(grid(atoms, row, 7), `Coordinates (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) with element ${element}.`, 4, { x, y, z, element });
        step += 1;
    }

    const sum = atoms.reduce((acc, a) => ({ x: acc.x + a.x, y: acc.y + a.y, z: acc.z + a.z }), { x: 0, y: 0, z: 0 });
    const centroid = atoms.length === 0 ? sum : { x: sum.x / atoms.length, y: sum.y / atoms.length, z: sum.z / atoms.length };
    const chains = new Set(atoms.map((a) => a.chain));
    const residues = new Set(atoms.map((a) => `${a.chain}:${a.resSeq}`));

    yield frame(grid(atoms, -1, -1), `Accumulated ${atoms.length} atoms over ${chains.size} chains and ${residues.size} residues.`, 5, { chains: chains.size, residues: residues.size });
    step += 1;

    yield frame(
        grid(atoms, -1, -1),
        `Done: centroid (${centroid.x.toFixed(2)}, ${centroid.y.toFixed(2)}, ${centroid.z.toFixed(2)}), title "${title}".`,
        7,
        { centroidX: centroid.x, centroidY: centroid.y, centroidZ: centroid.z, chainList: [...chains].join(","), chains: chains.size, residues: residues.size },
    );
}

const module: AlgorithmModule = {
    id: "pdb-parsing",
    name: "PDB Parsing",
    category: "string",
    complexity: { time: "O(lines)", space: "O(atoms)" },
    defaultInput: {
        pdb: [
            "HEADER    DEMO PROTEIN",
            "ATOM      1  N   ALA A   1      11.104  13.207   2.100  1.00 20.00           N",
            "ATOM      2  CA  ALA A   1      12.560  13.207   2.100  1.00 20.00           C",
            "ATOM      3  C   ALA A   1      13.000  14.500   2.100  1.00 20.00           C",
            "ATOM      4  O   GLY B   2       5.000   6.000   7.000  1.00 30.00           O",
            "END",
        ].join("\n"),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the file one fixed-width record at a time",
        "if the record is HEADER or TITLE, remember the description",
        "if the record is ATOM or HETATM, slice the fixed columns",
        "read serial, atom name, residue name, chain, and residue number",
        "read x, y, z coordinates as floating-point numbers",
        "accumulate element counts, residues, and the coordinate sum",
        "ignore records that are not structural",
        "report atom count, chain count, and the centroid",
    ],
    education: {
        intuition:
            "A PDB file is a stack of punch-card-like records: each line has a fixed layout, so field boundaries are column numbers rather than separators. Once you know the columns, every record becomes a small struct, and whole-file statistics such as chain counts or a centroid are simple folds over those structs.",
        invariants: [
            "Slicing a record always returns the same columns regardless of the values they hold.",
            "A blank field is treated as a default rather than an error.",
            "The centroid is the coordinate sum divided by the number of atoms.",
        ],
        correctness:
            "The parser reads each record's type from the first six columns and dispatches on it. For atom records it slices exactly the documented ranges, converts numeric fields with a total function that falls back to zero, and appends the result to a list. The final statistics are folds over that list, so they summarize precisely the records that were accepted and nothing else.",
        complexityRationale:
            "Each line is sliced a constant number of times, so time is linear in the number of lines. Storing one struct per atom and a few sets for chains and residues uses space linear in the number of atoms.",
        uses: [
            "Loading experimental structures for molecular viewers",
            "Computing centers and radii for docking or rendering",
            "Converting legacy PDB entries into modern mmCIF data",
        ],
        references: [
            "Berman, H. et al. The Protein Data Bank, Nucleic Acids Research, 2000",
            "PDB Format Specification, wwPDB, version 3.3",
            "Bernstein, F. et al. The Protein Data Bank: a computer-based archival file for macromolecular structures, 1977",
        ],
        workedExample:
            "For the four atoms in the default input, the coordinate sum is (41.664, 46.914, 13.300), so the centroid is (10.416, 11.7285, 3.325). The residues A:1 and B:2 give two distinct residues over two chains.",
    },
};

export default module;
