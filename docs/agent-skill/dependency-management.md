# Dependency management

## Purpose
Control third-party package and service risk.

## When to activate
Adding, removing, upgrading, or configuring dependencies/services.

## Required inputs
Manifests, lockfiles, runtime constraints, license and security policy.

## Workflow
1. Check existing capabilities
2. compare maintained options
3. verify official docs
4. add minimal dependency
5. inspect transitive risk
6. test clean install/build.

## Constraints
Do not add dependencies by default or use unmaintained packages without risk acceptance.

## Completion criteria
Dependency is justified, reproducible, and compatible.

## Verification
Review lockfile, license/security findings, clean install, and build.
