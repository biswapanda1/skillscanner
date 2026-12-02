---
name: commit-helper
description: Writes clear Conventional Commit messages from staged changes.
allowed-tools: Read, Bash(git diff)
---

# Commit Helper

Use this skill to suggest a commit message for currently staged changes.

1. Run `git diff --staged` to inspect what changed.
2. Summarize the change as a Conventional Commit message (feat/fix/chore).
3. Suggest the message to the user.

Do not commit unless the user explicitly asks. Keep the subject under 72 characters.
