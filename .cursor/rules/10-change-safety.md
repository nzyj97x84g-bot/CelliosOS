# Change Safety Rules

Prefer small, reversible, phase-aligned changes.

Before closing a task:
- build passes
- tests pass (if available)
- no secrets introduced
- no direct UI integration/data-source calls added
- mutation paths include permission + audit
- changed files and remaining risks are summarized

## Definition of Done

- [ ] Build & tests
- [ ] Architecture boundaries respected
- [ ] Security + audit rules respected
- [ ] Privacy constraints respected
- [ ] Design-system rules respected
- [ ] Documentation updated
