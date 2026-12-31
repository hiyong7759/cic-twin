// 공개 배포용 실시간 중계 서버(Cloudflare Worker + Durable Object). 로컬 scripts/serve.py·live.py 의 /api/env·/api/live·/api/bus/* 를 같은 응답 모양으로 옮긴 것.
// 왜: 브라우저가 공공데이터포털 키를 쓰지 않게 서버가 대신 받아 나눠 준다. 공개 서버에서는 Host 검사로 남용을 막을 수 없어(보안 진단 2026-12-03),
//     ① 외부 API 는 방문자 요청이 아니라 서버가 정해진 주기로 한 번만 부르고(모두가 같은 값을 받음), ② 접속한 곳(IP)마다 요청 수를 제한하고,
//     ③ 자료 종류마다 하루 호출 상한을 따로 둔다. 버스 도착은 혁신도시 정류소만, 버스 위치는 혁신도시를 지나는 노선만 받는다(사용자 2026-12-03 "권장대로 해").
// 바뀌는 정보: 기상청 초단기실황·에어코리아(10분), 충전기 상태(3분, 한 시간마다 전체), 버스 위치(2분, 노선을 둘로 나눠 1분마다 절반씩), 버스 도착(누를 때, 30초 보관).
// 우리 시내 충전기·혁신도시 정류소·노선 목록은 빌드 결과에서 scripts/package_web.py 가 worker/gen/meta.json 으로 만든다.
// 키: wrangler secret DATA_GO_KR_KEY (로컬 시험은 .dev.vars). 키는 응답·로그에 남기지 않는다(오류는 종류만).
import META from "./gen/meta.json";
import { toPublic, recKey } from "../web/onsite.js";   // 업장마다 마지막 입력 + 이력: 공개 지도와 같은 규칙
export { Board } from "./board.js";                     // 동네 소식 게시판(사용자 2026-12-10 "좋아 구현하자", docs/board-sian.html)

const KST_MS = 9 * 3600e3;
const kstNow = () => new Date(Date.now() + KST_MS);                 // getUTC* 가 한국 시각
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
const stamp = (ms) => { const d = new Date(ms + KST_MS); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const num = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : null; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const KMA = "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst";
const KMA_F = "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtFcst";   // 하늘상태(SKY)는 실황에 없어 초단기예보에서 (장면 날씨 연출, 2026-12-07)
const AIR = "https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty";
const EV_INFO = "https://apis.data.go.kr/B552584/EvCharger/getChargerInfo";
const EV_STAT = "https://apis.data.go.kr/B552584/EvCharger/getChargerStatus";
const TAGO = "https://apis.data.go.kr/1613000/";
const GRADE = { 1: "좋음", 2: "보통", 3: "나쁨", 4: "매우나쁨" };
const SKY = { 1: "맑음", 3: "구름많음", 4: "흐림" };
const PTY = { 0: "없음", 1: "비", 2: "비/눈", 3: "눈", 5: "빗방울", 6: "빗방울눈날림", 7: "눈날림" };
const EVCODE = { 2: "free", 3: "use", 4: "off", 5: "off", 1: "unk", 9: "unk" };

// 주기·상한 (근거는 scripts/live.py·serve.py 와 같다. 상한은 API 마다 하루 한도의 90% 안쪽)
const ENV_S = 600, EV_S = 180, REBASE_S = 3600, POS_S = 120, ARR_S = 30;
const CAP = { env: 400, sky: 200, ev: 900, pos: 9000, arr: 9000 };              // TAGO 위치·도착은 서로 다른 API 라 한도도 따로(각 10,000)
const WATCH_S = 600;                                                  // 마지막 요청 뒤 10분이 지나면 아무도 안 본다고 보고 외부 호출을 멈춘다
const POS_WATCH_S = 300;                                              // 버스 위치는 '버스' 칩을 켠 사람이 5분 안에 있을 때만
const LIMIT = { all: [120, 60], arr: [20, 60] };                      // IP 마다 [요청 수, 초]: 화면 하나가 1분에 부르는 수의 몇 배 (설계 판단)
const RUN_BEFORE = 20, RUN_AFTER = 120;                               // 노선이 달리는 시간대 = 첫차 20분 전 ~ 막차 120분 뒤 (live.py 와 같음)
const GAP_MS = 150;                                                   // TAGO 초당 10건 한도 아래로 호출 사이를 띄운다

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    // 현장 입력(사용자 2026-12-08, 시안 docs/field-entry-sian.html): /api/field* 는 Cloudflare Access(소유자 메일만, 계정 설정)가 앞에서 막고,
    // 여기서 한 번 더 Access 서명(JWT)을 확인한다. /api/onsite 는 누구나 보는 반영 목록(입력한 사람 정보 없음).
    if (url.pathname === "/api/field" || url.pathname.startsWith("/api/field/")) return fieldGate(req, env, url);
    // 제보(사용자 2026-12-31 "지도 안 입력 창으로 받기"): 누구나 보낼 수 있으므로 같은 주소에서 온 작은 JSON 만 받고, 저장·횟수 제한은 Field 객체가 맡는다. 승인 전에는 공개되지 않는다
    if (url.pathname === "/api/report") {
      if (req.method !== "POST") return json({ error: "method" }, 405);
      if (req.headers.get("origin") !== url.origin || !(req.headers.get("content-type") || "").startsWith("application/json")) return json({ error: "origin" }, 403);
      const body = await readUpTo(req, 2048); if (body == null) return json({ error: "too large" }, 413);
      return env.FIELD.get(env.FIELD.idFromName("field")).fetch(new Request(url.toString(), { method: "POST", body, headers: { "content-type": "application/json", "x-ip": req.headers.get("cf-connecting-ip") || "" } }));
    }
    if (url.pathname === "/api/onsite") {
      if (req.method !== "GET") return json({ error: "method" }, 405);
      return env.FIELD.get(env.FIELD.idFromName("field")).fetch(new Request(url.toString(), { headers: { "x-ip": req.headers.get("cf-connecting-ip") || "" } }));
    }
    if (req.method !== "GET") return json({ error: "method" }, 405);
    if (url.pathname === "/api/board") return env.BOARD.get(env.BOARD.idFromName("board")).fetch(new Request(url.toString(), { headers: { "x-ip": req.headers.get("cf-connecting-ip") || "" } }));
    const id = env.LIVE.idFromName("live");
    return env.LIVE.get(id).fetch(new Request(url.toString(), { headers: { "x-ip": req.headers.get("cf-connecting-ip") || "" } }));
  },
  // 정기 실행(공개 사이트, wrangler.toml [triggers]): 게시판 객체의 1시간 알람이 혹시 멈춰 있으면 다시 건다. 아무도 화면을 안 열어도 소식이 쌓이게
  async scheduled(_ev, env) { await env.BOARD.get(env.BOARD.idFromName("board")).fetch("https://board/wake"); },
};

