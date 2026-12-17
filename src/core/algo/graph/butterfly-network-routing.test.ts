import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import butterflyRouting from "./butterfly-network-routing";

const VALID_STATES = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function collect(input: unknown): VisualFrame[] {
    return [...butterflyRouting.run(input)];
}

describe("ButterflyNetworkRouting", () => {
    it("emits well-formed graph frames and terminates", () => {
        let index = 0;
        for (const frame of butterflyRouting.run(butterflyRouting.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(butterflyRouting.pseudocode!.length);

            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(VALID_STATES.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID_STATES.has(edge.state)).toBe(true);
            }
            index += 1;
        }
        expect(index).toBeGreaterThan(0);
    });

    it("references every pseudocode line from at least one frame", () => {
        const referenced = new Set<number>();
        for (const frame of butterflyRouting.run(butterflyRouting.defaultInput)) {
            referenced.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < butterflyRouting.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("follows a valid butterfly path of exactly n links (independent oracle)", () => {
        const cases = [
            { dimension: 3, source: "000", target: "101" },
            { dimension: 4, source: "1111", target: "0000" },
            { dimension: 2, source: "01", target: "10" },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const final = frames[frames.length - 1];
            const path = (final.meta.path as string[]).map((entry) => {
                const [level, bits] = entry.split(":");
                return { level: Number(level), bits };
            });
            expect(path.length).toBe(input.dimension + 1);
            expect(path[0].level).toBe(0);
            expect(path[0].bits).toBe(input.source);
            expect(path[path.length - 1].level).toBe(input.dimension);
            expect(path[path.length - 1].bits).toBe(input.target);

            for (let i = 1; i < path.length; i += 1) {
                const previous = path[i - 1];
                const current = path[i];
                expect(current.level).toBe(previous.level + 1);
                const level = previous.level;
                const straight = current.bits === previous.bits;
                const flipped =
                    current.bits ===
                    previous.bits.slice(0, level) +
                        (previous.bits[level] === "1" ? "0" : "1") +
                        previous.bits.slice(level + 1);
                expect(straight || flipped).toBe(true);
            }
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(JSON.stringify(collect(butterflyRouting.defaultInput))).toBe(
            JSON.stringify(collect(butterflyRouting.defaultInput)),
        );
    });
});
