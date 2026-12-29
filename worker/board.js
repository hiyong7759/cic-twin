// 동네 소식 게시판 수집·저장. 왜: 충북혁신도시에서 새로 생긴 일(업장 개업·폐업, 지역 기사)을 정해진 시간마다 자동으로 모아
// 지도 화면 검색 아래에 날짜순으로 보여 주려는 것(사용자 2026-12-10 "좋아 구현하자", 시안 docs/board-sian.html).
// 바뀌는 정보: ① 지역 언론사 RSS(제목·날짜·링크만 — 각 RSS 에 "All rights reserved", 본문·요약은 저장하지 않음)
//             ③ 행정안전부 업종별 인허가(공공데이터포털, 지금 워커가 쓰는 DATA_GO_KR_KEY) — 최근 인허가일 = 개업, 최근 폐업일 = 폐업.
//             ② 기관 공지·③ 건축·실거래·축제는 다음 단계(시안 순서).
// 포털 화면은 긁지 않는다(약관·robots 금지). 이 객체(Durable Object) 하나가 알람으로 1시간마다 스스로 깨어 모은다 — 정기 실행이 없는 PR 미리 보기에서도 돈다.
const KST_MS = 9 * 3600e3;
const pad = (n) => String(n).padStart(2, "0");
const kstDay = (ms) => { const d = new Date(ms + KST_MS); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const kstStamp = (ms) => { const d = new Date(ms + KST_MS); return `${kstDay(ms)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };

const EVERY_MS = 3600e3;                     // 1시간마다. 언론사 RSS 가 최근 50건(약 하루치)만 담아(2026-12-10 확인) 자주 봐야 놓치지 않는다
const KEEP_DAYS = 90, MAX_POSTS = 2000;      // 보관: 근거 없음, 시작값(시안에 적음)
const NEW_DAYS = 45;                         // 인허가일·폐업일이 이 안이면 '새 소식'으로 본다. 근거 없음 — 처음 켤 때 너무 옛것까지 올라오지 않게
const LIC_PER_RUN = 4;                       // 한 번 깰 때 인허가 업종 4개만(외부 호출 수를 한 번에 약 20건 아래로 — 무료 요금제 한 번 실행 50건 한도 안)

// ① 언론사 RSS. 확인일 2026-12-10(각 전체기사 50건 응답). 링크는 이 도메인일 때만 싣는다
export const FEEDS = [
  { s: "중부매일", u: "https://www.jbnews.com/rss/allArticle.xml", host: "jbnews.com" },
  { s: "충청투데이", u: "https://www.cctoday.co.kr/rss/allArticle.xml", host: "cctoday.co.kr" },
  { s: "충청일보", u: "https://www.ccdn.co.kr/rss/allArticle.xml", host: "ccdn.co.kr" },
];
// 충북혁신도시(음성 맹동·진천 덕산)에 관한 글만. "충남혁신도시" 같은 다른 혁신도시는 앞 낱말이 달라 걸리지 않는다
const NEWS_RE = /충북\s?혁신도시|맹동면|덕산읍|(?:음성|진천)[^.。]{0,15}혁신도시|혁신도시[^.。]{0,15}(?:음성|진천)/;

// ③ 인허가: scripts/fetch_license.py 와 같은 서비스·지역(덕산읍·맹동면)
const LIC_BASE = "https://apis.data.go.kr/1741000/";
const REGIONS = ["충청북도 진천군 덕산읍", "충청북도 음성군 맹동면"];
export const LIC = {
  general_restaurants: "일반음식점", rest_cafes: "휴게음식점", bakeries: "제과점", entertainment_bars: "유흥주점",
  clinics: "의원", hospitals: "병원", pharmacies: "약국", optical_shops: "안경업",
  beauty_salons: "미용업", barber_shops: "이용업", laundries: "세탁업", public_baths: "목욕장업",
  fitness_centers: "체력단련장", golf_practice_ranges: "골프연습장", swimming_pools: "수영장", billiard_halls: "당구장", karaoke_rooms: "노래연습장", movie_theaters: "영화상영관",
  lodgings: "숙박업", animal_hospitals: "동물병원", animal_sales: "동물판매", tobacco_retailers: "담배소매업",
  singing_bars: "단란주점", pc_bangs: "PC방", martial_arts_dojo: "체육도장", instant_food_processors: "즉석판매제조가공", other_food_retailers: "식품판매(기타)",
};

const txt = (v, n) => String(v ?? "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const tag = (s, t) => (s.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1] || "";
async function hash(s) { const b = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s)); return [...new Uint8Array(b)].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join(""); }
/** RSS 날짜("2026-12-10 08:52:41" 는 한국 시각, 그 밖은 표준 형식) → 한국 시각 "YYYY-MM-DD HH:MM" */
export function rssDate(v) {
  v = txt(v, 40);
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`;
  const t = Date.parse(v);
  return Number.isFinite(t) ? kstStamp(t) : "";
}
/** RSS 본문 → 혁신도시 글만 [{k,t,s,d,u}] (본문·요약은 거르는 데만 쓰고 버린다) */
export function parseFeed(xml, f) {
  const out = [];
  for (const it of xml.match(/<item[\s>][\s\S]*?<\/item>/g) || []) {
    const t = txt(tag(it, "title"), 140), body = txt(tag(it, "description"), 2000), u = txt(tag(it, "link"), 400);
    if (!t || !NEWS_RE.test(t + " " + body)) continue;
    let host = "";
    try { const x = new URL(u); if (/^https?:$/.test(x.protocol)) host = x.hostname; } catch {}
    if (!host || !(host === f.host || host.endsWith("." + f.host))) continue;
    out.push({ k: "news", t, s: f.s, d: rssDate(tag(it, "pubDate")), u });
  }
  return out;
}
const day8 = (v) => { const m = String(v || "").replace(/\D/g, "").match(/^(\d{4})(\d{2})(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ""; };
/** 지도 건물 찾기용 도로명 주소: "충청북도 음성군 맹동면 원중로1573번길 4, 202호 (…)" → "음성군 맹동면 원중로1573번길 4" (검색 목록 건물 key 와 같은 꼴) */
export const roadAddr = (v) => txt(v, 200).replace(/^충청북도\s*/, "").split(/[,(]/)[0].trim();
/** 인허가 행 → 개업·폐업 글. 개인 전화(TELNO) 등은 버린다 */
export function licPosts(rows, label, now) {
  const from = kstDay(now - NEW_DAYS * 864e5), out = [];
  for (const r of rows) {
    const n = txt(r.BPLC_NM, 60), a = roadAddr(r.ROAD_NM_ADDR) || roadAddr(r.LOTNO_ADDR), id = txt(r.MNG_NO, 60);
    if (!n || !id) continue;
    const open = day8(r.LCPMT_YMD), close = day8(r.CLSBIZ_YMD);
    if (open && open >= from) out.push({ id: `lic:${id}:o`, k: "open", t: n, s: `인허가 · ${label}`, d: open, a });
    if (close && close >= from) out.push({ id: `lic:${id}:c`, k: "close", t: n, s: `인허가 · ${label}`, d: close, a });
  }
  return out;
}

export class Board {
  constructor(state, env) { this.state = state; this.env = env; this.pub = null; this.hits = new Map(); }
  async posts() { return [...(await this.state.storage.list({ prefix: "p:" })).values()]; }
  async wake() { if (!(await this.state.storage.getAlarm())) await this.state.storage.setAlarm(Date.now() + 5000); }

  async fetch(req) {
    const url = new URL(req.url);
    await this.wake();
    if (url.pathname === "/wake") return new Response("ok");
    const ip = req.headers.get("x-ip") || "-", now = Date.now(), h = this.hits.get(ip);   // IP 마다 1분 120회(현장 입력 공개 목록과 같은 값)
    if (h && now - h.t < 60e3) { if (++h.n > 120) return new Response("too many", { status: 429 }); } else this.hits.set(ip, { t: now, n: 1 });
    if (this.hits.size > 5000) this.hits.clear();
    if (!this.pub) {
      const ps = (await this.posts()).sort((a, b) => (b.d || "").localeCompare(a.d || "") || b.seen - a.seen).slice(0, 300);
      this.pub = JSON.stringify({ at: (await this.state.storage.get("at")) || null, items: ps.map(({ id, k, t, s, d, u, a, seen }) => ({ id, k, t, s, d, u, a, seen })) });
    }
    return new Response(this.pub, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60" } });
  }

  async alarm() {
    const now = Date.now();
    await this.state.storage.setAlarm(now + EVERY_MS);
    const found = [];
    for (const f of FEEDS) {
      try {
        const r = await fetch(f.u, { headers: { "user-agent": "cic-twin-board/1.0 (+https://cic-twin.hiyong7759.workers.dev)" }, cf: { cacheTtl: 300 } });
        if (r.ok) found.push(...parseFeed(await r.text(), f));
        else console.log("[board] rss", f.s, r.status);
      } catch (e) { console.log("[board] rss", f.s, e.name); }
    }
    const k = this.env.DATA_GO_KR_KEY || "", key = k.includes("%") ? decodeURIComponent(k) : k;
    if (key) {
      const svcs = Object.keys(LIC), cur = (await this.state.storage.get("licCur")) || 0;
      for (let j = 0; j < LIC_PER_RUN; j++) {
        const svc = svcs[(cur + j) % svcs.length];
        for (const region of REGIONS) {
          try { found.push(...licPosts(await this.licRows(svc, region, key), LIC[svc], now)); }
          catch (e) { console.log("[board] lic", svc, e.message); }
        }
      }
      await this.state.storage.put("licCur", (cur + LIC_PER_RUN) % svcs.length);
    }
    const old = new Map((await this.posts()).map((p) => [p.id, p])), put = {};
    for (const p of found) {
      p.id ||= `${p.k}:${await hash(p.u || p.t)}`;
      if (!old.has(p.id)) put["p:" + p.id] = { ...p, seen: now };
    }
    const keys = Object.keys(put);
    for (let i = 0; i < keys.length; i += 100) await this.state.storage.put(Object.fromEntries(keys.slice(i, i + 100).map((x) => [x, put[x]])));
    // 오래된 것 정리: 90일 지난 것, 2,000건 넘는 것(오래된 순)
    const all = [...old.values(), ...Object.values(put)].sort((a, b) => (b.d || "").localeCompare(a.d || "")), lim = kstDay(now - KEEP_DAYS * 864e5);
    const drop = all.filter((p, i) => i >= MAX_POSTS || (p.d && p.d.slice(0, 10) < lim)).map((p) => "p:" + p.id);
    for (let i = 0; i < drop.length; i += 100) await this.state.storage.delete(drop.slice(i, i + 100));
    await this.state.storage.put("at", kstStamp(now));
    this.pub = null;
    console.log("[board] new", keys.length, "drop", drop.length);
  }

  /** 인허가 한 업종·한 읍면 전부(한 쪽 최대 200건이라 받은 수로 쪽을 넘김, fetch_license.py 와 같음). 쪽은 최대 5개(=1,000행)까지 */
  async licRows(svc, region, key) {
    const rows = [];
    for (let no = 1; no <= 5; no++) {
      const q = new URLSearchParams({ serviceKey: key, pageNo: no, numOfRows: 500, returnType: "json", type: "json", "cond[LOTNO_ADDR::LIKE]": region });
      const r = await fetch(`${LIC_BASE}${svc}/info?${q}`);
      if (!r.ok) throw new Error("http " + r.status);
      const b = (await r.json())?.response?.body || {};
      let it = b.items && typeof b.items === "object" ? b.items.item : null;
      it = Array.isArray(it) ? it : it ? [it] : [];
      rows.push(...it);
      if (!it.length || rows.length >= +(b.totalCount || 0)) break;
    }
    return rows;
  }
}