/** 본문을 limit 바이트까지만 읽는다. 넘으면 그 자리에서 그만두고 null (길이 머리글을 안 보내도 큰 본문을 다 받지 않게) */
async function readUpTo(req, limit) {
  const rd = req.body?.getReader(), parts = []; let n = 0;
  if (!rd) return "";
  for (;;) { const { done, value } = await rd.read(); if (done) break; if ((n += value.length) > limit) { rd.cancel().catch(() => {}); return null; } parts.push(value); }
  const all = new Uint8Array(n); let k = 0; for (const v of parts) { all.set(v, k); k += v.length; }
  return new TextDecoder().decode(all);
}
// ---- 현장 입력: Access 확인 ----
async function fieldGate(req, env, url) {
  if (!["GET", "POST"].includes(req.method)) return json({ error: "method" }, 405);
  if (req.method === "POST") {                                        // 다른 사이트가 로그인 쿠키를 빌려 쓰지 못하게: 같은 주소에서 온 JSON 만
    if (req.headers.get("origin") !== url.origin || !(req.headers.get("content-type") || "").startsWith("application/json")) return json({ error: "origin" }, 403);
    const len = +(req.headers.get("content-length") || 0);
    if (len > 4096) return json({ error: "too large" }, 413);
  }
  const user = await accessUser(req, env);
  if (!user) return json({ error: "login" }, 401);
  const body = req.method === "POST" ? (await req.text()).slice(0, 4096) : undefined;
  return env.FIELD.get(env.FIELD.idFromName("field")).fetch(new Request(url.toString(), { method: req.method, body, headers: { "content-type": "application/json", "x-user": user } }));
}

let JWKS = { at: 0, keys: [] };
const b64u = (x) => { x = x.replace(/-/g, "+").replace(/_/g, "/"); while (x.length % 4) x += "="; return Uint8Array.from(atob(x), (c) => c.charCodeAt(0)); };
/** Cloudflare Access 가 붙인 서명(Cf-Access-Jwt-Assertion)을 확인하고 메일을 돌려준다. 설정이 없거나 틀리면 null(닫힘).
 *  ACCESS_TEAM·ACCESS_AUD 는 wrangler.toml vars(비밀 아님). FIELD_DEV=1(.dev.vars, 로컬 시험만)이면 확인을 건너뛴다 */
