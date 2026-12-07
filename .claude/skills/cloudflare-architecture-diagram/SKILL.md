---
name: cloudflare-architecture-diagram
description: Draw infrastructure/architecture diagrams in the AWS reference-architecture style (title block, group frames, numbered step badges, legend sidebar) using official Cloudflare, GitHub and Takumi Guard icons. Use when asked for an infra/architecture diagram of a Cloudflare Workers/D1/R2/KV/Queues app or its CI/CD. Outputs .drawio (editable), .svg, .html and a PNG preview.
allowed-tools: Bash, Read, Write, Glob, Grep
user-invocable: true
---

Modelled on AWS's `aws-architecture-diagram` skill (awslabs/agent-plugins, Apache-2.0): same visual language and workflow, but the icons are Cloudflare's. A small generator turns one JSON spec into draw.io XML and SVG with identical coordinates, so you never hand-compute XML.

## Workflow

1. **Find the facts.** Read `cloudflare.config.ts` / `wrangler.*`, `package.json`, `.github/workflows/*`, `.github/dependabot.yml`, `bunfig.toml`. List: entry points, bindings (D1, KV, R2, Queues, secrets), external services (OAuth, registries), CI/CD. Never open `.env*`, `.dev.vars`, `lefthook.yml`.
2. **Write a spec** (`docs/architecture.spec.json`). See `docs/architecture.spec.json` in this repo for a full example.
3. **Build:** `python3 .claude/skills/cloudflare-architecture-diagram/scripts/build.py docs/architecture.spec.json docs`
4. **Look at it.** `rsvg-convert -w 1700 docs/architecture.svg -o /tmp/preview.png`, then Read the PNG. Fix anything that overlaps and rebuild. Do not call it done unmodified from the first render.
5. Report the files. Commit `.drawio` + `.svg`; the `.html`/`.png` are optional.

## Spec

`width`, `height`, `title`, `subtitle`, `groups[]` (`label,x,y,w,h,color,dashed,logo`), `nodes[]` (`id,icon,x,y,label,sub[],color`), `edges[]` (`from,to,fromSide,toSide,fromAt,toAt,via[[x,y]],label,dashed,both,step,badgeAt`), `legend` (`x`, `steps[[n,"Title|description"]]`, `solid`, `dashed`). Sides are `l r t b`; `fromAt`/`toAt` are 0-1 fractions on the 56px tile.

## Layout rules (learned the hard way)

- Tiles are 56x56 on a 10px grid. Labels sit below the tile (bold name, then up to three 10.5px grey lines), about 60px tall.
- **Never let an edge leave a tile's bottom or cross a label.** Exit left/right/top, or route with `via` around the text.
- Edges are orthogonal. Give every edge a label, and use `via` for any route that would cross another tile.
- Number the edges (`step`) in reading order; badges go at the source end. Use `badgeAt` when a default badge would touch a label or another edge.
- Solid = runtime traffic. Dashed = deploy/config/update paths. External services sit outside the Cloudflare frame, in the order a request reaches them.
- Keep the Cloudflare frame to what runs on Cloudflare. CI/CD, registries and OAuth providers are outside it.

## Icons

`icons/` holds the assets; see `references/icons.md` for sources and licences. Add a Cloudflare icon with `gh api repos/cloudflare/cloudflare-docs/contents/src/icons/<name>.svg -H "Accept: application/vnd.github.raw"` (monochrome, drawn white on an orange tile). Brand marks (GitHub, Cloudflare logo, Takumi Guard) are used unmodified. If no official icon exists for something, use a plain neutral shape and say so; never imitate a brand mark.
