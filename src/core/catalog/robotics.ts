/**
 * catalog/robotics.ts - GENERATED. Do not edit by hand.
 *
 * Metadata and code loaders for the 16 algorithms in the
 * robotics category. Regenerate with: bun scripts/gen-manifest.ts
 */

import type { CatalogEntry } from "./index";

export const ENTRIES: CatalogEntry[] = [
    {
        id: "boustrophedon-coverage",
        name: "Boustrophedon Coverage",
        category: "robotics" as const,
        complexity: { time: "O(W*H + F)", space: "O(W*H)" },
        visualType: "grid" as const,
        load: () => import("../algo/robotics/boustrophedon-coverage"),
    },
    {
        id: "iterative-lqr",
        name: "Iterative LQR (iLQR)",
        category: "robotics" as const,
        complexity: { time: "O(I L T)", space: "O(T)" },
        visualType: "grid" as const,
        load: () => import("../algo/robotics/iterative-lqr"),
    },
    {
        id: "markov-localization",
        name: "Grid Markov Localization",
        category: "robotics" as const,
        complexity: { time: "O(T·W·H·K)", space: "O(W·H)" },
        visualType: "grid" as const,
        load: () => import("../algo/robotics/markov-localization"),
    },
    {
        id: "minimum-jerk-trajectory",
        name: "Minimum-Jerk Trajectory",
        category: "robotics" as const,
        complexity: { time: "O(samples)", space: "O(samples)" },
        visualType: "grid" as const,
        load: () => import("../algo/robotics/minimum-jerk-trajectory"),
    },
    {
        id: "ndt-scan-matching",
        name: "NDT Scan Matching",
        category: "robotics" as const,
        complexity: { time: "O(C + I·M·S)", space: "O(C + S)" },
        visualType: "point" as const,
        load: () => import("../algo/robotics/ndt-scan-matching"),
    },
    {
        id: "newton-euler-inverse-dynamics",
        name: "Newton-Euler Inverse Dynamics",
        category: "robotics" as const,
        complexity: { time: "O(L)", space: "O(L)" },
        visualType: "point" as const,
        load: () => import("../algo/robotics/newton-euler-inverse-dynamics"),
    },
    {
        id: "occupancy-grid-mapping",
        name: "Occupancy Grid Mapping",
        category: "robotics" as const,
        complexity: { time: "O(M (R + W H))", space: "O(W H)" },
        visualType: "grid" as const,
        load: () => import("../algo/robotics/occupancy-grid-mapping"),
    },
    {
        id: "pid-controller",
        name: "PID Controller",
        category: "robotics" as const,
        complexity: { time: "O(steps)", space: "O(steps)" },
        visualType: "array" as const,
        load: () => import("../algo/robotics/pid-controller"),
    },
    {
        id: "planar-forward-kinematics",
        name: "Planar Forward Kinematics",
        category: "robotics" as const,
        complexity: { time: "O(L)", space: "O(L)" },
        visualType: "point" as const,
        load: () => import("../algo/robotics/planar-forward-kinematics"),
    },
    {
        id: "pose-graph-optimization",
        name: "Pose Graph Optimization",
        category: "robotics" as const,
        complexity: { time: "O(I (E + (3N)^3))", space: "O(N^2 + E)" },
        visualType: "point" as const,
        load: () => import("../algo/robotics/pose-graph-optimization"),
    },
    {
        id: "pure-pursuit-tracking",
        name: "Pure Pursuit Tracking",
        category: "robotics" as const,
        complexity: { time: "O(S(N + S))", space: "O(S + N)" },
        visualType: "point" as const,
        load: () => import("../algo/robotics/pure-pursuit-tracking"),
    },
    {
        id: "stanley-controller",
        name: "Stanley Controller",
        category: "robotics" as const,
        complexity: { time: "O(S(N + S))", space: "O(S + N)" },
        visualType: "point" as const,
        load: () => import("../algo/robotics/stanley-controller"),
    },
    {
        id: "trapezoidal-velocity-profile",
        name: "Trapezoidal Velocity Profile",
        category: "robotics" as const,
        complexity: { time: "O(N)", space: "O(N)" },
        visualType: "grid" as const,
        load: () => import("../algo/robotics/trapezoidal-velocity-profile"),
    },
    {
        id: "vector-field-histogram",
        name: "Vector Field Histogram (VFH)",
        category: "robotics" as const,
        complexity: { time: "O(S(O + N))", space: "O(S + O + N)" },
        visualType: "point" as const,
        load: () => import("../algo/robotics/vector-field-histogram"),
    },
    {
        id: "velocity-obstacle",
        name: "Velocity Obstacle Avoidance",
        category: "robotics" as const,
        complexity: { time: "O(S C O)", space: "O(S + C + O)" },
        visualType: "point" as const,
        load: () => import("../algo/robotics/velocity-obstacle"),
    },
    {
        id: "zero-moment-point",
        name: "Zero Moment Point",
        category: "robotics" as const,
        complexity: { time: "O(n·S)", space: "O(n + S)" },
        visualType: "point" as const,
        load: () => import("../algo/robotics/zero-moment-point"),
    },
];
