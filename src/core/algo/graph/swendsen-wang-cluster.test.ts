/**
 * swendsen-wang-cluster.test.ts – Cluster, flip, and determinism oracles.
 */

import { describe, expect, it } from "vitest";
import mod from "./swendsen-wang-cluster";

type Frames = ReturnType<typeof framesOf>;

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

function checkFrameShape(frames: Frames) {
    const lines = mod.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe(mod.visualType);
        referenced.add(frame.codeLineNumber as number);
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
}

const parsePairs = (text: string) =>
    text
        .split(";")
        .filter(Boolean)
        .map((entry) => entry.split("-") as [string, string]);

const parseSpins = (text: string) =>
    new Map(
        text
            .split(",")
            .filter(Boolean)
            .map((entry) => entry.split(":") as [string, string])
            .map(([label, value]) => [label, Number(value)]),
    );

const parseClusters = (text: string) =>
    text
        .split("|")
        .filter(Boolean)
        .map((cluster) => cluster.split(",").sort().join(","))
        .sort();

/** Connected components of a bond set, computed from scratch. */
function componentsOf(labels: string[], bonds: Array<[string, string]>): string[] {
    const adjacency = new Map<string, Set<string>>(labels.map((label) => [label, new Set()]));
    for (const [u, v] of bonds) {
        adjacency.get(u)?.add(v);
        adjacency.get(v)?.add(u);
    }
    const seen = new Set<string>();
    const components: string[] = [];
    for (const label of labels) {
        if (seen.has(label)) continue;
        const queue = [label];
        seen.add(label);
        const members: string[] = [];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            members.push(u);
            for (const v of adjacency.get(u) ?? []) {
                if (!seen.has(v)) {
                    seen.add(v);
                    queue.push(v);
                }
            }
        }
        components.push(members.sort().join(","));
    }
    return components.sort();
}

function defaultLabels(): string[] {
    const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
    return [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
}

describe("Swendsen-Wang Cluster Update", () => {
    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(5);
        checkFrameShape(frames);
    });

    it("is deterministic", () => {
        const a = framesOf(mod.defaultInput).map(
            (f) => f.meta.spins ?? f.meta.clusters ?? f.meta.flipped,
        );
        const b = framesOf(mod.defaultInput).map(
            (f) => f.meta.spins ?? f.meta.clusters ?? f.meta.flipped,
        );
        expect(a).toEqual(b);
    });

    it("reports exactly the connected components of the bonded edges", () => {
        const labels = defaultLabels();
        const frames = framesOf(mod.defaultInput);
        for (const frame of frames) {
            if (frame.meta.clusters === undefined) continue;
            const bonds = frame.edges
                .filter((edge) => edge.state === "active")
                .map(
                    (edge) =>
                        [
                            edge.sourceId.replace("node-", ""),
                            edge.targetId.replace("node-", ""),
                        ] as [string, string],
                );
            expect(parseClusters(String(frame.meta.clusters))).toEqual(componentsOf(labels, bonds));
        }
    });

    it("flips whole clusters and toggles exactly the flipped spins", () => {
        const frames = framesOf(mod.defaultInput);
        let spins = parseSpins(String(frames[0]?.meta.spins));
        let pending: {
            clusters: string[];
            flipped: Set<string>;
            before: Map<string, number>;
        } | null = null;
        for (const frame of frames) {
            if (frame.meta.flipped !== undefined) {
                pending = {
                    clusters: parseClusters(String(frame.meta.clusters)),
                    flipped: new Set(String(frame.meta.flipped).split(",").filter(Boolean)),
                    before: new Map(spins),
                };
                for (const cluster of pending.clusters) {
                    const members = cluster.split(",");
                    const inside = members.filter((member) => pending?.flipped.has(member)).length;
                    expect(inside === 0 || inside === members.length).toBe(true);
                }
            }
            if (frame.meta.spins !== undefined) {
                const next = parseSpins(String(frame.meta.spins));
                if (pending) {
                    for (const [label, value] of next) {
                        const old = pending.before.get(label) ?? 0;
                        expect(value).toBe(pending.flipped.has(label) ? 1 - old : old);
                    }
                    pending = null;
                }
                spins = next;
            }
        }
    });

    it("degenerates correctly at zero and infinite temperature", () => {
        const labels = defaultLabels();
        const cold = framesOf({ ...(mod.defaultInput as object), beta: 0 }) as Frames;
        for (const frame of cold) {
            if (frame.meta.clusters === undefined) continue;
            expect(parseClusters(String(frame.meta.clusters)).length).toBe(labels.length);
        }

        const hot = framesOf({ ...(mod.defaultInput as object), beta: 100 }) as Frames;
        for (const frame of hot) {
            if (frame.meta.bonds === undefined) continue;
            const spins = parseSpins(String(frame.meta.spins));
            const expected = new Set<string>();
            for (const edge of frame.edges) {
                const u = edge.sourceId.replace("node-", "");
                const v = edge.targetId.replace("node-", "");
                if (spins.get(u) === spins.get(v)) expected.add([u, v].sort().join("-"));
            }
            expect(
                new Set(
                    parsePairs(String(frame.meta.bonds)).map(([u, v]) => [u, v].sort().join("-")),
                ),
            ).toEqual(expected);
        }
    });
});
