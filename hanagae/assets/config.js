const SUPABASE_URL = "https://vcrwjtswpgmoauzzuwpb.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjcndqdHN3cGdtb2F1enp1d3BiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMzODkyMDMsImV4cCI6MjA5ODk2NTIwM30.JXirHcgm9TZg7vw_F1ZA810-oejDcHEpIy3AG0Qmq-g";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// 고객이 입력한 값(이름 등)을 innerHTML 에 넣기 전 이스케이프
const escHtml = (s) =>
  String(s ?? "").replace(/[&<>]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[m]));

function formatWon(n) {
  return Number(n).toLocaleString("ko-KR") + "원";
}

// 연락처는 언제나 010-1234-5678 모양으로 보여준다 (하이픈 없이 저장된 옛 자료 대비)
function fmtPhone(v) {
  const d = String(v || "").replace(/\D/g, "");
  if (d.length < 10 || d.length > 11) return String(v || "").trim();
  return d.slice(0, 3) + "-" + d.slice(3, d.length - 4) + "-" + d.slice(-4);
}
// 번호 비교용 — 숫자만 남긴다
function phoneKey(v) {
  return String(v || "").replace(/\D/g, "");
}

// 묶음(5일권·멤버십) 할인은 2026년 운행으로 끝났다. 2027년 운행일부터는 할인 없이 1인 20,000원.
// 아래 값과 함수는 '이미 할인받은 2026년 예약'을 예전 그대로 보여주기 위해서만 남겨둔다.
// DB(apply_bundle_pricing)도 같은 규칙이라, 2026년 운행일에만 할인을 적용한다.
const BUNDLE_MAX_DAYS = 5; // 한 번에 고를 수 있는 날짜 수 (예전에는 한 묶음 = 5회)
const BUNDLE_DISCOUNT = 5000; // 2026년 예약의 묶음당 1인 할인액
const BUNDLE_END_DATE = "2027-01-01"; // 이 날부터의 운행일은 묶음 할인 대상이 아니다
function bundleSets(dateCount) {
  const n = Number(dateCount) || 0;
  return n >= BUNDLE_MAX_DAYS && n % BUNDLE_MAX_DAYS === 0 ? n / BUNDLE_MAX_DAYS : 0;
}
function bundleDiscountPerPerson(dateCount) {
  return bundleSets(dateCount) * BUNDLE_DISCOUNT;
}

// 멤버십 손님 — 한 번에 5·10·15회를 등록한 분. booking_group_id 로 묶이고, 취소된 건은 빼고 센다
// (한 날짜를 취소하면 5의 배수가 깨져 할인이 풀리므로 배지도 함께 사라져야 한다).
function bundleDayCount(rows, groupId) {
  if (!groupId) return 0;
  return (rows || []).filter(
    (r) => r.booking_group_id === groupId && r.booking_status !== "cancelled" && r.trip_date < BUNDLE_END_DATE
  ).length;
}
// 이름은 예전 그대로 두어 호출부를 건드리지 않는다 (5회권뿐 아니라 10·15회권도 참).
function isFiveDayPass(rows, groupId) {
  return bundleSets(bundleDayCount(rows, groupId)) > 0;
}
// '5회권' / '10회권' 처럼 회차를 붙인 이름
function membershipLabel(dateCount) {
  return bundleSets(dateCount) > 0 ? `${dateCount}회권` : "";
}

