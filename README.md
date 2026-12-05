# RunPayload

Web-based PS5 ELF payload bundler. It embeds each uploaded ELF unchanged in a single PS5 launcher and sends them sequentially to the local ELF loader at 127.0.0.1:9021.

## Current MVP
- Upload multiple prebuilt ELF files.
- Preserve the selected order.
- Validate ELF64 little-endian x86-64 payloads.
- Build a single launcher ELF with GitHub Actions and the PS5 Payload SDK.
- Download the resulting ELF as a workflow artifact.

## Important limitations
- This MVP accepts prebuilt ELF files only; source archives are not compiled.
- Per-payload NoDebug/NoToast patching is not implemented. Do not assume those toggles are applied.
- Custom PS5 notifications are not implemented yet.
- A host build is not a PS5 executable. Only the GitHub Actions PS5 SDK build produces the target ELF.

## Build flow
The web client uploads files into `incoming/<job-id>/` using a fine-grained GitHub token, then dispatches the workflow. The workflow compiles and publishes `RunPayload.elf` as a downloadable Actions artifact.

For safety, use a fine-grained token restricted to this repository with **Contents: Read and write** and **Actions: Read and write**. The web client keeps the token in memory only; never paste it into a public page or commit it to the repository. Uploaded inputs are temporary repository contents and should be removed after the build.

## Local host test
```sh
python3 builder/build.py --input-dir incoming/example --output-dir dist --host-test
```
This verifies packaging with the host compiler only; it does not produce a PS5-compatible ELF.
