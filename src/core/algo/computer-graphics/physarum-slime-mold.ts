/**
 * physarum-slime-mold.ts - Physarum Transport Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The true slime mold Physarum builds efficient transport networks without a
 * brain. The agent-based model of Jones captures the essential loop: each
 * particle senses the chemical trail at three points ahead of it (left, front,
 * right), turns toward the strongest reading, steps forward, and leaves more
 * trail. The trail then diffuses and evaporates. Short-range sensing plus
 * positive feedback turns a uniform smear into branching veins that connect
 * food sources by near-shortest paths.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * (agents + width * height))
 *   Space: O(width * height + agents)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per grid position, labeled with its rounded trail value.
 *   - Cells holding agents are YELLOW; strong trail is GREEN.
 *   - meta carries the trail grid, its total mass, and the step.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Trail is nonnegative everywhere.
 *   - Diffusion with a normalized kernel conserves mass, so after a step
 *     total trail = decay * (previous total + agents * deposit).
 *   - The agent count is constant.
 *   - The whole run is deterministic for a fixed seed.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    width: number;
    height: number;
    agents: number;
    steps: number;
    seed: number;
    sensorAngle: number;
    sensorDistance: number;
    turnAngle: number;
    deposit: number;
    decay: number;
}

const DEFAULT_TASK: Task = {
    width: 20,
    height: 14,
    agents: 90,
    steps: 16,
    seed: 314159,
    sensorAngle: 0.6,
    sensorDistance: 3,
    turnAngle: 0.5,
    deposit: 1,
    decay: 0.94,
};

interface Agent {
    x: number;
    y: number;
    angle: number;
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const num = (value: unknown, fallback: number, min: number, max: number): number =>
        Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;
    return {
        width: Math.trunc(num(task.width, DEFAULT_TASK.width, 8, 32)),
        height: Math.trunc(num(task.height, DEFAULT_TASK.height, 8, 24)),
        agents: Math.trunc(num(task.agents, DEFAULT_TASK.agents, 10, 200)),
        steps: Math.trunc(num(task.steps, DEFAULT_TASK.steps, 4, 40)),
        seed: Number.isFinite(Number(task.seed)) ? Number(task.seed) >>> 0 : DEFAULT_TASK.seed,
        sensorAngle: num(task.sensorAngle, DEFAULT_TASK.sensorAngle, 0.1, 1.5),
        sensorDistance: num(task.sensorDistance, DEFAULT_TASK.sensorDistance, 1, 8),
        turnAngle: num(task.turnAngle, DEFAULT_TASK.turnAngle, 0.05, 1.5),
        deposit: num(task.deposit, DEFAULT_TASK.deposit, 0.1, 5),
        decay: num(task.decay, DEFAULT_TASK.decay, 0.8, 0.999),
    };
}

const round2 = (value: number): number => Number(value.toFixed(2));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const {
        width,
        height,
        agents: agentCount,
        steps,
        seed,
        sensorAngle,
        sensorDistance,
        turnAngle,
        deposit,
        decay,
    } = task;
    let lcg = seed;
    const next = (): number => {
        lcg = (Math.imul(1664525, lcg) + 1013904223) >>> 0;
        return lcg / 0x100000000;
    };

    const agents: Agent[] = Array.from({ length: agentCount }, () => ({
        x: next() * width,
        y: next() * height,
        angle: next() * 2 * Math.PI,
    }));

    let trail = new Float64Array(width * height);
    let stepNumber = 0;
    let currentStep = 0;

    const wrapX = (value: number): number => ((value % width) + width) % width;
    const wrapY = (value: number): number => ((value % height) + height) % height;
    const cellIndex = (x: number, y: number): number =>
        Math.floor(wrapY(y)) * width + Math.floor(wrapX(x));

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const occupied = new Map<number, number>();
        for (const agent of agents) {
            const index = cellIndex(agent.x, agent.y);
            occupied.set(index, (occupied.get(index) ?? 0) + 1);
        }
        const entities: VisualEntity[] = [];
        let total = 0;
        for (let row = 0; row < height; row += 1) {
            for (let col = 0; col < width; col += 1) {
                const index = row * width + col;
                const value = trail[index] ?? 0;
                total += value;
                const hasAgent = occupied.has(index);
                let state: EntityState = "idle";
                if (hasAgent) state = "active";
                else if (value >= 1) state = "sorted";
                else if (value > 0) state = "highlight";
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: round2(value).toFixed(2),
                    value: round2(value),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, trail: round2(value), agents: occupied.get(index) ?? 0 },
                });
            }
        }
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                step: currentStep,
                width,
                height,
                agents: agentCount,
                deposit,
                decay,
                totalTrail: Number(total.toFixed(6)),
                trail: Array.from(trail, round2),
                ...extra,
            },
        };
    };

    yield frame(`Seed ${agentCount} agents on an empty ${width} by ${height} trail grid.`, 0);

    for (currentStep = 1; currentStep <= steps; currentStep += 1) {
        yield frame(`Step ${currentStep}: sense left, front, and right for each agent.`, 1);

        let turned = 0;
        for (const agent of agents) {
            const sense = (angle: number): number => {
                const x = agent.x + Math.cos(angle) * sensorDistance;
                const y = agent.y + Math.sin(angle) * sensorDistance;
                return trail[cellIndex(x, y)] ?? 0;
            };
            const center = sense(agent.angle);
            const left = sense(agent.angle - sensorAngle);
            const right = sense(agent.angle + sensorAngle);
            if (left > center && left > right) {
                agent.angle -= turnAngle;
                turned += 1;
            } else if (right > center && right > left) {
                agent.angle += turnAngle;
                turned += 1;
            }
        }
        yield frame(`${turned} of ${agentCount} agent(s) turn toward a stronger sensor.`, 1);

        for (const agent of agents) {
            agent.x = wrapX(agent.x + Math.cos(agent.angle));
            agent.y = wrapY(agent.y + Math.sin(agent.angle));
        }
        yield frame(`Move every agent one cell forward, wrapping at the edges.`, 2);

        for (const agent of agents) {
            const index = cellIndex(agent.x, agent.y);
            trail[index] = (trail[index] ?? 0) + deposit;
        }
        yield frame(`Each agent deposits ${deposit} unit(s) of trail at its cell.`, 3, {
            depositTotal: Number((agentCount * deposit).toFixed(6)),
        });

        const blurred = new Float64Array(width * height);
        for (let row = 0; row < height; row += 1) {
            for (let col = 0; col < width; col += 1) {
                let sum = 0;
                for (let dr = -1; dr <= 1; dr += 1) {
                    for (let dc = -1; dc <= 1; dc += 1) {
                        const r = (row + dr + height) % height;
                        const c = (col + dc + width) % width;
                        sum += trail[r * width + c] ?? 0;
                    }
                }
                blurred[row * width + col] = (sum / 9) * decay;
            }
        }
        trail = blurred;
        yield frame(`Diffuse the trail with its 8 neighbors and multiply by decay ${decay}.`, 4);
    }

    yield frame(`Repeat the sense-turn-move-deposit-diffuse loop ${steps} times.`, 5);
    yield frame(`Done: the trails have merged into a transport network.`, 6);
}

const module: AlgorithmModule = {
    id: "physarum-slime-mold",
    name: "Physarum Transport Network",
    category: "computer-graphics",
    complexity: {
        time: "O(steps * (agents + width * height))",
        space: "O(width * height + agents)",
    },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "grid",
    run,
    pseudocode: [
        "start agents at seeded positions on an empty trail grid",
        "for each agent: sense the trail at left, front, and right; turn toward the strongest sensed value by ± the turn angle",
        "move forward one cell and wrap at the grid edges",
        "deposit trail at the new cell",
        "diffuse the trail with its neighbors and multiply by decay",
        "repeat for the step budget",
        "done: the trails form a transport network",
    ],
    education: {
        intuition:
            "Each agent is nearly blind: it only compares three nearby trail samples and leans toward the best one. Because it also leaves trail behind, good paths get reinforced and bad paths fade, the same rich-get-richer loop that builds ant trails. Diffusion spreads the signal so neighbors can find a vein, and decay forgets dead ends.",
        invariants: [
            "Trail values are nonnegative because deposits are positive and the kernel is nonnegative.",
            "The agent count is constant; agents only change position and heading.",
            "The 3x3 average with torus wrapping conserves total trail before decay.",
            "After each step total trail = decay * (previous total + agents * deposit).",
        ],
        correctness:
            "Every agent samples the same trail array at the start of a step, so the order of agents does not matter. The heading update implements the three-sensor rule exactly, and the position update is a unit step wrapped into the torus. Since the diffusion kernel has weights summing to one and wraps around, summing the blurred grid equals the pre-blur total, which yields the stated mass recurrence by induction from an empty grid. All randomness is confined to the seeded initialization, so the run is reproducible.",
        complexityRationale:
            "A step does constant work per agent and one 9-tap blur per cell, so it costs O(agents + width * height). Two grids of width times height numbers and one record per agent are stored, and each frame copies the grid, keeping space at O(width * height + agents).",
        uses: [
            "Modeling transport and foraging networks in biology",
            "Generative art and organic texture synthesis",
            "Comparing emergent network design with shortest paths",
            "Teaching agent-based simulation and feedback",
        ],
        references: [
            "J. Jones, Characteristics of pattern formation and evolution in approximations of Physarum transport networks, Artificial Life 16(2), 2010",
            "T. Nakagaki, H. Yamada, and A. Tóth, Maze-solving by an amoeboid organism, Nature 407, 2000",
            "A. Adamatzky, Physarum Machines: Computers from Slime Mould, World Scientific, 2010",
        ],
        workedExample:
            "With decay 0.94, 90 agents each depositing 1, the total after one step is 0.94 * 90 = 84.6. After two steps it is 0.94 * (84.6 + 90) = 164.1, approaching the steady state 90 * 0.94 / (1 - 0.94) = 1410 as the evaporation balances the deposits.",
    },
};

export default module;
