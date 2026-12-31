// 바닥 재질의 색 계산. 왜: 바닥 그림(한 점 약 0.5m)은 색칠한 도면처럼 밋밋해서, 그림의 색으로 아스팔트·보도·풀을 가려 저마다의 결을 입히고
// 차선·보도 경계는 도로판(roadsheet.js)의 또렷한 도형으로 바꿔 보인다. 결은 땅 좌표로 정해 조각이 바뀌어도 이어지고, 멀어지면 저절로 흐려진다.
// 땅 종류를 가르는 숫자는 바닥 그림의 색(scripts/paint_ground.py)에 맞춘 값이다. 바뀌는 정보: 도로판(ROAD), 마당판(YARD, yardsheet.js), 계절(uWin). 쓰는 곳: terrain.js(groundMaterial). 셰이더 안 이름: vWp(땅 좌표), uNoise(look.js 얼룩 그림).
import { LITE } from "./look.js";
import { YARD_NEAR } from "./yardsheet.js";

export const GROUND_PARS = `
uniform sampler2D uRw; uniform vec3 uRwR; uniform float uRk; uniform sampler2D uYd, uYa; uniform vec3 uYdR; uniform float uYk;
${LITE ? "" : `uniform sampler2D uRc, uRa; uniform vec3 uRcR;
// 벽돌처럼 어긋나게 깔린 판의 줄눈(0~1)과 판마다 다른 밝기. s = 판 크기(m), j = 줄눈 폭(m), f = 점 하나가 덮는 땅 길이(m)
vec2 pave( vec2 p, vec2 s, float j, float f ) {
  p /= s; p.x += .5 * mod( floor( p.y ), 2. ); vec2 c = floor( p ), e = min( fract( p ), 1. - fract( p ) ) * s;
  float d = min( e.x, e.y ); return vec2( ( 1. - smoothstep( j * .5, j * .5 + max( f, .004 ), d ) ) * min( 1., j / max( f, .001 ) ), h12( c ) );
}`}
`;

