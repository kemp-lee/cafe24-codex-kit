# Maintaining cafe24-codex-kit

Keep Node 18 compatibility and the scanner offline. Use only synthetic fixtures. Never fetch a store, commit secrets or upload a skin. Preserve template comments and variable syntax. Pair each new rule with valid and broken cases. Keep JSON fields stable and diagnostics deterministic.

Run npm test, compare the sample with docs/demo-output.txt, then inspect npm pack --dry-run. Read CONTRIBUTING.md. Human review is required for releases.
