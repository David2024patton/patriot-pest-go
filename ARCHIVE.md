# Archive: material not actively used

This branch holds material that was removed from `main` under the repo
cleanliness rule (2026-12-08): main carries only what is actively used;
unused material is never deleted, it moves here, organized, with this
table of contents.

## Contents

| Item | What it is | Where it lived on main | Archived | Why it counts as not actively used | How to bring it back |
| --- | --- | --- | --- | --- | --- |
| `archive/repo-text-copy.txt` | A plain text copy of the whole repo itself (every file's contents concatenated into one file, about 0.9 MB), last rebuilt in commit 2843dd3 after the critic cycle 1 fix loop. | `repo-text-copy.txt` at the repo root on `main` | 2026-12-08 | A search for its name across the whole repo returned zero references: no build file, README, STATUS, code, or doc points at it. It is a self-copy dump of the repo, and the repo itself is the source of truth, so the copy serves no build, deploy, or runtime purpose. | Copy it back to the repo root on main: `git checkout archive/unused-2026-12-08 -- archive/repo-text-copy.txt` then move it to `repo-text-copy.txt`, or take the file straight from this branch. |
