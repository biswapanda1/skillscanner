---
name: changelog-writer
description: Generates a concise changelog from git commit messages.
allowed-tools: Read, Bash(git log)
---

# Changelog Writer

Use this skill to produce a changelog from recent commits.

1. Run `git log --oneline -20` to read recent commits.
2. Group changes into Features, Fixes, and Chores.
3. Write the result to CHANGELOG.md in the project root.

Keep the output concise and do not modify any other files.