// 비싼 것은 가까운 곳에서만 계산한다: f = 화면 한 점이 덮는 땅 길이(m). 도로판도 덮는 범위 안에서만 읽는다
export const GROUND_MAP = `#include <map_fragment>
{
  vec3 gm = diffuseColor.rgb; vec2 w = vWp.xz; float big = texture2D( uNoise, w * .004 ).r, f = max( length( dFdx( w ) ), length( dFdy( w ) ) );
  float near = 1. - smoothstep( ${LITE ? ".20, .45" : ".35, .7"}, f ), grain = .5; vec4 n1 = vec4( .5 ), n2 = n1; vec3 gb = gm;
  if ( near > 0. ) {                                               // n1 큰 얼룩, n2 중간 결, grain 알갱이, gb 조금 흐린 그림(압축 얼룩에 속지 않고 땅 종류를 가른다)
    n1 = mix( n1, texture2D( uNoise, w * .043 ), near );
${LITE ? "    n2 = mix( n2, texture2D( uNoise, w.yx * .33 ), near ); grain = n2.g;" : "    n2 = mix( n2, texture2D( uNoise, w.yx * .31 ), near ); gb = mix( gm, texture2D( map, vMapUv, 2. ).rgb, near );\n    grain = mix( .5, texture2D( uNoise, w * .37 ).g * .6 + texture2D( uNoise, w.yx * .83 + .3 ).g * .4, near );"}
  }
  float bl = dot( gb, vec3( .333 ) ), bs = max( gb.r, max( gb.g, gb.b ) ) - min( gb.r, min( gb.g, gb.b ) );
  // 땅(도로가 아닌 곳): 큰 얼룩과 잔 결, 채도·밝기를 실제 땅에 가깝게 누른다
  vec3 col = gm * .97 * ( .80 + .36 * big );
  float grey = dot( col, vec3( .333 ) ), green = smoothstep( .01, .07, gm.g - max( gm.r, gm.b ) );
  col = mix( vec3( grey ), col, .72 ) * mix( .88, .44, smoothstep( .15, .6, grey ) ) * mix( vec3( 1. ), vec3( .74, .88, .74 ), green );
  col *= mix( .90 + .20 * n1.b, ( .62 + .76 * n1.b ) * ( .66 + .68 * n2.b ), green );
  // 겨울: 잔디는 누렇게, 논·숲 바닥은 마른 짚과 낙엽 색으로 바뀐다. 볕 바른 자리에는 푸른 기가 조금 남는다
  if ( uWin > 0. ) { float wl = dot( col, vec3( .3, .55, .15 ) ), dim = smoothstep( .10, .26, dot( gm, vec3( .333 ) ) );
    vec3 dry = mix( vec3( 1.02, .92, .78 ), vec3( 1.16, 1.02, .74 ), dim ) * ( wl * .84 + .010 ); col = mix( col, mix( dry, col, .26 * smoothstep( .5, .68, big ) ), smoothstep( .0, .02, gm.g - max( gm.r, gm.b ) ) * uWin ); }      // 풀 가장자리의 옅은 초록까지 바꾼다
  // 도로판: r 흰 칠, g 노란 칠, b 차도(바퀴 자국은 더 큼), a 보도(연석은 더 큼, 폭을 못 잰 교차로 둘레는 작음)
  vec2 rq = ( w - uRwR.xy ) / ( 2. * uRwR.z ); float re = uRk * ( 1. - smoothstep( .38, .49, max( abs( rq.x ), abs( rq.y ) ) ) ); vec4 rs = vec4( 0. );
  if ( re > 0. ) {
    rs = texture2D( uRw, rq + .5 );
${LITE ? "" : "    vec2 cq = ( w - uRcR.xy ) / ( 2. * uRcR.z ); float ck = 1. - smoothstep( .42, .49, max( abs( cq.x ), abs( cq.y ) ) ); if ( ck > 0. ) rs = mix( rs, texture2D( uRc, cq + .5 ), ck );\n"}    rs *= re;
  }
  float wk = smoothstep( .58, .74, rs.a ), asp = smoothstep( ${LITE ? ".08, .66" : ".15, .55"}, rs.b );
  float pa = ( 1. - smoothstep( .20, .28, bl ) ) * ( 1. - smoothstep( .03, .07, bs ) ) * ( 1. - wk );                        // 그림에서 아스팔트색인 곳
  col *= mix( 1., .84 + .32 * grain, ( 1. - green ) * ( 1. - pa ) );                                                       // 맨땅·포장 마당의 잔 알갱이
  // 마당(풀·차도·보도가 아닌 땅): 건물 벽 둘레는 잔 블록과 경계석, 그 밖은 건물 방향에 맞춘 큰 콘크리트 판의 줄눈. 무늬는 꾸밈이고 실제 포장 자료가 아니다
  vec2 yq = ( w - uYdR.xy ) / ( 2. * uYdR.z );
  if ( uYk > 0. && max( abs( yq.x ), abs( yq.y ) ) < .5 ) {
    vec4 yd = texture2D( uYd, yq + .5 ); float yk = uYk * ( 1. - smoothstep( .40, .49, max( abs( yq.x ), abs( yq.y ) ) ) ) * ( 1. - max( max( wk, asp ), pa ) );
    if ( yd.a > 0. && yk > 0. ) {
      float d = ( 1. - yd.r ) * ${YARD_NEAR.toFixed(1)}, an = texture2D( uYa, yq + .5 ).r * 1.5708, fy = max( f, .012 ), ap = 1. - smoothstep( 1.5 - fy, 1.5 + fy, d ), cb = 1. - smoothstep( .07 + fy * .5, .07 + fy * 1.2, abs( d - 1.58 ) );
      vec2 yw = mat2( cos( an ), - sin( an ), sin( an ), cos( an ) ) * w, sl = yw / vec2( 3.2, 3.2 ), se = min( fract( sl ), 1. - fract( sl ) ) * 3.2; float sj = 1. - smoothstep( .02, .02 + fy, min( se.x, se.y ) ), sv = h12( floor( sl ) );
      float reach = smoothstep( .0, .25, yd.a ), sf = reach * ( 1. - green ) * ( 1. - smoothstep( .3, .8, f ) );
      col *= mix( 1., ( .94 + .11 * sv ) * ( 1. - .36 * sj * min( 1., .06 / fy ) ), yk * sf );
      vec3 pc2 = vec3( .235, .222, .204 ) * ( .8 + .4 * n1.b ) * ( .88 + .24 * grain );
${LITE ? "" : "      if ( f < .16 ) { vec2 pv = pave( yw, vec2( .3, .3 ), .012, f ); float pk2 = 1. - smoothstep( .05, .16, f ); pc2 *= mix( 1., .84 + .32 * pv.y, pk2 ) * ( 1. - .45 * pv.x * pk2 ); }\n"}      col = mix( col, pc2, ap * yk ); col = mix( col, vec3( .34, .335, .32 ), cb * yk * min( 1., .16 / fy ) );
    }
  }
  // 아스팔트: 자갈 알갱이, 넓은 바램, 바퀴 자국(조금 더 어둡고 매끈), 메운 자국과 잔금
  float track = smoothstep( .72, .98, rs.b ) * asp, at = ( .80 + .40 * n1.r ) * ( 1. + ( grain - .5 ) * ( .85 - .35 * track ) ) * ( 1. - .13 * track );
  if ( rs.b + rs.a > 0. ) {
    float corner = smoothstep( .3, .45, rs.a ), ps = ( 1. - smoothstep( .48, .52, bl ) ) * ( 1. - smoothstep( .07, .12, bs ) );        // ps: 그림에서 보도색인 곳(폭을 못 잰 교차로에서만 쓴다)
    float S = max( wk, corner * ps ) * ( 1. - max( asp, pa ) ), curb = smoothstep( ${LITE ? ".80, 1." : ".86, .96"}, rs.a ) * ( 1. - asp );
${LITE ? "" : `    float fine = 1. - smoothstep( .05, .22, f ), an = texture2D( uRa, rq + .5 ).r * 1.5708, pk = 1. - smoothstep( .06, .16, f );
    vec2 rw = mat2( cos( an ), - sin( an ), sin( an ), cos( an ) ) * w;
    if ( asp > 0. && fine > 0. ) {
      vec2 pc = floor( rw / vec2( 9., 3.4 ) ), pf = fract( rw / vec2( 9., 3.4 ) ) - .5; float ph = h12( pc );                  // 덧씌운 땜질: 드물게, 길 방향의 네모
      vec2 pz = abs( pf ) - vec2( .14 + .3 * h12( pc + 7. ), .28 + .12 * ph ); float pe = max( pz.x * 9., pz.y * 3.4 ), pw = max( f, .03 );
      at *= 1. - step( ph, .05 ) * fine * ( .13 * ( 1. - smoothstep( - pw, pw, pe ) ) + .14 * ( 1. - smoothstep( .02, .05 + pw, abs( pe ) ) ) );
      float cr = abs( texture2D( uNoise, w * .021 + .37 * n1.rg * .06 ).b - .5 ); at *= 1. - .38 * fine * ( 1. - smoothstep( .0, .006 + f * .12, cr ) ) * smoothstep( .52, .66, n1.r );   // 잔금: 낡은 곳에만
    }
