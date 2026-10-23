#!/usr/bin/env python3
"""
Kiểm tra thư mục Flyway migration trước khi merge, để backend không chết lúc khởi động.

Luôn kiểm tra (trên working tree):
  1. Tên file đúng quy ước:  V<version>__<mô_tả>.sql  hoặc  R__<mô_tả>.sql
  2. Không có 2 file cùng version (V1.1 == V1_1 == V1.01, V1 == V1.0 theo cách Flyway so sánh)

Thêm khi chạy trong Merge Request (có CI_MERGE_REQUEST_TARGET_BRANCH_NAME):
  3. Không trùng version với file đã có trên nhánh đích (kể cả khi pipeline chưa chạy trên merged result)
  4. File migration mới phải có version > version lớn nhất trên nhánh đích (tránh "out of order")
  5. Không sửa / xóa migration đã có trên nhánh đích (tránh lỗi checksum mismatch)
     -> tắt bằng biến FLYWAY_ALLOW_EDIT_APPLIED=true nếu đang ở giai đoạn dev, chưa deploy đâu cả.
"""
import os
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import PurePosixPath

MIGRATION_DIR = os.environ.get("MIGRATION_DIR", "backend/src/main/resources/db/migration").rstrip("/")
TARGET_BRANCH = os.environ.get("CI_MERGE_REQUEST_TARGET_BRANCH_NAME", "")
ALLOW_EDIT_APPLIED = os.environ.get("FLYWAY_ALLOW_EDIT_APPLIED", "false").lower() == "true"

VERSIONED = re.compile(r"^V(\d+(?:[._]\d+)*)__(.+)\.sql$")
REPEATABLE = re.compile(r"^R__(.+)\.sql$")


def git(*args):
    return subprocess.run(["git", *args], check=True, capture_output=True, text=True).stdout


def normalize(version: str):
    """'1_01.0' -> (1, 1). Flyway coi '_' và '.' như nhau, và bỏ qua số 0 ở cuối."""
    parts = [int(p) for p in re.split(r"[._]", version)]
    while len(parts) > 1 and parts[-1] == 0:
        parts.pop()
    return tuple(parts)


def fmt(version):
    return ".".join(map(str, version))


def list_sql_files(names):
    return sorted(n for n in names if n.lower().endswith(".sql"))


def main() -> int:
    errors = []

    # ---------- 1 + 2: working tree ----------
    if not os.path.isdir(MIGRATION_DIR):
        print(f"✗ Không tìm thấy thư mục migration: {MIGRATION_DIR}")
        return 1

    current = list_sql_files(os.listdir(MIGRATION_DIR))
    by_version = defaultdict(set)  # version -> {tên file}

    for name in current:
        m = VERSIONED.match(name)
        if m:
            by_version[normalize(m.group(1))].add(name)
        elif not REPEATABLE.match(name):
            errors.append(
                f"Tên file sai quy ước: {name}\n"
                f"    Đúng dạng: V<số>__<mô_tả>.sql (chữ V viết hoa, HAI dấu gạch dưới) hoặc R__<mô_tả>.sql.\n"
                f"    Flyway sẽ bỏ qua/báo lỗi file này."
            )

    # ---------- Phần chỉ chạy trong Merge Request ----------
    target_files = []
    if TARGET_BRANCH:
        subprocess.run(["git", "fetch", "--quiet", "origin", TARGET_BRANCH], check=True)
        ref = f"origin/{TARGET_BRANCH}"
        target_files = [
            PurePosixPath(p).name
            for p in git("ls-tree", "-r", "--name-only", ref, "--", MIGRATION_DIR).splitlines()
        ]
        target_files = list_sql_files(target_files)

        # 3: trùng version với nhánh đích
        for name in target_files:
            m = VERSIONED.match(name)
            if m:
                by_version[normalize(m.group(1))].add(name)

        # 4 + 5: so với nhánh đích
        base = git("merge-base", ref, "HEAD").strip()
        diff = git("diff", "--name-status", "--no-renames", base, "HEAD", "--", MIGRATION_DIR)
        target_versions = [normalize(VERSIONED.match(n).group(1)) for n in target_files if VERSIONED.match(n)]
        max_target = max(target_versions) if target_versions else None

        for line in diff.splitlines():
            status, path = line.split("\t", 1)
            name = PurePosixPath(path).name
            m = VERSIONED.match(name)
            if not m:
                continue
            ver = normalize(m.group(1))
            if status == "A":
                # Trùng version đã báo ở mục 3; ở đây chỉ báo version duy nhất nhưng thấp hơn nhánh đích
                if max_target is not None and ver <= max_target and len(by_version[ver]) == 1:
                    errors.append(
                        f"Migration mới {name} có version {fmt(ver)} <= version lớn nhất trên '{TARGET_BRANCH}' "
                        f"({fmt(max_target)}).\n"
                        f"    Hãy rebase lên '{TARGET_BRANCH}' rồi đặt version > {fmt(max_target)}."
                    )
            elif status in ("M", "D") and not ALLOW_EDIT_APPLIED:
                action = "sửa" if status == "M" else "xóa"
                errors.append(
                    f"Bạn đã {action} migration có sẵn trên '{TARGET_BRANCH}': {name}\n"
                    f"    Flyway sẽ báo checksum mismatch ở DB đã chạy migration này. "
                    f"Hãy tạo migration V mới thay vì {action} file cũ."
                )

    # ---------- Báo cáo trùng version ----------
    for ver in sorted(by_version):
        files = sorted(by_version[ver])
        if len(files) > 1:
            errors.append(
                f"TRÙNG VERSION V{fmt(ver)}:\n" + "\n".join(f"      - {f}" for f in files) +
                "\n    Flyway sẽ lỗi 'Found more than one migration with version "
                f"{fmt(ver)}' khi khởi động. Hãy đổi 1 trong các file sang version chưa dùng."
            )

    # ---------- Kết quả ----------
    total = len([n for n in current if VERSIONED.match(n)])
    if errors:
        print(f"✗ Kiểm tra Flyway migration THẤT BẠI ({len(errors)} lỗi):\n")
        for i, e in enumerate(errors, 1):
            print(f"  [{i}] {e}\n")
        return 1

    scope = f" (đã so với origin/{TARGET_BRANCH})" if TARGET_BRANCH else ""
    print(f"✓ OK: {total} migration versioned, không trùng version{scope}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
