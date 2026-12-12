/**
 * strong-connectivity-augmentation.test.ts – Contract and closure-based oracle.
 */

import { describe, expect, it } from "vitest";
import augmentation from "./strong-connectivity-augmentation";

type Config = { vertices: string[]; edges: Array<[string, string]> };

const config = augmentation.defaultInput as Config;
const collect = () => [...augmentation.run(augmentation.defaultInput)];

const closure = (edges: Array<[string, string]>): Map<string, Set<string>> => {
    const reach = new Map<string, Set<string>>(config.vertices.map((v) => [v, new Set([v])]));
    for (const [from, to] of edges) {
        reach.get(from)?.add(to);
    }
    for (const k of config.vertices) {
        for (const i of config.vertices) {
            if (!reach.get(i)?.has(k)) {
                continue;
            }
            for (const j of config.vertices) {
                if (reach.get(k)?.has(j)) {
                    reach.get(i)?.add(j);
                }
            }
        }
    }
    return reach;
};

const oracle = (): { expected: number; components: number } => {
    const reach = closure(config.edges);
    const component = new Map<string, number>();
    let count = 0;
    for (const vertex of config.vertices) {
        if (component.has(vertex)) {
            continue;
        }
        for (const other of config.vertices) {
            if (reach.get(vertex)?.has(other) && reach.get(other)?.has(vertex)) {
                component.set(other, count);
            }
        }
        count += 1;
    }
    const outgoing = new Set<number>();
    const incoming = new Set<number>();
    for (const [from, to] of config.edges) {
        const a = component.get(from) as number;
        const b = component.get(to) as number;
        if (a !== b) {
            outgoing.add(a);
            incoming.add(b);
        }
    }
    let sources = 0;
    let sinks = 0;
    for (let id = 0; id < count; id += 1) {
        if (!incoming.has(id)) {
            sources += 1;
        }
        if (!outgoing.has(id)) {
            sinks += 1;
        }
    }
    return { expected: count === 1 ? 0 : Math.max(sources, sinks), components: count };
};

describe("Strong Connectivity Augmentation", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(typeof frame.description).toBe("string");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(augmentation.pseudocode?.length ?? 0);
        });
    });

    it("adds exactly max(sources, sinks) edges and becomes strongly connected", () => {
        const { expected, components } = oracle();
        const frames = collect();
        const final = frames.at(-1);
        expect(final?.meta.components).toBe(components);
        expect(final?.meta.added).toBe(expected);
        expect(final?.meta.stronglyConnected).toBe(true);

        const added = (final?.edges ?? []).filter((edge) => edge.state === "path");
        expect(added.length).toBe(expected);
        const allEdges: Array<[string, string]> = [
            ...config.edges,
            ...added.map((edge) => [
                edge.sourceId.replace("node-", ""),
                edge.targetId.replace("node-", ""),
            ] as [string, string]),
        ];
        const reach = closure(allEdges);
        for (const a of config.vertices) {
            for (const b of config.vertices) {
                expect(reach.get(a)?.has(b)).toBe(true);
            }
        }
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (augmentation.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("terminates with a bounded number of frames", () => {
        expect(collect().length).toBeLessThan(500);
    });
});
