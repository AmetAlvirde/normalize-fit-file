# ADR-0002 — Stable internal report keys with labels at the boundary

## Status

Accepted.

## Context

`runCompareCli` currently computes comparison output directly with dynamic,
label-derived property names. This couples core comparison logic to CLI label
strings and makes it harder to test compute behavior independently from output
labeling.

The parent issue requires byte-for-byte behavior preservation for external
JSON/YAML report shape while introducing an internal typed model.

## Decision

Adopt a typed internal `CompareReport` model that uses stable keys (`a` / `b`,
`aOnly` / `bOnly`, `aTypes` / `bTypes`) throughout computation.

Introduce one boundary function `applyLabels(report, labelA, labelB)` that
rewrites those internal keys into the existing external label-keyed shape.

`applyLabels` performs key renames only; no value transformation or structural
reshaping is allowed.

## Consequences

- Compute helpers remain label-agnostic and easier to test as pure behavior.
- Output compatibility is preserved because labels are applied in one place.
- Property-order compatibility can be audited directly at the boundary.

## Alternatives considered

1. Wrap paired values as nested `{ a, b }` objects everywhere.
   Rejected: boundary would need flattening logic, adding structural transform.
2. Keep label-derived keys throughout computation.
   Rejected: keeps coupling and blocks internal typed boundary.
