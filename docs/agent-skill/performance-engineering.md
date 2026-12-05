# Performance engineering

## Purpose
Measure and improve latency, throughput, rendering, and resource use.

## When to activate
Performance issue, high-traffic path, large data flow, or optimization.

## Required inputs
Baseline, workload, target devices, runtime, bottleneck evidence.

## Workflow
1. Define metric
2. measure baseline
3. profile bottleneck
4. apply smallest evidence-based fix
5. remeasure comparable workload
6. document trade-offs.

## Constraints
Do not optimize by intuition alone or add cache without invalidation design.

## Completion criteria
Measured bottleneck improves without correctness/security regression.

## Verification
Compare before/after metrics under same conditions.