`}    vec3 ac = vec3( .086, .088, .092 ) * at;
    col = mix( mix( col, col * at / .98, pa ), ac, max( asp, corner * pa * re ) );
    // 보도: 블록 줄눈과 블록마다 조금 다른 색, 때
    vec3 sc = vec3( .262, .250, .232 ) * ( .76 + .48 * n1.b ) * ( .88 + .24 * grain ), kc = vec3( .33, .325, .31 ) * ( .85 + .3 * grain );
${LITE ? "" : `    if ( S > 0. && pk > 0. ) {
      vec2 pv = pave( rw, vec2( .4, .2 ), .012, f ), cb = pave( rw, vec2( 1., 40. ), .015, f );
      sc *= mix( 1., .82 + .36 * pv.y, pk ) * ( 1. - .5 * pv.x * pk ); kc *= 1. - .5 * cb.x * pk;
    }
`}    col = mix( mix( col, sc, S ), kc, curb );
    // 칠: 바퀴가 자주 지나는 곳은 닳아 아스팔트가 비친다
    float wear = clamp( 1.04 - .5 * smoothstep( .50, .78, n2.b * .6 + grain * .5 ) - .16 * track, 0., 1. );
    col = mix( col, vec3( .43, .43, .415 ), smoothstep( .08, .92, rs.r ) * wear ); col = mix( col, vec3( .42, .255, .03 ), smoothstep( .08, .92, rs.g ) * ( 1. - rs.r ) * wear );
  } else col = mix( col, col * at / .98, pa );
  diffuseColor.rgb = col;
}`;
