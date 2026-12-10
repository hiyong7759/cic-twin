#!/usr/bin/env python3
"""실행기가 찾은 계수 값을 모듈 파일 「구현」 표의 출발값 칸에 적는다(BAL-14 통과 → 표를 고친다).

쓰기: python3 scripts/docs/apply_coef.py 값.json      (값.json = {"키": 값, ...})
- 표의 출발값 칸만 바꾼다. 레버·근거 칸은 그대로.
- `x.<부문>` 줄은 아홉 부문 값을 `{housing:…}` 로 다시 적는다.
- 끝나면 build_sim_docs.py 로 coef.json 을 다시 만들고, 적은 값이 그대로 나왔는지 확인한다(ENG-06).
"""
import importlib.util
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("gen", ROOT / "scripts/docs/build_sim_docs.py")
gen = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gen)


def fmt_num(x):
    if isinstance(x, bool):
        return str(x).lower()
    if isinstance(x, int) or (isinstance(x, float) and x.is_integer() and abs(x) >= 1):
        return str(int(x))
    return format(x, ".6g") if abs(x) >= 1e-4 else format(x, ".6f").rstrip("0")


def fmt(v):
    """출발값 칸 글씨. 묶음 값은 표가 쓰는 꼴(따옴표 없는 키, 백틱)."""
    def inner(x):
        if isinstance(x, dict):
            return "{" + ",".join(f"{k}:{inner(y)}" for k, y in x.items()) + "}"
        if isinstance(x, list):
            return "[" + ",".join(inner(y) for y in x) + "]"
        return fmt_num(x)
    return f"`{inner(v)}`" if isinstance(v, (dict, list)) else inner(v)


def main():
    want = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    coef = json.loads((ROOT / "web/game/data/coef.json").read_text(encoding="utf-8"))["coef"]
    sectors = gen.SECTORS
    # 부문 키는 줄 하나(`base.<부문>`)로 모은다
    per = {}
    for k, v in want.items():
        base, _, s = k.rpartition(".")
        if s in sectors and f"{base}.{sectors[0]}" in coef:
            per.setdefault(base, {x: coef[f"{base}.{x}"]["value"] for x in sectors})[s] = v
    plain = {k: v for k, v in want.items() if not any(k.startswith(b + ".") and k.rpartition(".")[2] in sectors for b in per)}
    done = set()
    for p in sorted(gen.MOD.glob("*.md")):
        lines = p.read_text(encoding="utf-8").split("\n")
        changed = False
        for i, l in enumerate(lines):
            if not l.startswith("| `"):
                continue
            cells = l.split("|")
            keys = re.findall(r"`([^`]+)`", cells[1])
            for b, d in per.items():
                if keys == [f"{b}.<부문>"]:
                    cells[2] = " " + fmt({s: d[s] for s in sectors if s in d}) + " "
                    done.add(b); changed = True
            hit = [k for k in keys if k in plain]
            if hit:
                vals = gen.split_top(cells[2].strip()) if len(keys) > 1 else [cells[2].strip()]
                if len(keys) > 1 and len(vals) == 1:  # 한 값을 여러 키가 같이 쓰는 줄 → 키마다 적는다
                    vals = vals * len(keys)
                for k in hit:
                    vals[keys.index(k)] = fmt(plain[k])
                    done.add(k)
                cells[2] = " " + " · ".join(vals) + " "
                changed = True
            lines[i] = "|".join(cells)
        if changed:
            p.write_text("\n".join(lines), encoding="utf-8")
    missing = (set(plain) | set(per)) - done
    if missing:
        sys.exit(f"표에서 못 찾은 키: {sorted(missing)}")
    subprocess.run([sys.executable, str(ROOT / "scripts/docs/build_sim_docs.py")], check=True)
    coef = json.loads((ROOT / "web/game/data/coef.json").read_text(encoding="utf-8"))["coef"]
    bad = [k for k, v in want.items() if json.dumps(coef[k]["value"]) != json.dumps(v) and not (
        isinstance(v, (int, float)) and abs(coef[k]["value"] - v) < 1e-9)]
    if bad:
        sys.exit(f"적은 값과 생성된 값이 다르다: {bad}")
    print(f"적음 {len(want)}개")


if __name__ == "__main__":
    main()
