#!/usr/bin/env python3
"""설계 문서의 「구현」 계수 표 + 구현 출발값(scripts/dungeon/impl_coef.md) → web/dungeon/data/coef.json

존재 이유: 게임의 숫자는 설계 문서 각 모듈 끝 「구현」 표에 한 번만 적는다(DG-08). 코드에는 숫자를 박지 않고
    이 스크립트가 만든 coef.json 만 읽는다. 설계 표에 아직 없는 첫 판 출발값은 impl_coef.md 에 따로 두고(설계 문서는 승인 없이 고치지 않음) 합친다. 표를 고치면 이 스크립트를 다시 돌린다(--check 는 낡았으면 실패).
    값 글(「6 m/s」, 「보통 0.7 · 좋음 0.25」)을 숫자·목록·사전으로 바꾼다. 몹 유형·보스 패턴·임시 스킬 표는 줄 목록으로 담는다.
사용: python3 scripts/dungeon/build_coef.py [--check]
"""
import json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "docs"))
import build_sim_docs as S  # noqa: E402  표 읽기를 같이 쓴다

ROOT = Path(__file__).resolve().parents[2]
MOD = ROOT / "docs/games/dungeon/modules"
IMPL = Path(__file__).resolve().parent / "impl_coef.md"
OUT = ROOT / "web/dungeon/data/coef.json"
LISTS = {"몹 유형": "mobs", "보스 패턴": "patterns", "임시 스킬": "skills", "임시 직업": "jobs", "러너 격": "ranks"}
NUM = r"-?\d+(?:\.\d+)?"


def num(s):
    s = s.strip()
    m = re.fullmatch(rf"({NUM})\s*(?:m/s|m|초|분|%|번|등급)?", s)
    return float(m.group(1)) if m else None


def val(key, s):
    s = s.strip()
    if key == "ger.family_mod":   # 「날 재사용 ×0.8 · 충격 피해 ×1.3·재사용 ×1.2 · …」 → {계열: {항목: 배}}
        out = {}
        for part in s.split(" · "):
            fam, rest = part.split(" ", 1)
            out[fam] = {k.strip(): float(v) for k, v in re.findall(rf"([^·×]+?)\s*×({NUM})", rest)}
        return out
    if (n := num(s)) is not None:
        return n
    if s.startswith("["):
        return json.loads(s)
    m = re.fullmatch(rf"\S+\s+(\[.*\])", s)            # 「등급별 [0, 1, 2]」
    if m:
        return json.loads(m.group(1))
    m = re.fullmatch(rf"({NUM})\s*~\s*({NUM})", s)      # 「2 ~ 3」
    if m:
        return [float(m.group(1)), float(m.group(2))]
    m = re.fullmatch(rf"(.+?)\s*×\s*({NUM})", s)        # 「최대 체력 × 3」
    if m and "·" not in s:
        return {"of": m.group(1).strip(), "mul": float(m.group(2))}
    if "·" in s:                                        # 「보통 0.7 · 좋음 0.25」
        out = {}
        for part in re.split(r"\s+·\s+", s):
            m = re.fullmatch(rf"(.+?)\s+({NUM})\s*(?:m/s|m|초|%|번)?", part.strip())
            if not m:
                raise SystemExit(f"{key}: 읽을 수 없는 값 {s!r}")
            out[m.group(1).strip()] = float(m.group(2))
        return out
    raise SystemExit(f"{key}: 읽을 수 없는 값 {s!r}")


def build():
    coef, tables = {}, {}
    for p in sorted(MOD.glob("*.md")) + [IMPL]:
        t = p.read_text(encoding="utf-8")
        for r in S.table_rows(t, "계수 키"):
            if r[0] in coef:
                raise SystemExit(f"계수 {r[0]} 가 두 곳에 있음 — impl_coef.md 에서 지운다")
            coef[r[0]] = val(r[0], r[1])
        for head, name in LISTS.items():
            lines = t.splitlines()
            for i, line in enumerate(lines):
                c = S.split_row(line)
                if c and c[0] == head:
                    rows = S.table_rows(t, head)
                    tables[name] = [{c[j]: (num(v) if num(v) is not None else v) for j, v in enumerate(r)} for r in rows]
                    break
    coef["tables"] = tables
    return json.dumps(coef, ensure_ascii=False, indent=1, sort_keys=True) + "\n"


if __name__ == "__main__":
    out = build()
    stale = not OUT.exists() or OUT.read_text(encoding="utf-8") != out
    if "--check" in sys.argv:
        print("coef.json 낡음: python3 scripts/dungeon/build_coef.py" if stale else "coef.json 일치")
        sys.exit(1 if stale else 0)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(out, encoding="utf-8")
    print("계수", out.count("\n"), "줄 →", OUT.relative_to(ROOT))
