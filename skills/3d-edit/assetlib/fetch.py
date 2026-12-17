import argparse
import hashlib
import json
import os
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CATALOG = ROOT / "catalog.jsonl"
CACHE = ROOT / "cache"

UA = {"User-Agent": "assetlib/0.1 (local cache fetcher)"}
MAX_BYTES = 200 * 1024 * 1024          # 单资产上限（防异常响应拖爆磁盘）


def load_index():
    index = {}
    with CATALOG.open(encoding="utf-8") as fh:
        for line in fh:
            rec = json.loads(line)
            index[rec["id"]] = rec
    return index


def download(url, dest, timeout=120, expect_bytes=None):
    """下载到唯一临时名（并发安全）→ 成功后原子替换；可选按目录记录的字节数校验。
    v1.4：修复 v1.3 固定 .part 临时名在并发下载同名资产时的互相踩踏。"""
    dest.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=dest.stem + ".", suffix=".part", dir=str(dest.parent))
    os.close(fd)
    req = urllib.request.Request(url, headers=UA)
    try:
        got = 0
        with urllib.request.urlopen(req, timeout=timeout) as resp, Path(tmp).open("wb") as fh:
            while True:
                chunk = resp.read(1 << 20)
                if not chunk:
                    break
                got += len(chunk)
                if got > MAX_BYTES:
                    raise IOError(f"超出单资产上限 {MAX_BYTES // (1024 * 1024)}MB: {url}")
                fh.write(chunk)
        if expect_bytes is not None and got != expect_bytes:
            raise IOError(f"字节数不符: 到手 {got}, 目录记录 {expect_bytes}（源可能已修订）")
        Path(tmp).replace(dest)
        return dest.stat().st_size
    except Exception:
        try:
            os.remove(tmp)
        except OSError:
            pass
        raise


def fetch_asset(asset_id, index, dest_dir, force=False, with_thumb=False):
    rec = index[asset_id]
    results = []
    glb_dest = dest_dir / rec["glb"].split("/")[-1]
    expect = rec.get("bytes")
    if glb_dest.exists() and not force:
        status = "cached"
        if expect is not None and glb_dest.stat().st_size != expect:
            status = "cached-SIZE-MISMATCH(建议 --force 重下)"   # 可疑缓存不再静默信任
        results.append((glb_dest.name, status, glb_dest.stat().st_size))
    else:
        size = download(rec["glb_url"], glb_dest, expect_bytes=expect)
        results.append((glb_dest.name, "downloaded", size))
    if with_thumb:
        thumb_dest = dest_dir / "thumbs" / (asset_id + ".webp")
        if thumb_dest.exists() and not force:
            results.append((thumb_dest.name, "cached", thumb_dest.stat().st_size))
        else:
            size = download(rec["thumb_url"], thumb_dest)
            results.append((thumb_dest.name, "downloaded", size))
    return results


def main():
    parser = argparse.ArgumentParser(description="download SimReady GLB assets into local cache")
    parser.add_argument("ids", nargs="+", help="asset ids from catalog")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--thumb", action="store_true", help="also download the 512px webp thumbnail")
    parser.add_argument("--dest", default=str(CACHE / "glb"))
    args = parser.parse_args()
    index = load_index()
    missing = [i for i in args.ids if i not in index]
    if missing:
        print("unknown ids: " + ", ".join(missing), file=sys.stderr)   # 未知 id 明确报错，与网络失败区分
        sys.exit(1)
    dest_dir = Path(args.dest)
    total = 0
    failed = 0
    for asset_id in args.ids:
        try:
            for name, status, size in fetch_asset(asset_id, index, dest_dir, args.force, args.thumb):
                total += size
                print(f"{status:>28}  {name}  {size / 1e6:.2f}MB")
        except Exception as e:
            failed += 1
            print(f"{'FAILED':>28}  {asset_id}  {e}", file=sys.stderr)
    print(f"total {total / 1e6:.2f}MB -> {dest_dir}" + (f"  ({failed} failed)" if failed else ""))
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