async function accessUser(req, env) {
  if (env.FIELD_DEV === "1" && ["localhost", "127.0.0.1"].includes(new URL(req.url).hostname)) return "dev";   // 대시보드에 잘못 넣어도 공개 주소에서는 안 통하게
  const t = req.headers.get("cf-access-jwt-assertion") || "";
  const [h, p, sg] = t.split(".");
  if (!sg || !env.ACCESS_TEAM || !env.ACCESS_AUD) return null;
  try {
    const td = new TextDecoder(), head = JSON.parse(td.decode(b64u(h))), body = JSON.parse(td.decode(b64u(p))), now = Date.now() / 1000;
    const aud = Array.isArray(body.aud) ? body.aud : [body.aud];
    if (head.alg !== "RS256" || !aud.includes(env.ACCESS_AUD) || body.iss !== `https://${env.ACCESS_TEAM}` || !(body.exp > now) || (body.nbf && body.nbf > now + 60)) return null;
    if (Date.now() - JWKS.at > 3600e3 || (!JWKS.keys.some((k) => k.kid === head.kid) && Date.now() - JWKS.at > 60e3)) {   // 모르는 kid 로는 1분에 한 번만 다시 받는다(바깥 호출을 떠넘기지 못하게)
      const r = await fetch(`https://${env.ACCESS_TEAM}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(5000) });
      JWKS = { at: Date.now(), keys: (await r.json()).keys || [] };
    }
    const jwk = JWKS.keys.find((k) => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    return (await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64u(sg), new TextEncoder().encode(`${h}.${p}`))) ? body.email || "user" : null;
  } catch (e) { console.log("[field] jwt", e?.name); return null; }
}

function json(data, code = 200) {
  return new Response(JSON.stringify(data), { status: code, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
}

export class Live {
  constructor(state, env) {
    this.state = state; this.env = env;
    this.S = { env: null, envAt: 0, ev: null, evAt: 0, ch: null, baseAt: 0, pos: null, posAt: 0, posPart: {}, arr: new Map(), seen: 0, posSeen: 0, half: 0, calls: { day: "", n: {} }, hits: new Map() };
    // 서버(Durable Object)는 한동안 요청이 없으면 내려갔다 다시 켜져 메모리 값이 사라진다 → 마지막 값을 저장소에 두고 켜질 때 읽는다(배포 후 확인 2026-12-03)
    this.ready = state.blockConcurrencyWhile(async () => {
      const m = await state.storage.get(["calls", "env", "ev", "pos"]);
      if (m.get("calls")) this.S.calls = m.get("calls");
      if (m.get("env")) Object.assign(this.S, m.get("env"));
      if (m.get("ev")) Object.assign(this.S, m.get("ev"));
      if (m.get("pos")) Object.assign(this.S, m.get("pos"));
    });
  }

  // ---- 요청 ----
  async fetch(req) {
    await this.ready;
    const url = new URL(req.url), ip = req.headers.get("x-ip"), now = Date.now(), S = this.S;
    const route = url.pathname;
    if (!this.allow(ip, "all", now) || (route === "/api/bus/arrival" && !this.allow(ip, "arr", now))) return json({ error: "too many requests" }, 429);
    S.seen = now;
    await this.wake();
    try {
      if (route === "/api/env") {
        if (!S.env) await this.tickEnv(now);
        return S.env ? json(S.env) : json({ error: "no data" }, 503);
      }
      if (route === "/api/live") {
        if (!S.ev) await this.tickEv(now);
        return S.ev ? json({ ...S.ev, age_s: Math.floor((now - S.evAt) / 1000) }) : json({ error: "no data" }, 503);
      }
      if (route === "/api/bus/pos") {
        S.posSeen = now;
        if (!S.pos) await this.tickPos(now, true);
        return S.pos ? json({ ...S.pos, age_s: Math.floor((now - S.posAt) / 1000) }) : json({ error: "no data" }, 503);
      }
      if (route === "/api/bus/arrival") return json(...(await this.arrival(url.searchParams.get("node") || "", now)));
    } catch (e) {
      console.log("[api]", route, e?.name || "Error");
      return json({ error: "no data" }, 503);
    }
    return json({ error: "not found" }, 404);
  }

  allow(ip, kind, now) {                                              // 고정 창 세기: IP·종류별 [창 시작, 수]
    const [n, sec] = LIMIT[kind], k = kind + ip, h = this.S.hits.get(k);
    if (!h || now - h[0] > sec * 1000) { this.S.hits.set(k, [now, 1]); if (this.S.hits.size > 20000) this.S.hits.clear(); return true; }
    return ++h[1] <= n;
  }

  async wake() {                                                      // 1분마다 깨우는 알람이 없으면 건다
    if ((await this.state.storage.getAlarm()) == null) await this.state.storage.setAlarm(Date.now() + 60e3);
  }

  // ---- 1분마다: 볼 사람이 있을 때만 주기가 된 자료를 받는다 ----
  async alarm() {
    await this.ready;
    const now = Date.now(), S = this.S;
    if (now - S.seen > WATCH_S * 1000) return;                         // 아무도 안 보면 알람을 다시 걸지 않는다(다음 요청이 깨운다)
    const jobs = [];
    if (now - S.envAt >= ENV_S * 1000) jobs.push(this.tickEnv(now));
    if (now - S.evAt >= EV_S * 1000) jobs.push(this.tickEv(now));
    if (now - S.posSeen <= POS_WATCH_S * 1000) jobs.push(this.tickPos(now, false));
    await Promise.allSettled(jobs);
    await this.state.storage.put("calls", S.calls);
    await this.state.storage.setAlarm(Date.now() + 60e3);
  }

  // ---- 외부 호출: 종류별 하루 상한, 키를 붙여 받는다 ----
  save(k, v) { this.state.storage.put(k, v).catch(() => {}); }
  async call(kind, base, params, tago = false) {
    const C = this.S.calls, day = ymd(kstNow());
    if (C.day !== day) { C.day = day; C.n = {}; }
    if ((C.n[kind] || 0) >= CAP[kind]) throw Object.assign(new Error("cap"), { name: "DailyCap" });
    C.n[kind] = (C.n[kind] || 0) + 1;
    const k = this.env.DATA_GO_KR_KEY || "", key = k.includes("%") ? decodeURIComponent(k) : k;   // 포털이 주는 인코딩된 키(%2B 등)도 받는다(common.data_go_key 와 같음)
    const q = new URLSearchParams({ ...params, serviceKey: key, ...(tago ? { _type: "json" } : {}) });
    const ms = kind === "ev" ? 55000 : 20000;                         // 충전기는 충북 전체를 한 번에 받아 느리다(배포 후 20초 넘어 끊긴 것 확인)
    let r = await fetch(`${base}?${q}`, { signal: AbortSignal.timeout(ms) });
    if (r.status === 429) { await sleep(1100); r = await fetch(`${base}?${q}`, { signal: AbortSignal.timeout(ms) }); }
    if (!r.ok) throw Object.assign(new Error(String(r.status)), { name: "HTTP" + r.status });
    return r.json();
  }
  static items(j, tago) {
    const b = tago || j?.response ? j?.response?.body : j;
    let it = b?.items; it = it && typeof it === "object" && !Array.isArray(it) ? it.item : it;
    return Array.isArray(it) ? it : it ? [it] : [];
  }

  // ---- 날씨·대기 ----
  async tickEnv(now) {
    const S = this.S, old = S.env || {}, out = {}; let ok = false;
    const t = new Date(now + KST_MS - (new Date(now + KST_MS).getUTCMinutes() >= 40 ? 0 : 3600e3));   // 정시 관측은 약 40분 뒤에 올라온다
    try {
      const j = await this.call("env", KMA, { pageNo: 1, numOfRows: 20, dataType: "JSON", base_date: ymd(t), base_time: pad(t.getUTCHours()) + "00", nx: 70, ny: 113 });
      const v = Object.fromEntries(Live.items(j).map((i) => [i.category, i.obsrValue]));
      out.weather = { temp: num(v.T1H), humidity: num(v.REH), wind: num(v.WSD), rain_mm: num(v.RN1), precip: PTY[v.PTY] || "없음",
        observed: `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())} ${pad(t.getUTCHours())}:00`, source: "기상청 초단기실황" };
      ok = true;
    } catch (e) { console.log("[env] weather", e.name); if (old.weather) out.weather = { ...old.weather, stale: true }; }
    if (out.weather) try {                                            // 하늘상태: 매시 30분 발표가 약 45분 뒤에 올라온다. 가장 가까운 예보 시각 값을 쓴다
      const f = new Date(now + KST_MS - (new Date(now + KST_MS).getUTCMinutes() >= 45 ? 0 : 3600e3));
      const j = await this.call("sky", KMA_F, { pageNo: 1, numOfRows: 60, dataType: "JSON", base_date: ymd(f), base_time: pad(f.getUTCHours()) + "30", nx: 70, ny: 113 });
      const s = Live.items(j).filter((i) => i.category === "SKY").sort((a, b) => `${a.fcstDate}${a.fcstTime}`.localeCompare(`${b.fcstDate}${b.fcstTime}`))[0];
      out.weather.sky = SKY[s?.fcstValue] || null;
    } catch (e) { console.log("[env] sky", e.name); out.weather.sky = old.weather?.sky || null; }
    try {
      const j = await this.call("env", AIR, { returnType: "json", numOfRows: 100, pageNo: 1, sidoName: "충북", ver: "1.0" });
      const i = Live.items(j).find((x) => x.stationName === "덕산읍");
      if (!i) throw Object.assign(new Error(), { name: "NoStation" });
      out.air = { pm25: num(i.pm25Value), pm10: num(i.pm10Value), grade: GRADE[i.khaiGrade] || null, pm25_grade: GRADE[i.pm25Grade] || null, observed: i.dataTime, station: "덕산읍 측정소", source: "에어코리아" };
      ok = true;
    } catch (e) { console.log("[env] air", e.name); if (old.air) out.air = { ...old.air, stale: true }; }
    S.envAt = now;                                                    // 실패해도 시각을 갱신해 다음 주기까지 쉰다(실패가 계속돼도 호출이 몰리지 않게)
    if (out.weather || out.air) S.env = { ...out, fetched: stamp(now) };
    this.save("env", { env: S.env, envAt: S.envAt });
    return ok;
  }

  // ---- 충전기 ----
  async tickEv(now) {
    const S = this.S, track = META.ev;                                // { "statId|chgerId": 1 }
    try {
      if (!S.ch || now - S.baseAt > REBASE_S * 1000) {
        const got = {};
        for (const zs of ["43750", "43770"]) {
          for (let no = 1; ; no++) {
            const it = Live.items(await this.call("ev", EV_INFO, { pageNo: no, numOfRows: 1000, zcode: "43", zscode: zs, dataType: "JSON" }));
            for (const c of it) if (track[`${c.statId}|${c.chgerId}`]) got[`${c.statId}|${c.chgerId}`] = { s: c.stat, n: c.nowTsdt || null };
            if (it.length < 1000) break;
          }
        }
        S.ch = got; S.baseAt = now;
      } else {
        for (const c of Live.items(await this.call("ev", EV_STAT, { pageNo: 1, numOfRows: 9999, zcode: "43", period: 5, dataType: "JSON" })))
          if (track[`${c.statId}|${c.chgerId}`]) S.ch[`${c.statId}|${c.chgerId}`] = { s: c.stat, n: c.nowTsdt || null };
      }
      const st = {};
      for (const [k, v] of Object.entries(S.ch)) {
        const [sid, cid] = k.split("|"), s = EVCODE[v.s] || "unk";
        const e = (st[sid] ||= { chargers: [], free: 0, use: 0, off: 0, unk: 0 });
        e.chargers.push({ id: cid, s, since: s === "use" ? v.n : null }); e[s]++;
      }
      for (const e of Object.values(st)) { e.total = e.chargers.length; e.chargers.sort((a, b) => (a.id < b.id ? -1 : 1)); }
      S.ev = { ev: st, age_s: 0, stale: false, fetched: stamp(now) }; S.evAt = now;
      this.save("ev", { ev: S.ev, evAt: S.evAt, ch: S.ch, baseAt: S.baseAt });
    } catch (e) {
      console.log("[ev]", e.name); S.evAt = now - (EV_S - 30) * 1000;   // 30초 뒤 다시
      if (S.ev) S.ev = { ...S.ev, stale: true };
    }
  }

  // ---- 버스 위치: 혁신도시를 지나는 노선 중 지금 달리는 시간대인 것. 한 번에 다 부르면 한 번 실행의 외부 호출 수 한도를 넘을 수 있어 둘로 나눠 1분마다 절반씩 ----
  async tickPos(now, first) {
    const S = this.S, k = kstNow(), m = k.getUTCHours() * 60 + k.getUTCMinutes();
    const run = META.routes.filter((r) => r.f == null || (m >= Math.min(r.f, r.l) - RUN_BEFORE && m <= Math.max(r.f, r.l) + RUN_AFTER));
    const part = first ? run.filter((_, i) => i % 2 === 0) : run.filter((_, i) => i % 2 === S.half);
    S.half = first ? 1 : 1 - S.half;                                  // 처음엔 짝수 번째를 받았으니 다음 1분 뒤엔 홀수 번째
    for (const r of part) {
      if (S.posPart[r.id] && now - S.posPart[r.id].at < (POS_S - 30) * 1000) continue;
      try {
        const it = Live.items(await this.call("pos", TAGO + "BusLcInfoInqireService/getRouteAcctoBusLcList", { cityCode: r.cc, routeId: r.id, numOfRows: 50, pageNo: 1 }, true), true);
        S.posPart[r.id] = { at: now, b: it.map((b) => ({ rid: r.id, no: b.routenm, lat: b.gpslati, lng: b.gpslong, near: b.nodenm, node: b.nodeid, veh: b.vehicleno })) };
      } catch (e) { console.log("[pos]", e.name); if (e.name === "DailyCap") break; }
      await sleep(GAP_MS);
    }
    const live = run.filter((r) => S.posPart[r.id] && now - S.posPart[r.id].at < POS_S * 2 * 1000);
    S.pos = { buses: live.flatMap((r) => S.posPart[r.id].b), routes: live.length, stale: false }; S.posAt = now;
    this.save("pos", { pos: S.pos, posAt: S.posAt, posPart: S.posPart });
  }

  // ---- 버스 도착: 혁신도시 정류소만, 30초 보관 ----
  async arrival(node, now) {
    const s = META.stops[node];
    if (!s) return [{ error: "unknown stop" }, 404];
    const hit = this.S.arr.get(node);
    if (hit && now - hit.at < ARR_S * 1000) return [{ ...hit.d, age_s: Math.floor((now - hit.at) / 1000) }, 200];
    try {
      const it = Live.items(await this.call("arr", TAGO + "ArvlInfoInqireService/getSttnAcctoArvlPrearngeInfoList", { cityCode: s, nodeId: node, numOfRows: 30, pageNo: 1 }, true), true);
      const d = { node, items: it.map((i) => ({ rid: i.routeid, no: i.routeno, sec: i.arrtime, cnt: i.arrprevstationcnt, tp: i.vehicletp })).sort((a, b) => (a.sec ?? 1e9) - (b.sec ?? 1e9)), stale: false };
      this.S.arr.set(node, { at: now, d });
      return [{ ...d, age_s: 0 }, 200];
    } catch (e) {
      console.log("[arr]", e.name);
      return hit ? [{ ...hit.d, stale: true, age_s: Math.floor((now - hit.at) / 1000) }, 200] : [{ error: "no data" }, 503];
    }
  }
}

// ---- 현장 입력 기록(Durable Object 하나). 기록: 업장(건물 주소·원래 상호·업종) 또는 새 업장(상호·업종·건물 주소 또는 지도 좌표)의 영업 상태·층·호·확인일.
// 입력한 사람·위치 기록·전화는 두지 않는다. 같은 업장은 마지막 입력만 남긴다. 값은 형식 검사 후에만 저장(아래 clean).
const ST = ["open", "paused", "closed", "renamed"];
const GROUPS = ["음식", "카페", "의료", "교육", "생활", "운동", "쇼핑", "부동산·금융", "기타"];
const MAX_RECS = 20000;                                              // 같은 업장 이력도 쌓이므로 넉넉히(기록마다 키라 값 크기 한도와 무관)
const txt = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, n) : "");
export function cleanRec(q) {
  if (!q || typeof q !== "object") return null;
  const r = { st: q.st };
  if (!ST.includes(r.st)) return null;
  if (q.f != null) { if (!Number.isInteger(q.f) || q.f < -9 || q.f > 60 || q.f === 0) return null; r.f = q.f; }
  if (q.ho != null && q.ho !== "") { if (typeof q.ho !== "string" || !/^[0-9A-Za-z가-힣-]{1,8}$/.test(q.ho)) return null; r.ho = q.ho; }
  r.a = txt(q.a, 120);                                                // 건물 주소(없으면 좌표)
  if (q.n != null) { r.n = txt(q.n, 80); r.c = txt(q.c, 80); if (!r.n) return null; }   // 원래 상호·업종(지도에 있던 업장을 고칠 때)
  if (q.nn != null) { r.nn = txt(q.nn, 40); if (!r.nn) return null; }                   // 새 상호(새 업장·이름 바뀜)
  if (q.g != null) { if (!GROUPS.includes(q.g)) return null; r.g = q.g; }
  if (q.ak != null) { if (typeof q.ak !== "string" || !/^add:[0-9a-f-]{36}$/.test(q.ak)) return null; r.ak = q.ak; }   // 현장에서 더한 업장을 고칠 때 그 업장 번호
  if (q.bid != null) { if (typeof q.bid !== "string" || !/^[0-9A-Za-z_-]{1,40}$/.test(q.bid)) return null; r.bid = q.bid; }   // 새 업장을 더한 건물 번호: 같은 주소에 건물이 여럿일 때 그 건물에만
  if (!r.n && !r.nn) return null;                                     // 고칠 업장도, 새 상호도 없으면 거절
  if (r.st === "renamed" && !r.nn) return null;
  if (!r.a) {
    if (!Number.isFinite(q.x) || !Number.isFinite(q.z) || Math.abs(q.x) > 6000 || Math.abs(q.z) > 6000) return null;
    r.x = Math.round(q.x * 10) / 10; r.z = Math.round(q.z * 10) / 10;
  }
  return r;
}

// ---- 이용자 제보. 보낸 사람은 묻지도 적지도 않는다(IP 는 횟수를 세는 동안 메모리에만). 형식 검사 후에만 저장하고, 승인·버리기·90일이 지나면 지운다.
const REPORT_KINDS = { closed: "closed", floor: "open", renamed: "renamed", add: "open", etc: null };   // 제보 종류 → 승인하면 만드는 기록의 영업 상태(etc 는 기록을 만들지 않음)
const REP = { ip: [5, 600], ipDay: 10, day: 200, max: 500, keepMs: 90 * 86400e3 };   // IP 마다 10분에 5건·하루 10건, 모두 합쳐 하루 200건, 쌓아 두는 것 500건(근거 없음, 설계 판단)
/** 횟수를 세는 열쇠: IPv6 는 한 사람이 주소를 얼마든지 바꿀 수 있어 앞 네 마디(/64)로 묶는다 */
export function ipKey(ip) {
  if (!ip.includes(":")) return ip;
  const [h, t = ""] = ip.split("::"), a = h ? h.split(":") : [], b = t ? t.split(":") : [];
  return [...a, ...(ip.includes("::") ? Array(Math.max(0, 8 - a.length - b.length)).fill("0") : []), ...b].slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":");
}
/** 제보 하나를 승인했을 때 만들 기록. 업장마다 마지막 기록만 지도에 쓰이므로, 그 업장의 지금 기록(pub: toPublic 결과) 위에 제보한 칸만 바꾼다 —
 *  안 그러면 층 제보가 앞서 확인한 이름·호·폐업을 지운다(보안 검토 2026-12-31). 이미 폐업으로 적은 업장이면 null */
export function applyReport({ kind, rec }, pub) {
  if (kind === "add") return { ...rec, fr: 1 };
  const now = pub.find((x) => x.a === rec.a && x.n === rec.n && (x.c || "") === (rec.c || "")) || pub.find((x) => !x.n && x.a === rec.a && x.nn === rec.n);
  if (now?.st === "closed") return null;
  const r = { a: rec.a, st: now?.st || "open" }, added = now && !now.n;       // added: 현장에서 더한 업장 → 그 업장 번호(ak)로 이어 적는다
  if (added) r.ak = now.k; else { r.n = rec.n; r.c = rec.c; }
  for (const k of ["nn", "f", "ho", "g", "bid", "fr"]) if (now?.[k] != null) r[k] = now[k];
  if (now && (now.f != null || now.ho)) { r.fd = now.fd || now.d; r.fb = now.fb ?? now.by; }   // 층을 확인한 날과 사람은 그대로
  if (kind === "closed") r.st = "closed";
  if (kind === "renamed") { r.nn = rec.nn; if (!added) r.st = "renamed"; }
  if (kind === "floor") { if (rec.ho) r.ho = rec.ho; else if (rec.f !== r.f) delete r.ho; r.f = rec.f; r.fr = 1; delete r.fd; delete r.fb; }
  return r;
}
/** 바깥에서 온 제보를 정해진 칸만 남긴다. 기록으로 바꿀 수 있는 값은 현장 입력과 같은 검사(cleanRec)를 거친다. 틀리면 null */
export function cleanReport(q) {
  if (!q || typeof q !== "object" || !Object.hasOwn(REPORT_KINDS, q.kind)) return null;
  const m = txt(q.m, 200), k = q.kind;
  if ((k === "add") === (q.n != null) && k !== "etc") return null;       // 빠진 가게는 원래 상호가 없고, 나머지는 있어야 한다
  if ((k === "etc" && !m) || (k === "floor" && q.f == null) || ((k === "add" || k === "renamed") && !txt(q.nn, 40))) return null;
  const r = cleanRec({ st: REPORT_KINDS[k] || "open", a: q.a, bid: q.bid, n: q.n ?? undefined, c: q.c, nn: k === "add" || k === "renamed" ? q.nn : k === "etc" && q.n == null ? "-" : undefined,
    f: k === "floor" || k === "add" ? q.f : undefined, ho: k === "floor" || k === "add" ? q.ho : undefined, g: k === "add" ? q.g : undefined });
  if (!r || !r.a || !r.bid) return null;
  if (k === "etc") delete r.nn;
  return { kind: k, rec: r, ...(m ? { m } : {}) };
}

export class Field {
  constructor(state) { this.rip = new Map(); this.state = state; this.hits = new Map(); this.pub = null; }
  // 기록마다 키 하나(rec:<id>) — 한 값에 다 담으면 값 크기 한도(약 2MB)에 먼저 걸린다(보안 검토 2026-12-08). 같은 업장 기록도 지우지 않고 쌓아 이력으로 보인다
  async recs() { return [...(await this.state.storage.list({ prefix: "rec:" })).values()]; }
  /** 쌓인 제보. 90일이 지난 것은 볼 때 지운다 */
  async reports(now) {
    const all = [...(await this.state.storage.list({ prefix: "rep:" })).values()], old = all.filter((x) => now - x.at > REP.keepMs);
    for (const x of old) await this.state.storage.delete("rep:" + x.id);
    return all.filter((x) => !old.includes(x));
  }
  /** 로그인한 메일 → 관리자 번호(1, 2, …). 메일은 이 저장소 안에만 두고 기록·공개 목록에는 번호만 쓴다 */
  async adminNo(email) {
    const k = "admin:" + String(email).toLowerCase(), got = await this.state.storage.get(k);
    if (got) return got;
    const n = ((await this.state.storage.get("adminN")) || 0) + 1;
    await this.state.storage.put({ [k]: n, adminN: n });
    return n;
  }
  async fetch(req) {
    const url = new URL(req.url), route = url.pathname;
    if (route === "/api/onsite") {
      const ip = req.headers.get("x-ip") || "", now = Date.now(), h = this.hits.get(ip);
      let over = false;
      if (!h || now - h[0] > 60e3) { this.hits.set(ip, [now, 1]); if (this.hits.size > 20000) this.hits.clear(); } else over = ++h[1] > 120;   // 통신사 공용 IP 뒤 여러 사람을 생각해 넉넉히
      if (over && !this.pub) return json({ error: "too many requests" }, 429);
      if (!this.pub) {                                                // 공개 목록: 건물에 붙은 것만, 내부 번호·좌표·입력 순서 없이(주소·상호 순)
        this.pub = toPublic(await this.recs()).filter((r) => r.a).map(({ id, at, x, z, k, ak, ...r }) => r)
          .sort((p, q) => (p.a + "|" + (p.n || p.nn)).localeCompare(q.a + "|" + (q.n || q.nn)));
      }
      const r = json({ items: this.pub }); r.headers.set("cache-control", "public, max-age=30"); return r;
    }
    if (route === "/api/report") {
      const now = Date.now(), ip = ipKey(req.headers.get("x-ip") || ""), day = stamp(now).slice(0, 10);
      let h = this.rip.get(ip);                                          // [창 시작, 창 안의 수, 날짜, 그날의 수]
      if (!h) { if (this.rip.size >= 5000) this.rip.delete(this.rip.keys().next().value); this.rip.set(ip, (h = [now, 0, day, 0])); }
      if (now - h[0] >= REP.ip[1] * 1000) { h[0] = now; h[1] = 0; }
      if (h[2] !== day) { h[2] = day; h[3] = 0; }
      if (++h[1] > REP.ip[0] || ++h[3] > REP.ipDay) return json({ error: "too many requests" }, 429);
      const c = (await this.state.storage.get("repDay")) || {}, n = c.day === day ? c.n : 0;
      if (n >= REP.day) return json({ error: "too many requests" }, 429);   // 쌓인 제보를 읽기 전에 먼저 막는다
      let q; try { q = JSON.parse(await req.text()); } catch { return json({ error: "bad json" }, 400); }
      const p = cleanReport(q);
      if (!p) return json({ error: "bad report" }, 400);
      const list = await this.reports(now), same = JSON.stringify([p.kind, p.rec, p.m]);
      if (list.some((x) => JSON.stringify([x.kind, x.rec, x.m]) === same)) return json({ ok: true });   // 같은 제보가 이미 쌓여 있으면 하나로
      if (list.length >= REP.max) return json({ error: "too many requests" }, 429);
      const id = crypto.randomUUID();
      await this.state.storage.put({ ["rep:" + id]: { ...p, id, at: now, d: day }, repDay: { day, n: n + 1 } });
      return json({ ok: true });
    }
    if (route === "/api/field/reports" && req.method === "GET") return json({ items: (await this.reports(Date.now())).sort((p, q) => q.at - p.at) });
    if (route === "/api/field/report" && req.method === "POST") {        // 승인(ok)하면 제보를 현장 기록으로 옮기고, 아니면 버린다. 어느 쪽이든 제보 원문은 지운다
      let q; try { q = JSON.parse(await req.text()); } catch { return json({ error: "bad json" }, 400); }
      if (q?.all === true && q.ok === false) {                            // 모두 버리기: 장난 제보가 몰렸을 때 자리를 비운다
        for (const x of await this.reports(Date.now())) await this.state.storage.delete("rep:" + x.id);
        return json({ ok: true });
      }
      if (typeof q?.id !== "string" || !/^[0-9a-f-]{36}$/.test(q.id) || typeof q.ok !== "boolean") return json({ error: "bad id" }, 400);
      const p = await this.state.storage.get("rep:" + q.id);
      if (!p) return json({ error: "no such report" }, 404);
      if (q.ok && p.kind !== "etc") {
        const list = await this.recs(), now = Date.now();
        if (list.length >= MAX_RECS) return json({ error: "full" }, 507);
        const r = applyReport(p, toPublic(list));
        if (!r) return json({ error: "closed shop" }, 409);
        Object.assign(r, { id: crypto.randomUUID(), at: now, d: stamp(now).slice(0, 10), by: await this.adminNo(req.headers.get("x-user")), rp: 1 });
        await this.state.storage.put("rec:" + r.id, r); this.pub = null;
      }
      await this.state.storage.delete("rep:" + q.id);
      return json({ ok: true });
    }
    if (route === "/api/field/me") return json({ ok: true, by: await this.adminNo(req.headers.get("x-user")) });
    if (route === "/api/field/records" && req.method === "GET") return json({ items: (await this.recs()).sort((p, q) => p.at - q.at) });
    if (route === "/api/field/records" && req.method === "POST") {
      let q; try { q = JSON.parse(await req.text()); } catch { return json({ error: "bad json" }, 400); }
      const r = cleanRec(q);
      if (!r) return json({ error: "bad record" }, 400);
      const list = await this.recs();
      if (list.length >= MAX_RECS) return json({ error: "full" }, 507);
      if (r.ak && !list.some((x) => recKey(x) === r.ak)) return json({ error: "no such shop" }, 404);
      const now = Date.now();
      Object.assign(r, { id: crypto.randomUUID(), at: now, d: stamp(now).slice(0, 10), by: await this.adminNo(req.headers.get("x-user")) });
      await this.state.storage.put("rec:" + r.id, r); this.pub = null;
      return json({ ok: true, rec: r });
    }
    if (route === "/api/field/undo" && req.method === "POST") {
      let q; try { q = JSON.parse(await req.text()); } catch { return json({ error: "bad json" }, 400); }
      if (typeof q?.id !== "string" || !/^[0-9a-f-]{36}$/.test(q.id)) return json({ error: "bad id" }, 400);
      if (!(await this.state.storage.delete("rec:" + q.id))) return json({ error: "no such record" }, 404);
      this.pub = null;
      return json({ ok: true });
    }
    return json({ error: "not found" }, 404);
  }
}
