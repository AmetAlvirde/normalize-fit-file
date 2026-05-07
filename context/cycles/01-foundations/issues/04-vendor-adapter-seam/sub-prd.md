# Sub-PRD — Parent #04: Vendor adapter seam

> Translated to `issue.md`. This sub-PRD records the product-level intent —
> user stories and dependencies. Update `issue.md` for ongoing technical work.
> Update this file only if the underlying user stories themselves change.

## Scope

This parent owns the **vendor adapter seam** for `normalize-fit-file`: the
shared assembly that turns vendor-specific parser output into the normalized
shape, and the per-adapter pass list that runs before assembly. Folds in the
former P5 (ordered passes as data).

It does **not** own the compare report (parent P3) or CLI option parsing
(parent P4).

## User stories owned by this parent

- **As a maintainer adding a new vendor adapter (e.g. Polar, Coros)**, I write
  an extractor function that returns an `Extracted` bundle and (optionally)
  declare a `Pass[]` for that vendor's rows. I do not edit `assembleNormalized`,
  I do not edit any other adapter, and the public exports of
  `normalize-fit-file` are untouched.

- **As the maintainer of an existing adapter**, when fit-file-parser or
  `@garmin/fitsdk` changes how it surfaces a message family, I edit only the
  affected adapter's extractor (and its pass list, if relevant). The
  normalized shape and downstream consumers are unaffected.

- **As a contributor adding a third row-key transformation** (a new pass —
  e.g. for a future vendor's display labels), I add the pass to that adapter's
  ordered list. I do not hunt six call sites in `normalizeFFP`. The pass is
  declared as data, not as a chain of function calls.

- **As the package's one real consumer**, my code keeps importing the same
  names from `normalize-fit-file` and gets the same return shapes after this
  parent ships. The release is `1.3.0` — a minor bump, no breaking changes.

## Encounter statements (affecting this scope)

- The first encounter with the seam is reading `parse-ffp.ts` after this
  parent lands. It should read as: **parse → extract → assemble**, top-to-
  bottom, with the pass list visible as a `const`. If a future maintainer
  needs to ask "what does this file do?" beyond that, the seam has not paid off.

- The second encounter is `parse-garmin.ts`, which after this parent should
  look structurally identical to `parse-ffp.ts` (parse → extract → assemble),
  with `passes = []` instead of `[snakeToCamel, strydLabel]`. The
  side-by-side comparison should make the seam self-explanatory.

## Dependencies on other sub-PRDs

- **None upstream.** This parent is the cycle's structural foundation; P3
  (compare report) and P4 (CLI parser) do not block it and are not blocked by
  it. The three parents are independent and can ship in any order, but per
  the cycle's release plan P2 ships first as `1.3.0`.

- **Downstream:** P3 and P4 do not consume `assembleNormalized`,
  `Extracted`, or `Pass`. No coupling.

## Domain terms used

All terms are defined in `context/ubiquitous-language.md`:

- Normalized shape / `NormalizedFitData`
- Adapter (vendor adapter)
- Extractor
- **Extracted** (added 2026-05-06 for this parent)
- **Assembler** (added 2026-05-06 for this parent)
- Pass / collision policy
- FFP, Garmin SDK, Stryd

No new terms are introduced beyond those two glossary additions.

## Out of scope (explicit)

- New vendors. The seam exists, but no Polar/Coros/Suunto adapter ships in
  this parent.
- Public export of new types (`VendorExtractor`, `Extracted`, `Pass`,
  `Assembler` shape). Cycle-wide constraint.
- Changes to the field-rename collision policy or to the Stryd label map.
- Changes to `normalizeGarmin`'s `metadata` source set or fallback chain
  beyond what is needed to route through the assembler. Behavior preserved
  byte-for-byte.
