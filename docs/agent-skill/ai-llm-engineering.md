# AI/LLM engineering

## Purpose
Engineer model APIs, agents, retrieval, embeddings, and generated content.

## When to activate
AI model/API, agent, RAG, embedding, or prompt workflow.

## Required inputs
Provider/model requirements, data sensitivity, quality targets, cost/latency limits, evaluation set, tool permissions.

## Workflow
1. Verify official docs
2. define structured inputs/outputs
3. treat prompts/retrieval/model output as untrusted
4. restrict tools and consequential actions
5. evaluate quality/cost/latency
6. add bounded failure handling.

## Constraints
Do not promise deterministic correctness or let model output authorize sensitive actions or execute arbitrary code.

## Completion criteria
Evaluation, safety boundaries, cost visibility, and fallbacks are defined.

## Verification
Test prompt injection, malformed output, leakage, tool permissions, refusal, latency, and cost.
