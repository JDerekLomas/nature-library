"""Stream a remote CSV (plain or the first member of a .zip) row by row through curl,
without writing it to disk. Stops early when asked, or after a byte cap."""
import csv
import struct
import subprocess
import sys
import zlib

from common import UA, _wait

csv.field_size_limit(1 << 26)


class Truncated(Exception):
    pass


def _chunks(url, cap, state):
    """Yield raw byte chunks from curl; sets state['truncated'] if cap reached."""
    _wait()
    p = subprocess.Popen(
        ["curl", "-sS", "-L", "--fail", "-A", UA, "--connect-timeout", "30", "--max-time", "5400",
         "--retry", "3", "--retry-delay", "5", url],
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    state["proc"] = p
    n = 0
    try:
        while True:
            b = p.stdout.read(1 << 18)
            if not b:
                break
            n += len(b)
            state["bytes"] = n
            yield b
            if cap and n >= cap:
                state["truncated"] = True
                break
        else:
            pass
        if not state.get("truncated"):
            rc = p.wait()
            state["rc"] = rc
            if rc != 0:
                # the transfer broke off: what was read is real but incomplete
                state["incomplete"] = "curl exit %d" % rc
    finally:
        try:
            p.kill()
        except Exception:
            pass
        p.stdout.close()
        p.wait()


def _unzip(chunks, state):
    """Decompress the first member of a zip arriving as a byte stream."""
    buf = b""
    it = iter(chunks)
    while len(buf) < 30:
        try:
            buf += next(it)
        except StopIteration:
            return
    sig, ver, flag, comp, mt, md, crc, cs, us, nlen, elen = struct.unpack("<IHHHHHIIIHH", buf[:30])
    if sig != 0x04034B50:
        raise ValueError("not a zip")
    need = 30 + nlen + elen
    while len(buf) < need:
        buf += next(it)
    state["member"] = buf[30:30 + nlen].decode("utf-8", "replace")
    buf = buf[need:]
    if comp == 0:
        remaining = cs
        while True:
            if buf:
                out = buf[:remaining] if remaining else buf
                remaining -= len(out)
                yield out
                if cs and remaining <= 0:
                    return
            try:
                buf = next(it)
            except StopIteration:
                return
    if comp != 8:
        raise ValueError("zip method %d not supported" % comp)
    d = zlib.decompressobj(-15)
    while True:
        if buf:
            out = d.decompress(buf)
            if out:
                yield out
            if d.eof:
                return
        try:
            buf = next(it)
        except StopIteration:
            return


def _gunzip(chunks):
    d = zlib.decompressobj(31)
    for b in chunks:
        while b:
            out = d.decompress(b)
            if out:
                yield out
            if d.eof:
                # concatenated gzip members
                b = d.unused_data
                d = zlib.decompressobj(31)
            else:
                b = b""


def _lines(chunks):
    tail = b""
    for b in chunks:
        b = tail + b
        i = b.rfind(b"\n")
        if i < 0:
            tail = b
            continue
        tail = b[i + 1:]
        for ln in b[:i + 1].decode("utf-8", "replace").splitlines(True):
            yield ln
    if tail:
        yield tail.decode("utf-8", "replace")


def rows(url, is_zip=False, cap=None, state=None, delimiter=","):
    """Yield csv rows (lists). state dict receives 'bytes', 'truncated', 'rc'.
    is_zip: False (plain), True (first member of a zip) or "gz".

    When the byte cap cuts the stream, the final (possibly partial) row is dropped.
    """
    if state is None:
        state = {}
    ch = _chunks(url, cap, state)
    if is_zip == "gz":
        ch = _gunzip(ch)
    elif is_zip:
        ch = _unzip(ch, state)
    prev = None
    try:
        for row in csv.reader(_lines(ch), delimiter=delimiter):
            if prev is not None:
                yield prev
            prev = row
    except (zlib.error, csv.Error) as e:
        state["error"] = repr(e)
        prev = None
    finally:
        ch.close()
    if prev is not None and not state.get("truncated") and not state.get("error"):
        yield prev


if __name__ == "__main__":
    st = {}
    for i, r in enumerate(rows(sys.argv[1], sys.argv[1].endswith(".zip") or (len(sys.argv) > 2 and sys.argv[2] == "zip"), cap=2_000_000, state=st)):
        if i < 3:
            print(r)
    print(i, st.get("bytes"), st.get("truncated"), st.get("rc"), st.get("member"))
