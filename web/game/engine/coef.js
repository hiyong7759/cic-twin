// 계수 — 숫자는 여기서만 읽는다. 키가 없거나 범위를 벗어나거나 설계 기준 값이 바뀌었으면 에러를 낸다.
// 규칙: ENG-06. coef.json·coef.design.json 은 문서 표에서 build_sim_docs.py 가 만든다(손으로 쓰지 않는다).

function eq(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// 값 · 최소 · 최대가 같은 모양일 때 잎마다 범위를 본다.
function outOfRange(v, mn, mx, path = "") {
  if (typeof v === "number") {
    if (typeof mn === "number" && v < mn - 1e-12) return `${path} ${v} < 최소 ${mn}`;
    if (typeof mx === "number" && v > mx + 1e-12) return `${path} ${v} > 최대 ${mx}`;
    return null;
  }
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      const r = outOfRange(v[i], mn?.[i], mx?.[i], `${path}[${i}]`);
      if (r) return r;
    }
  } else if (v && typeof v === "object") {
    for (const k of Object.keys(v)) {
      const r = outOfRange(v[k], mn?.[k], mx?.[k], `${path}.${k}`);
      if (r) return r;
    }
  }
  return null;
}

// coefJson = coef.json 내용, designJson = coef.design.json 내용
export function makeCoef(coefJson, designJson) {
  const entries = coefJson.coef;
  const fixed = designJson.fixed;
  for (const [k, e] of Object.entries(entries)) {
    if (e.value === undefined) throw new Error(`ENG-06: 계수 ${k} 에 값이 없다`);
    if (e.value === null) continue; // 문서에 값이 아직 없는 것(2차). 쓰면 get 이 에러를 낸다
    if (e.lever) {
      const r = outOfRange(e.value, e.min, e.max, k);
      if (r) throw new Error(`ENG-06: 범위 밖 계수 ${r}`);
    } else if (!(k in fixed) || !eq(fixed[k], e.value)) {
      throw new Error(`ENG-06: 설계 기준(lever:false) 값이 coef.design.json 과 다르다: ${k}`);
    }
  }
  for (const k of Object.keys(fixed)) {
    if (!(k in entries)) throw new Error(`ENG-06: coef.design.json 의 ${k} 가 coef.json 에 없다`);
  }
  const get = (k) => {
    const e = entries[k];
    if (!e) throw new Error(`ENG-06: 없는 계수 ${k}`);
    if (e.value === null) throw new Error(`ENG-06: 계수 ${k} 는 문서에 값이 없다(${e.pending})`);
    return e.value;
  };
  return { entries, fixed, get, has: (k) => k in entries };
}

// 실행기가 레버를 바꾼 계수를 만든다. 설계 기준(lever:false)과 범위 밖은 거부한다(ENG-06).
export function withLevers(coef, changes) {
  const entries = structuredClone(coef.entries);
  for (const [k, v] of Object.entries(changes)) {
    const e = entries[k];
    if (!e) throw new Error(`ENG-06: 없는 계수 ${k}`);
    if (!e.lever) throw new Error(`ENG-06: ${k} 는 설계 기준이라 바꿀 수 없다`);
    if (e.min === null || e.max === null) throw new Error(`ENG-06: ${k} 는 범위가 문서에 없어 실행기가 못 바꾼다`);
    const r = outOfRange(v, e.min, e.max, k);
    if (r) throw new Error(`ENG-06: 범위 밖 ${r}`);
    e.value = v;
  }
  return makeCoef({ coef: entries }, { fixed: coef.fixed });
}
