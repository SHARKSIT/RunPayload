# RunPayload Desktop

Standalone desktop application, isolated from the online RunPayload website.

## Implemented

- Electron desktop shell and English dark interface
- Add public GitHub repository URLs (no account login or token)
- Read the latest published release and detect `.elf` assets
- Refresh a single repository or the complete local library
- Download ELF assets and validate their ELF signature before caching
- Persist the repository list and cached asset metadata in the user's application data folder
- Windows NSIS installer and macOS universal DMG build configuration

## Run locally

Requirements: Node.js 20+ and npm.

```sh
cd Desktop
npm install
npm start
```

## Build installers locally

```sh
npm run dist:win
npm run dist:mac
```

The Windows installer must be built on Windows. The universal macOS DMG must be built on macOS with a compatible universal Electron toolchain. Code signing and notarization are not configured yet.

## Data and privacy

Repository metadata and downloaded ELF files are stored locally under Electron's per-user application data directory. No payloads are uploaded to the online RunPayload Worker. GitHub public API access is unauthenticated; rate limits may apply.

## Local ELF builder

The repository manager and local cache are the first implementation stage. The PS5 SDK/toolchain integration and final local ELF packager are not yet complete. They must be implemented and tested independently before the desktop app can produce a working `RunPayload.elf`.

The online Worker currently handles build-time behavior that is not present in the standalone launcher source (including per-payload metadata and NoNotify processing). The desktop version will not claim to support those options until that behavior has been ported and verified locally.

## Isolation guarantee

All desktop source, configuration, and documentation live under `Desktop/`. The online site's HTML, JavaScript, CSS, Worker, launcher, builder, and deployment workflows have not been changed.