// 고객이 스스로 하는 예약 변경·취소는 '출발 3일 전까지'.
// 이틀 전·하루 전·당일은 빈자리를 다시 채울 시간이 없어 유선(전화)으로만 처리한다.
const SELF_CUTOFF_DAYS = 3;
const SELF_CUTOFF_TEXT = "출발 3일 전까지";
// 그 예약의 변경·취소 마감일 (Date) — 출발일 3일 전
function selfServiceDeadlineAt(tripDate) {
  const d = new Date(`${tripDate}T00:00:00`);
  d.setDate(d.getDate() - SELF_CUTOFF_DAYS);
  return d;
}
// 출발까지 남은 날 수 (한국 날짜 0시 기준 — isPastTrip 과 같은 기준)
function daysUntilTrip(tripDate) {
  const todayKST = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const today = new Date(`${todayKST}T00:00:00`);
  const trip = new Date(`${tripDate}T00:00:00`);
  return Math.round((trip - today) / 86400000);
}
function canSelfService(booking) {
  if (!booking || !booking.trip_date) return false;
  return daysUntilTrip(booking.trip_date) >= SELF_CUTOFF_DAYS;
}
// "8월 9일" 처럼 보여주기 (그날까지 직접 변경·취소 가능)
function selfServiceDeadlineText(booking) {
  const d = selfServiceDeadlineAt(booking.trip_date);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

function formatDateLong(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  const days = ["일", "월", "화", "수", "목", "금", "토"];
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${days[d.getDay()]}요일)`;
}

// 24시간 HH:MM 형식 (예: 09:00, 14:00)
function formatTime(t) {
  return hhmm(t);
}

// 고속터미널 출발 옵션은 직통/합정경유 두 가지 — 둘 다 고속터미널에서 08:30 출발
function isTerminalOrigin(origin) {
  return origin === "고속터미널" || origin === "고속터미널(직통)";
}
function departTimeFor(trip, origin) {
  return isTerminalOrigin(origin) ? trip.terminal_depart_time : trip.hapjeong_depart_time;
}
// 귀가: 직통은 하나개 15:50 출발 → 고속터미널 도착, 나머지는 하나개 15:30 출발 → 합정 도착
function returnPlaceFor(origin) {
  return origin === "고속터미널(직통)" ? "고속터미널" : "합정";
}
function beachDepartFor(trip, origin) {
  return origin === "고속터미널(직통)" ? trip.beach_depart_direct_time : trip.beach_depart_time;
}
function returnArrivalFor(trip, origin) {
  return origin === "고속터미널(직통)" ? trip.terminal_return_time : trip.hapjeong_return_time;
}

// 운행일이 이미 지났는지 (한국 날짜 기준). 지난 일정은 변경·취소를 받지 않는다.
function isPastTrip(dateStr) {
  if (!dateStr) return false;
  const todayKST = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  return String(dateStr) < todayKST;
}

// route_options 에서 출발지(origin)로 탑승 옵션 찾기
function findRouteOption(trip, origin) {
  const opts = trip && Array.isArray(trip.route_options) ? trip.route_options : [];
  return opts.find((o) => o.origin === origin) || null;
}

// 좌석은 탑승 옵션(origin)별로 독립된 풀이다. 뷰가 route_options 각 항목에
// seats / booked / remaining 을 채워서 내려준다. 옵션을 못 찾으면(레거시 행)
// 운행일 전체 값으로 안전하게 폴백한다.
function optionSeatsFor(trip, origin) {
  const opt = findRouteOption(trip, origin);
  if (opt && opt.seats != null) return Number(opt.seats);
  return Number(trip && trip.total_seats != null ? trip.total_seats : 0);
}

function optionRemainingFor(trip, origin) {
  const opt = findRouteOption(trip, origin);
  if (opt && opt.remaining != null) return Number(opt.remaining);
  return Number(trip && trip.remaining_seats != null ? trip.remaining_seats : 0);
}

// 출발지 표시명 — (직통)/(경유) 접미사를 떼고, 경유지가 있으면 (경유)를 붙임.
// opt: 경유지 배열 또는 { waypoints: [...] } (route_option / route_snapshot). 저장값(키)은 그대로 두고 화면 표시에만 사용.
function originLabel(origin, opt) {
  const base = String(origin || "").replace(/\s*\((?:직통|경유)\)\s*$/, "");
  let wps = null;
  if (opt) wps = Array.isArray(opt) ? opt : opt.waypoints;
  return Array.isArray(wps) && wps.length > 0 ? base + "(경유)" : base;
}

// 상세 승차 위치 — 아는 승차지는 정확한 위치를 반환(모르면 null → 기본 표시명 사용).
// name: 화면 표시명(originLabel 결과). br=true 면 괄호 앞에서 줄바꿈(<br>).
function boardingDetail(name, br) {
  const key = String(name || "").replace(/\(경유\)$/, ""); // (경유) 변형도 같은 승차지
  if (key === "합정") {
    return br
      ? "합정역-KB손해보험빌딩 앞<br>(8번출구 30미터 앞)"
      : "합정역-KB손해보험빌딩 앞 (8번출구 30미터 앞)";
  }
  if (key === "고속터미널") {
    return br
      ? "고속터미널역 9호선 8-2번 출구<br>(반포4동 상가 주차장)"
      : "고속터미널역 9호선 8-2번 출구 (반포4동 상가 주차장)";
  }
  return null;
}

// 오전/오후 라벨 (더 이상 화면 표시에는 사용하지 않음 — 호환용 유지)
function ampmLabel(t) {
  if (!t) return "";
  return parseInt(t.split(":")[0], 10) < 12 ? "오전" : "오후";
}
// 24시간 HH:MM 형식 (예: 09:00, 14:00) — 모든 페이지 시간 표시용
function hhmm(t) {
  if (!t) return "";
  const p = t.split(":");
  return String(parseInt(p[0], 10)).padStart(2, "0") + ":" + (p[1] || "00").slice(0, 2);
}

function qs(params) {
  return new URLSearchParams(params).toString();
}

function getParams() {
  return Object.fromEntries(new URLSearchParams(window.location.search));
}
