# Local ELF packaging

This folder is reserved for the desktop-only PS5 payload packaging implementation.

The online build path is deliberately not reused: it depends on a Cloudflare Worker and GitHub Actions, and its payload metadata/NoNotify handling is not part of the launcher source alone.

Before enabling a desktop Build button, this component must:

1. Acquire and verify a compatible local PS5 Payload SDK/toolchain.
2. Embed the selected cached ELF payloads in the launcher in the exact user-defined order.
3. Preserve the configured pause (milliseconds) between payload sends.
4. Port and verify the online NoNotify behavior for every supported payload type.
5. Support the optional end-of-run notification configuration.
6. Validate the output ELF and keep all intermediate files inside the desktop app's own build directory.

Until these checks pass, the desktop UI must not imply that a completed local RunPayload.elf can be generated.
