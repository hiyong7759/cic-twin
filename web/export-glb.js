// GLB 내보내기: 지금 지도의 지형·건물(나무가 켜져 있으면 나무까지)을 3D 파일 하나로 저장한다. 왜: 다른 3D 도구·시뮬레이션에서 이 도시를 그대로 쓰고 싶다는 요구.
// 좌표: 1단위 = 1m, +X 동쪽, -Z 북쪽, Y = 고도 - 최저고도. 원점 경위도는 extras.origin 에 있다.
// 내보내는 동안(수 초) 지형·건물이 장면에서 잠시 빠지므로 ctx.exporting 으로 그사이 조각 올리고 내리기와 클릭 선택을 멈춘다. 쓰는 곳: main.js.
import * as THREE from "three";

/** "GLB 내보내기" 버튼에 동작을 단다 */
export function createExport(ctx) {
  const { index, minH, pickables, terrainGroup, waterGroup, bgroup, forest } = ctx;
  const trees = forest.group;
  const $ = (id) => document.getElementById(id);
  ctx.exporting = false;
  $("exp").onclick = async () => {
    const btn = $("exp"); btn.disabled = true; btn.textContent = "내보내는 중…"; ctx.exporting = true;
    const { GLTFExporter } = await import("./vendor/jsm/exporters/GLTFExporter.js");
    const saved = new Map(pickables.map((m) => [m, m.userData]));   // 번호가 아니라 메쉬로 되돌린다
    pickables.forEach((m) => { m.userData = {}; });             // 내부 참조(순환)는 내보내지 않음
    const root = new THREE.Group();
    root.name = "cic-innovation-city";
    root.userData = { originLonLat: index.origin, groundMinElevation: minH, units: "meter", axes: "+X east, -Z north, +Y up" };
    const parts = [terrainGroup, waterGroup, bgroup, ...(trees.visible ? [trees] : [])];
    const parents = parts.map((o) => o.parent);
    parts.forEach((o) => root.add(o));
    try {
      const glb = await new GLTFExporter().parseAsync(root, { binary: true, maxTextureSize: 4096 });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([glb], { type: "model/gltf-binary" }));
      a.download = "cic-twin.glb"; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } finally {
      parts.forEach((o, i) => parents[i].add(o));
      for (const [m, u] of saved) m.userData = u;
      ctx.exporting = false; btn.disabled = false; btn.textContent = "GLB 내보내기";
    }
  };
}
