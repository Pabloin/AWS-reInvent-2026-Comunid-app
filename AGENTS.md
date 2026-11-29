# GitHub access for this repository

- The `origin` remote uses the `github-Pabloin` SSH alias. An SSH or DNS failure on that route does not establish that GitHub API access is unavailable.
- Before reporting that the remote cannot be checked, run `gh auth status` and verify repository access with `gh api repos/Pabloin/AWS-reInvent-2026-Comunid-app` using the intended account. Do not infer API access from SSH or authentication status alone.
- For read-only checks of remote branches, commits, and files, use `gh api` when SSH fails. Check the live GitHub response before relying on cached `origin/*` references.
- The canonical repository is `Pabloin/AWS-reInvent-2026-Comunid-app`. Old repository paths may redirect, but use the canonical path for new commands and configuration.
- Never print, copy, or store token values. Preserve the existing GitHub CLI profiles, SSH aliases, and keyring entries.
