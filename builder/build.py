#!/usr/bin/env python3
"""Build a PS5 launcher embedding a sorted set of prebuilt payload ELFs."""
import argparse
import pathlib
import struct
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
LAUNCHER = ROOT / "launcher"

def validate(path: pathlib.Path) -> None:
    data = path.read_bytes()
    if len(data) < 64 or data[:4] != b"\x7fELF":
        raise ValueError(f"{path.name}: not an ELF file")
    if data[4] != 2 or data[5] != 1:
        raise ValueError(f"{path.name}: expected ELF64 little-endian")
    if struct.unpack_from("<H", data, 18)[0] != 62:
        raise ValueError(f"{path.name}: expected x86-64 ELF")

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input-dir", required=True, type=pathlib.Path)
    ap.add_argument("--output-dir", required=True, type=pathlib.Path)
    ap.add_argument("--host-test", action="store_true")
    args = ap.parse_args()
    inputs = sorted(p for p in args.input_dir.glob("*.elf") if p.is_file())
    if not inputs:
        ap.error("input directory contains no .elf files")
    for p in inputs:
        validate(p)
    out = args.output_dir.resolve()
    payload_dir = out / "payloads"
    payload_dir.mkdir(parents=True, exist_ok=True)
    for i, p in enumerate(inputs):
        (payload_dir / f"payload_{i:04d}.elf").write_bytes(p.read_bytes())
    asm = [".section .rodata", ".balign 16"]
    for i in range(len(inputs)):
        asm += [f'.global payload_{i}_start', f'.global payload_{i}_end',
                f'payload_{i}_start:', f'.incbin "{(payload_dir / f"payload_{i:04d}.elf").as_posix()}"',
                f'payload_{i}_end:']
    asm += [".section .data.rel.ro", ".balign 8", ".global runpayload_items",
            "runpayload_items:"]
    for i in range(len(inputs)):
        asm += [f".quad payload_{i}_start", f".quad payload_{i}_end"]
    asm += [".global runpayload_count", f".quad {len(inputs)}"]
    (LAUNCHER / "payloads.S").write_text("\n".join(asm) + "\n")
    (out / "payload-count.txt").write_text(str(len(inputs)) + "\n")
    cmd = ["make", "-C", str(LAUNCHER), "ELF=RunPayload.elf",
           f"OUT_DIR={out}"]
    if args.host_test:
        cmd.append("HOST_TEST=1")
    subprocess.run(cmd, check=True)
    produced = LAUNCHER / "RunPayload.elf"
    if produced.exists():
        target = out / "RunPayload.elf"
        produced.replace(target)
    if not (out / "RunPayload.elf").is_file():
        raise SystemExit("Build did not produce RunPayload.elf")
    return 0

if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        print(f"RunPayload build error: {exc}", file=sys.stderr)
        raise SystemExit(1)
