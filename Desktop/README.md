# RunPayload Desktop

This directory contains the standalone RunPayload desktop application.

## Isolation

The desktop application is developed and maintained entirely inside this directory.
The existing online RunPayload website, its assets, build scripts, Cloudflare Worker,
and deployment workflows remain unchanged.

## Planned components

- `src/` — desktop application source and interface
- `assets/` — desktop-specific icons and resources
- `builder/` — local payload packaging/build integration
- `package.json` — desktop dependencies and scripts
- `README.md` — setup, development, and build instructions

## Distribution targets

- Windows: installer executable
- macOS: DMG, targeting Intel and Apple Silicon where dependencies permit

The desktop app will maintain its own local repository library and cache. No files
from the online application are required to be modified for desktop development.
