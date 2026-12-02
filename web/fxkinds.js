// 시설 종류(충전소·AED·학교·도서관·공원·단속카메라·실거래·공사 필지)의 이름과 색. 왜: 건물 색칠, 정보창, 검색, 칩, 핀이 같은 종류를 같은 이름·색으로 보여야 한다.
import { RT_COLOR } from "./realtrade.js";

/** 종류 → [이름, 색] */
export const FXK = { ev: ["충전소", "#2ec4b6"], aed: ["AED", "#e63946"], school: ["학교", "#4dabf7"], library: ["도서관", "#9775fa"], park: ["공원", "#51cf66"], camera: ["단속카메라", "#fab005"], rt: ["실거래", RT_COLOR], site: ["공사·신축", "#ff8c00"], shelter: ["민방위 대피소", "#845ef7"], sports: ["체육시설", "#15aabf"] };
