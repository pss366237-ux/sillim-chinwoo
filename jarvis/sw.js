// 코지윈 자비스 — 서비스 워커 (앱 껍데기만 저장. 매출·문의 자료는 늘 Firestore 에서 새로 받음, 저장 안 함)
// 앱 파일을 고치면 VERSION 을 올려 주세요 → 휴대폰이 새 버전을 받습니다.
const VERSION = 'jarvis-v28';  // v28: 팩스문서 비고에 가격 쓰기 / v22: 고정 방충망 이름·치수 / v21: 발송 리스트·단체문자·스티커·팩스문서도 [인쇄] / v20: 달별 기록, 보낸 주문도 사흘 동안 서류 보기·인쇄, 팩스문서 글씨 배열 / v19: 클로드에게 말로 고치기(발송 리스트·단체문자·스티커·팩스문서) / v18: 발송 리스트·단체문자·스티커·팩스문서도 [복사] / v17: 새 화면이 나오면 저절로 바뀜 / v16: 주문마다 [복사](서류 그림) / v14: 사무실 클로드에 줄 주문 복사 / v13: 새 주문 서류 2장을 컴퓨터 폴더에 자동 저장 / v12: 오늘 보낼 것(발송 리스트·단체문자·스티커·팩스문서) / v11: 휴대폰 [인쇄] = 사무실 PC가 바로 뽑음 / v10: 인쇄 때 표 제목 칸이 까맣게 되는 것 고침 / v9: 목록에서 바로 인쇄 / v8: 주문 서류 2장(주문서 출력·스마트스토어센터) / v6: 낮 12시 기준 + 현황에 그날 주문, 가격표 숨김 (2026-12-29)
const SHELL = ['./', './index.html', './jarvis-data.js', './manifest.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('/sw.js')) return;
  e.respondWith(fetch(new URL(e.request.url).origin === location.origin ? new Request(e.request.url, {cache: 'no-cache', credentials: 'same-origin'}) : e.request).then(r => { const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
});
