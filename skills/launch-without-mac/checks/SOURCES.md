# Where these checks come from

Four skills by other people, MIT licensed. Each folder has its LICENSE. The texts are unchanged. `SKILL.md` is called `GUIDE.md` here, so that they do not install as separate skills. Left out were test files, saved copies of Apple's pages and files for other AI programs.

| Folder | Made by | Version |
|---|---|---|
| `security-audit` | Cloudflare: github.com/cloudflare/security-audit-skill | The six-phase version. Cloudflare's newest is a larger rewrite; to use it, put its `skills/security-audit` here |
| `never-reject` | AryanAliPro: github.com/AryanAliPro/never-reject | commit 9d57657 |
| `app-store-preflight-skills` | truongduy2611: github.com/truongduy2611/app-store-preflight-skills | commit cfd9c73 |
| `apple-appstore-reviewer` | github.com/github/awesome-copilot, `skills/apple-appstore-reviewer` | commit 12431b1 |

They are read by `references/checks.md`. `scripts/ready.mjs` runs `never-reject/scripts/preflight_audit.py`, and `prepare.mjs` copies `never-reject/scripts/simulator_review.py` into the project.
