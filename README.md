# 🦈 RunPayload

https://sharksit.github.io/RunPayload/

Windows: https://sharksit.github.io/RunPayload/desktop.html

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
