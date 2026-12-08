# 🦈 RunPayload

https://sharksit.github.io/RunPayload/

Web-based PS5 ELF payload bundler. It embeds each uploaded ELF unchanged in a single PS5 launcher and sends them sequentially to the local ELF loader at 127.0.0.1:9021.

- Upload multiple prebuilt ELF files.
- Preserve the selected order.
- Validate ELF64 little-endian x86-64 payloads.
- Build a single launcher ELF with GitHub Actions and the PS5 Payload SDK.
- Download the resulting ELF as a workflow artifact.

## Local host test
```sh
python3 builder/build.py --input-dir incoming/example --output-dir dist --host-test
```
This verifies packaging with the host compiler only; it does not produce a PS5-compatible ELF.


## RunPayload Desktop downloads

The public desktop download page is available at https://sharksit.github.io/RunPayload/desktop.html.

- Windows: [RunPayload-Setup.exe](https://github.com/SHARKSIT/RunPayload/releases/latest/download/RunPayload-Setup.exe)
- macOS: [RunPayload-macOS-universal.dmg](https://github.com/SHARKSIT/RunPayload/releases/latest/download/RunPayload-macOS-universal.dmg)

The desktop application source and build pipeline are maintained privately in [SHARKSIT/RunPayload-Build](https://github.com/SHARKSIT/RunPayload-Build). Installers will be available after the first successful desktop release.
