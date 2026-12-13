/**
 * offline-dynamic-connectivity.test.ts - Independent timeline replay oracle,
 * frame shape, line coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./offline-dynamic-connectivity";

type Op = ["add" | "remove" | "query", string, string];
interface Input {
    vertices: string[];
    timeline: Op[];
}

/** Independent oracle: replay every event on a fresh union-find. */
function replay(input: Input): string[] {
    const parent = new Map<string, string>(input.vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) root = parent.get(root) as string;
        while (parent.get(x) !== root) {
            const next = parent.get(x) as string;
            parent.set(x, root);
            x = next;
        }
        return root;
    };
    const out: string[] = [];
    input.timeline.forEach((op, time) => {
        if (op[0] === "query") {
            out.push(`${time}:${find(op[1]) === find(op[2]) ? "yes" : "no"}`);
        } else if (op[0] === "add") {
            const a = find(op[1]);
            const b = find(op[2]);
            if (a !== b) parent.set(a, b);
        } else {
            // Rebuild without this edge to model removal honestly.
            const edges = input.timeline
                .slice(0, time)
                .filter((e): e is ["add", string, string] => e[0] === "add")
                .map((e) => [e[1], e[2]] as [string, string]);
            const removedKey = [op[1], op[2]].sort().join("|");
            const kept = edges.filter(([a, b]) => [a, b].sort().join("|") !== removedKey);
            for (const v of input.vertices) parent.set(v, v);
            for (const [a, b] of kept) {
                const ra = find(a);
                const rb = find(b);
                if (ra !== rb) parent.set(ra, rb);
            }
        }
    });
    return out;
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    const vertexCount = input.vertices.length;
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(vertexCount);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const edge of frame.edges) {
            expect(frame.entities.some((e) => e.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((e) => e.id === edge.targetId)).toBe(true);
        }
    });
}

describe("Offline Dynamic Connectivity", () => {
    it("matches the timeline replay oracle on the default input", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        expect(frames.at(-1)?.meta["answers"]).toBe(replay(input).join(","));
    });

    it("matches the oracle on seeded random timelines", () => {
        let seed = 987654321;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        for (let trial = 0; trial < 10; trial += 1) {
            const vertices = ["A", "B", "C", "D"];
            const timeline: Op[] = [];
            const live = new Set<string>();
            for (let t = 0; t < 16; t += 1) {
                const roll = rand();
                const a = vertices[Math.floor(rand() * vertices.length)] as string;
                const b = vertices[Math.floor(rand() * vertices.length)] as string;
                if (a === b || roll < 0.4) {
                    timeline.push(["query", a, b]);
                } else if (roll < 0.7) {
                    const key = [a, b].sort().join("|");
                    if (!live.has(key)) {
                        live.add(key);
                        timeline.push(["add", a, b]);
                    }
                } else {
                    const key = [a, b].sort().join("|");
                    if (live.has(key)) {
                        live.delete(key);
                        timeline.push(["remove", a, b]);
                    }
                }
            }
            const input = { vertices, timeline };
            const frames = [...mod.run(input)];
            checkFrames(frames, input);
            expect(frames.at(-1)?.meta["answers"]).toBe(replay(input).join(","));
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("handles an empty timeline", () => {
        const frames = [...mod.run({ vertices: ["A"], timeline: [] })];
        expect(frames.length).toBeGreaterThan(0);
        expect(frames.at(-1)?.codeLineNumber).toBe(5);
    });
});
