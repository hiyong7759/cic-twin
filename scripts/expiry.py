"""시간이 지나면 바뀌는 정보의 만료 규칙 (docs/data-plan.md 9장, 사용자 승인 2026-11-18)
왜: '공사 중'·'허가만 남음' 같은 상태는 자료가 끝났다고 알려 주지 않으면 화면에 영원히 남는다. 닫을 방법이 없는 상태는 일정 기간이 지나면 화면에서 뺀다.
- 허가만 난 필지(착공일 없음): 가장 최근 허가일로부터 PERMIT_ONLY_YEARS 년이 지나면 뺀다. (건축법상 허가 후 2년 안에 착공하지 않으면 허가 취소 대상이라는 기억에 근거 — 법령 확인 안 함)
- 공사 중 필지(착공일 있음, 사용승인일 없음): 가장 이른 착공일로부터 BUILDING_YEARS 년이 지나면 뺀다."""
import datetime

PERMIT_ONLY_YEARS = 2
BUILDING_YEARS = 4

def _d(v):
    try: return datetime.date(int(v[:4]), int(v[4:6]), int(v[6:8]))
    except (TypeError, ValueError): return None

def _plus(d, years):
    try: return d.replace(year=d.year + years)
    except ValueError: return d.replace(year=d.year + years, day=28)      # 2월 29일

def stale_site(rs, today=None):
    """rs = 한 필지의 사용승인 안 난 허가 기록들. 만료되었으면 True."""
    today = today or datetime.date.today()
    started = sorted(d for d in (_d(r["realStcnsDay"]) for r in rs if r["realStcnsDay"]) if d)
    if started: return _plus(started[0], BUILDING_YEARS) < today
    latest = max((d for d in (_d(r["archPmsDay"]) for r in rs) if d), default=None)
    return latest is not None and _plus(latest, PERMIT_ONLY_YEARS) < today
