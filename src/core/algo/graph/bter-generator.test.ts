import { describe, expect, it } from "vitest";
import mod from "./bter-generator";

const collect = (input: unknown) => [...mod.run(input)];
const indexOf = (label: string): number => label.charCodeAt(0) - 65;

describe("BTER Graph Generator", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            for (const entity of frame.entities) {
                expect(typeof entity.id).toBe("string");
                expect(["node", "edge", "cell", "bar", "character"]).toContain(entity.type);
                expect(typeof entity.metadata).toBe("object");
            }
        });
    });

    it("terminates after a bounded number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        expect(frames.length).toBeLessThan(500);
    });

    it("references every pseudocode line at least once", () => {
        const frames = collect(mod.defaultInput);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = mod.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic for the same seed", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
    });

    it("produces a simple graph whose blocks are cliques (independent oracle)", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        const degrees = (mod.defaultInput as { degrees: number[] }).degrees;
        const blocks = last.meta.blocks as number[];

        const pairs = new Set<string>();
        for (const edge of last.edges) {
            const a = edge.sourceId.slice(5);
            const b = edge.targetId.slice(5);
            expect(a).not.toBe(b);
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            expect(pairs.has(key)).toBe(false);
            pairs.add(key);
        }

        const degree = new Array(degrees.length).fill(0) as number[];
        for (const key of pairs) {
            const [a, b] = key.split("-") as [string, string];
            degree[indexOf(a)] += 1;
            degree[indexOf(b)] += 1;
        }
        for (let v = 0; v < degrees.length; v += 1) {
            expect(degree[v]).toBeLessThanOrEqual(degrees[v]!);
        }

        const label = (index: number): string => String.fromCharCode(65 + index);
        for (const block of new Set(blocks)) {
            const members = blocks
                .map((value, index) => (value === block ? index : -1))
                .filter((index) => index >= 0);
            for (let i = 0; i < members.length; i += 1) {
                for (let j = i + 1; j < members.length; j += 1) {
                    const a = label(members[i]!);
                    const b = label(members[j]!);
                    expect(pairs.has(a < b ? `${a}-${b}` : `${b}-${a}`)).toBe(true);
                }
            }
        }
    });
});
