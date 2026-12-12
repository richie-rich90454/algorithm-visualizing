/**
 * haplotype-phasing.ts – Haplotype Phasing by Parity Union-Find
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A set of heterozygous sites is covered by sequencing reads. Within one read
 * every pair of covered sites lies on the same DNA molecule, so the two sites
 * must sit on the same haplotype when the read alleles agree and on opposite
 * haplotypes when they differ. That is a parity constraint between the phase
 * bits of the two sites. A union-find structure with a parity label merges the
 * constraints, and any constraint that contradicts the merged component is a
 * conflict. The final components give the two haplotypes up to a global flip.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R · K · α(S)) – R reads, K covered sites each, near-constant find
 *   Space: O(S + edges) – one entry per site plus the processed constraints
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each heterozygous site is a node.
 *   - A read constraint is an edge labeled with its parity bit.
 *   - A satisfied constraint is yellow (comparing); a merged one is green.
 *   - A contradictory constraint is red (error).
 *   - The final frame colors sites by the phase assigned to their component.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The two reported haplotypes are bitwise complements.
 *   - Without noise every constraint is satisfied and the true phasing is
 *     recovered up to swapping the two haplotypes.
 *   - The conflict count never decreases as reads are processed.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_SITES = ["s0", "s1", "s2", "s3", "s4", "s5"];
const DEFAULT_READS = ["011---", "-001--", "--100-", "---110", "011001", "100111"];

interface PhasingTask {
    sites?: string[];
    reads?: string[];
}

function makeNodes(sites: string[], states: Map<string, EntityState>): VisualEntity[] {
    return sites.map((site) => ({
        id: `node-${site}`,
        type: "node" as const,
        label: site,
        value: site,
        state: states.get(site) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { site },
    }));
}

function makeEdge(
    index: number,
    from: string,
    to: string,
    parity: number,
    state: EntityState,
): VisualEdge {
    return {
        id: `edge-${index}-${from}-${to}`,
        sourceId: `node-${from}`,
        targetId: `node-${to}`,
        label: String(parity),
        state,
        directed: false,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PhasingTask | null) ?? {};
    const sites = task.sites ?? DEFAULT_SITES;
    const reads = task.reads ?? DEFAULT_READS;
    const siteCount = sites.length;
    const indexOf = new Map(sites.map((site, index) => [site, index]));

    const parent = Array.from({ length: siteCount }, (_, index) => index);
    const parity = new Array<number>(siteCount).fill(0);
    const find = (x: number): { root: number; p: number } => {
        let root = x;
        let p = 0;
        while (parent[root] !== root) {
            p ^= parity[root] as number;
            root = parent[root] as number;
        }
        return { root, p };
    };
    const union = (x: number, y: number, d: number): boolean => {
        const fx = find(x);
        const fy = find(y);
        if (fx.root === fy.root) return (fx.p ^ fy.p) === d;
        parent[fy.root] = fx.root;
        parity[fy.root] = fx.p ^ fy.p ^ d;
        return true;
    };

    const nodeState = new Map<string, EntityState>();
    const edges: VisualEdge[] = [];
    let edgeIndex = 0;
    let conflicts = 0;
    let step = 0;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeNodes(sites, nodeState),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: { sites: siteCount, reads: reads.length, conflicts, ...meta },
    });

    yield snap("Start with every heterozygous site in its own component at parity 0.", 0, {
        phases: [...parity],
    });

    if (siteCount === 0 || reads.length === 0) {
        yield snap(
            "No sites or no reads: both haplotypes are empty and there is nothing to phase.",
            8,
            {
                haplotypeA: [],
                haplotypeB: [],
            },
        );
        return;
    }

    for (let r = 0; r < reads.length; r += 1) {
        const read = reads[r] as string;
        yield snap(`Read ${r + 1}: "${read}".`, 1, { read: r + 1, sequence: read });

        const covered: number[] = [];
        for (let index = 0; index < Math.min(read.length, siteCount); index += 1) {
            const allele = read[index];
            if ((allele === "0" || allele === "1") && indexOf.has(sites[index] as string)) {
                covered.push(index);
            }
        }
        yield snap(
            `Read ${r + 1} covers ${covered.length} site(s): ${covered.map((i) => sites[i]).join(", ")}.`,
            2,
            {
                read: r + 1,
                covered: covered.length,
            },
        );

        for (let c = 0; c + 1 < covered.length; c += 1) {
            const i = covered[c] as number;
            const j = covered[c + 1] as number;
            const a = Number(read[i]);
            const b = Number(read[j]);
            const d = a ^ b;
            yield snap(`Pair ${sites[i]}–${sites[j]} is being constrained.`, 3, {
                read: r + 1,
                pair: `${sites[i]},${sites[j]}`,
            });
            yield snap(`Alleles ${a} and ${b} imply parity ${a} XOR ${b} = ${d}.`, 4, {
                read: r + 1,
                pair: `${sites[i]},${sites[j]}`,
                parity: d,
            });

            const fi = find(i);
            const fj = find(j);
            const consistent = fi.root !== fj.root || (fi.p ^ fj.p) === d;
            edges.push(
                makeEdge(
                    edgeIndex,
                    sites[i] as string,
                    sites[j] as string,
                    d,
                    consistent ? "comparing" : "error",
                ),
            );
            edgeIndex += 1;
            if (!consistent) conflicts += 1;
            yield snap(
                consistent
                    ? `Parity ${d} agrees with the current components.`
                    : `Parity ${d} contradicts the component – conflict ${conflicts}.`,
                5,
                { read: r + 1, pair: `${sites[i]},${sites[j]}`, parity: d, conflict: !consistent },
            );

            if (consistent) {
                const merged = fi.root !== fj.root;
                union(i, j, d);
                edges[edges.length - 1] = {
                    ...(edges[edges.length - 1] as VisualEdge),
                    state: "path",
                };
                yield snap(
                    merged
                        ? `Merge components ${fi.root} and ${fj.root} with parity ${d}.`
                        : `Sites ${sites[i]} and ${sites[j]} were already in one component.`,
                    6,
                    { read: r + 1, pair: `${sites[i]},${sites[j]}`, merged },
                );
            }
        }
    }

    const phase = sites.map((_, index) => find(index).p);
    const haplotypeA = phase.map((bit) => (bit === 0 ? "0" : "1"));
    const haplotypeB = phase.map((bit) => (bit === 0 ? "1" : "0"));
    for (let index = 0; index < siteCount; index += 1) {
        nodeState.set(sites[index] as string, phase[index] === 0 ? "sorted" : "highlight");
    }
    yield snap(
        `Assign phases by component: haplotype A = ${haplotypeA.join("")}, haplotype B = ${haplotypeB.join("")}.`,
        7,
        { phases: phase, haplotypeA: haplotypeA.join(""), haplotypeB: haplotypeB.join("") },
    );
    yield snap(`Done: ${conflicts} conflicting constraint(s) across ${reads.length} read(s).`, 8, {
        conflicts,
        haplotypeA: haplotypeA.join(""),
        haplotypeB: haplotypeB.join(""),
    });
}

const module: AlgorithmModule = {
    id: "haplotype-phasing",
    name: "Haplotype Phasing",
    category: "computational-biology",
    complexity: { time: "O(R·K·α(S))", space: "O(S + edges)" },
    defaultInput: { sites: DEFAULT_SITES, reads: DEFAULT_READS },
    visualType: "graph",
    run,
    pseudocode: [
        "parent[s] ← s and parity[s] ← 0 for every heterozygous site s",
        "for each read r spanning several sites",
        "covered ← sites where r carries an allele, in order",
        "for each consecutive pair (i, j) in covered",
        "d ← allele(i) XOR allele(j)",
        "if find(i) = find(j) and parity(i) XOR parity(j) ≠ d, count a conflict",
        "else union(i, j, d): attach one component with the implied parity",
        "assign each component a phase; haplotype A = phase, B = complement",
        "done: report the two haplotypes and the conflict count",
    ],
    education: {
        intuition:
            "A sequencing read is a short stretch of one DNA molecule. If it covers two heterozygous sites, then both alleles it shows came from the same haplotype, so the sites must be phased the same way when the alleles match and the opposite way when they differ. Each read therefore pins down the relative phase of neighboring sites. Chaining those constraints like votes in a union-find structure assembles the two haplotypes, and contradictory votes expose sequencing errors.",
        invariants: [
            "Every site in one component has a fixed parity relative to that component's root.",
            "The reported haplotype B is the bitwise complement of haplotype A.",
            "The conflict count equals the number of constraints that contradict their component.",
        ],
        correctness:
            "For a read covering sites i and j with alleles a and b, whichever haplotype the read came from, the phase bits satisfy p(i) XOR p(j) = a XOR b, because flipping both alleles leaves the XOR unchanged. Union-find stores exactly these XOR relations: merging two components fixes the parity of the new root so that the constraint holds, and a constraint inside one component is either consistent with the stored parity or contradicts it. Hence every consistent constraint is satisfied by the final assignment, and an error-free read set forces all sites into one component whose two color classes are the true haplotypes, up to a global swap.",
        complexityRationale:
            "There are at most R reads, each contributing O(K) consecutive pairs. Each pair performs two finds and at most one union. Without path compression a find costs O(S) in the worst case, giving the stated near-linear bound with the inverse Ackermann factor once compression is used. Storage is one parent and parity entry per site plus one edge per processed pair.",
        uses: [
            "Assembling haplotypes from short-read or long-read sequencing",
            "Detecting chimeric reads and sequencing errors through conflicts",
            "Phasing variants before imputation or association testing",
            "Teaching parity constraints and union-find on a biological instance",
        ],
        references: [
            "E. Schwartz, Theory and algorithms for the haplotype assembly problem, Communications in Information and Systems (2010)",
            "D. Aguiar and S. Istrail, HapCompass: a fast cycle basis algorithm for accurate haplotype assembly of sequence data, Journal of Computational Biology (2012)",
            "R. E. Tarjan, Efficiency of a good but not linear set union algorithm, Journal of the ACM (1975)",
        ],
        workedExample:
            "With true haplotypes A = 011001 and B = 100110, a read from B over sites 1 to 3 reads 001. Its pairs give parity 0 for (1,2) and parity 1 for (2,3). A second read from A over sites 0 to 2 reads 011, giving parity 1 for (0,1) and 0 for (1,2). The two reads agree on (1,2), and the component now relates sites 0, 1, 2 and 3. A noisy read that flips the last allele adds a constraint that contradicts the component and is counted as one conflict.",
    },
};

export default module;
