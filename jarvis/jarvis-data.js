// 코지윈 자비스 휴대폰 앱 — 데이터 연결부 (화면과 분리)
// 같은 Firebase 프로젝트(sillim-chinwoo, 무료)를 매매비서·모임 앱과 함께 쓰고, 자비스는 jarvis* 칸만 씁니다.
// 공개 읽기 없음: 초대 번호로 연결한 휴대폰만 읽습니다 (firestore_자비스_규칙.txt).
// [보내기] = jarvisQueue 에 '대기'로 적기만 함 → 사무실 PC가 네이버에 올리고 '보냄'으로 바꿈.

import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, collection, query, where, getDocs,
  onSnapshot, serverTimestamp, writeBatch, Timestamp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';

export const firebaseConfig = {
  apiKey: 'AIzaSyB-m-qjYGdzYyd1HC92yekn06E1ZweRI0c',
  authDomain: 'sillim-chinwoo.firebaseapp.com',
  projectId: 'sillim-chinwoo',
  storageBucket: 'sillim-chinwoo.firebasestorage.app',
  messagingSenderId: '601631298956',
  appId: '1:601631298956:web:35e7fb84840240638af2a9'
};

const app = getApps().find(a => a.name === 'jarvis') || initializeApp(firebaseConfig, 'jarvis');
const auth = getAuth(app);
const db = getFirestore(app);
const SALT = 'cozywin-jarvis:';
const sha256 = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
  .map(x => x.toString(16).padStart(2, '0')).join('');
const parse = s => { try { return JSON.parse(s || 'null'); } catch { return null; } };

let H = {}, uid = null, me = null, unsubs = [];
const stopAll = () => { unsubs.forEach(u => u()); unsubs = []; };

function listen() {
  stopAll();
  const err = e => H.onError?.(e.code || String(e));
  unsubs.push(onSnapshot(doc(db, 'jarvisData', 'ops'), s => { const d = s.data(); if (d) H.onOps?.(parse(d.json) || {}, d.at); }, err));
  if (me.role === 'owner' || me.sales) {
    unsubs.push(onSnapshot(doc(db, 'jarvisData', 'sales'), s => { const d = s.data(); if (d) H.onSales?.(parse(d.json) || {}, d.at); }, err));
  }
  unsubs.push(onSnapshot(doc(db, 'jarvisData', 'inquiries'), s => { const d = s.data(); if (d) H.onInquiries?.(parse(d.json) || {}, d.at); }, err));
  unsubs.push(onSnapshot(doc(db, 'jarvisData', 'sheets'), s => { const d = s.data(); H.onSheets?.(d ? parse(d.json) || {} : {}, d?.at); }, err));   // 안 보낸 주문 서류
  unsubs.push(onSnapshot(doc(db, 'jarvisData', 'batch'), s => { const d = s.data(); H.onBatch?.(d ? parse(d.json) || {} : {}, d?.at); }, err));   // 발송 리스트·스티커·팩스문서
  unsubs.push(onSnapshot(doc(db, 'jarvisData', 'months'), s => { const d = s.data(); if (d) H.onMonths?.(parse(d.json) || {}); }, err));   // 달별 기록(건수·목록)
  unsubs.push(onSnapshot(doc(db, 'jarvisData', 'prices'), s => { const d = s.data(); if (d) H.onPrices?.(parse(d.json) || {}, d.at); }, err));
  unsubs.push(onSnapshot(doc(db, 'jarvisMembers', uid), s => {          // 사장님이 '매출 보기'를 바꾸거나 내보내면 바로 반영
    if (!s.exists()) { me = null; stopAll(); H.onNeedCode?.('removed'); return; }
    const n = s.data(); const changed = !!n.sales !== !!me.sales; me = n; H.onMe?.(me);
    if (changed) listen();
  }, err));
}

/** 앱 시작: 익명 로그인 → 연결돼 있으면 자료 듣기, 아니면 onNeedCode() */
export function start(handlers) {
  H = handlers || {};
  onAuthStateChanged(auth, async u => {
    if (!u) { signInAnonymously(auth).catch(e => H.onError?.(e.code)); return; }
    uid = u.uid;
    try {
      const s = await getDoc(doc(db, 'jarvisMembers', uid));
      if (s.exists()) { me = s.data(); H.onMe?.(me); listen(); } else H.onNeedCode?.();
    } catch (e) { H.onNeedCode?.(); }
  });
}

/** 초대 번호(8자리)로 이 휴대폰 연결. 반환 {ok, msg} */
export async function join(code) {
  const c = String(code || '').replace(/\D/g, '');
  if (c.length !== 8) return { ok: false, msg: '숫자 8자리를 모두 눌러 주세요.' };
  if (!uid) return { ok: false, msg: '인터넷 연결을 확인해 주세요.' };
  const h = await sha256(SALT + c);
  let inv;
  try { inv = await getDoc(doc(db, 'jarvisInvites', h)); } catch (e) { return { ok: false, msg: '연결 확인 실패: ' + (e.code || e) }; }
  if (!inv.exists()) return { ok: false, msg: '없는 번호입니다. 번호를 다시 확인해 주세요.' };
  const v = inv.data();
  if (v.used) return { ok: false, msg: '이미 쓴 번호입니다. 새 번호를 받아 주세요.' };
  if (v.expiresAt && v.expiresAt.toMillis() < Date.now()) return { ok: false, msg: '기간(3일)이 지난 번호입니다. 새 번호를 받아 주세요.' };
  const b = writeBatch(db);
  b.set(doc(db, 'jarvisMembers', uid), { codeHash: h, role: v.role, sales: !!v.sales, name: v.name, joinedAt: serverTimestamp(),
    device: (navigator.userAgentData?.platform || navigator.platform || '').slice(0, 40) });
  b.update(doc(db, 'jarvisInvites', h), { used: true, usedBy: uid, usedAt: serverTimestamp() });
  try { await b.commit(); } catch (e) { return { ok: false, msg: '연결 실패: ' + (e.code || e) }; }
  me = { role: v.role, sales: !!v.sales, name: v.name };
  H.onMe?.(me); listen();
  return { ok: true, msg: '연결됐습니다.' };
}

/** 휴대폰 [인쇄] → 사무실 1번 PC가 프린터로 바로 뽑음. onStatus('대기'|'인쇄중'|'보냄'|'실패'|'무응답', msg) */
export async function officePrint(pid, onStatus) {
  const ref = await addDoc(collection(db, 'jarvisQueue'), { action: 'unskip', key: 'print:' + pid, text: '__PRINT__:' + pid, byUid: uid, byName: me?.name || '',
    status: '대기', at: serverTimestamp() });
  let done = false; const end = (s, m) => { if (done) return; done = true; clearTimeout(t); un(); onStatus?.(s, m); };
  let un = () => {}; const t = setTimeout(() => end('무응답', ''), 90000);
  un = onSnapshot(doc(db, 'jarvisQueue', ref.id), s => { const d = s.data(); if (!d) return;
    if (d.status === '보냄' || d.status === '실패') setTimeout(() => end(d.status, d.msg || ''), 0); else onStatus?.(d.status, ''); }, () => {});
}

/** 팩스: {n,name,test} 보내기 또는 {book:[{name,n}]} 고정 번호 저장 → 1번 PC 캐논. onStatus('대기'|'보내는중'|'보냄'|'실패'|'무응답', msg) */
export async function officeFax(req, onStatus) {
  const ref = await addDoc(collection(db, 'jarvisQueue'), { action: 'unskip', key: 'fax', text: '__FAX__:' + JSON.stringify(req), byUid: uid, byName: me?.name || '',
    status: '대기', at: serverTimestamp() });
  let done = false, busy = false; const end = (s, m) => { if (done) return; done = true; clearTimeout(t); un(); onStatus?.(s, m); };
  let un = () => {}; let t = setTimeout(() => end('무응답', ''), 90000);
  un = onSnapshot(doc(db, 'jarvisQueue', ref.id), s => { const d = s.data(); if (!d) return;
    if (d.status === '보냄' || d.status === '실패') return void setTimeout(() => end(d.status, d.msg || ''), 0);
    if (d.status === '보내는중' && !busy) { busy = true; clearTimeout(t); t = setTimeout(() => end('무응답', '보내는중'), 180000); }
    onStatus?.(d.status, ''); }, () => {});
}

/** 팩스로 보낼 파일을 조각(3000자 제한)으로 나눠 1번 PC에 넘김 → {file, parts}. 1번 PC가 받으면 내용을 비움 */
export async function faxParts(body, onStep) {
  const job = Array.from(crypto.getRandomValues(new Uint8Array(8)), x => (x % 36).toString(36)).join(''), n = Math.ceil(body.length / 2900); let done = 0;
  if (n > 400) throw new Error('big');
  for (let i = 0; i < n; i += 10) await Promise.all(Array.from({length: Math.min(10, n - i)}, (_, k) => addDoc(collection(db, 'jarvisQueue'), { action: 'unskip', key: 'faxp', text: `__FXP__:${job}:${i + k}:` + body.slice((i + k) * 2900, (i + k + 1) * 2900), byUid: uid, byName: me?.name || '', status: '대기', at: serverTimestamp() }).then(() => onStep?.(++done, n))));
  return {file: job, parts: n};
}

/** 클로드에게 말로 고치기 → 1번 PC. onStatus('대기'|'고치는중'|'보냄'|'실패'|'무응답', msg) */
export async function editDocs(req, onStatus) {
  const ref = await addDoc(collection(db, 'jarvisQueue'), { action: 'unskip', key: 'edit', text: '__EDIT__:' + JSON.stringify(req), byUid: uid, byName: me?.name || '',
    status: '대기', at: serverTimestamp() });
  let done = false; const end = (s, m) => { if (done) return; done = true; clearTimeout(t); un(); onStatus?.(s, m); };
  let un = () => {}; const t = setTimeout(() => end('무응답', ''), 120000);
  un = onSnapshot(doc(db, 'jarvisQueue', ref.id), s => { const d = s.data(); if (!d) return;
    if (d.status === '보냄' || d.status === '실패') setTimeout(() => end(d.status, d.msg || ''), 0); else onStatus?.(d.status, ''); }, () => {});
}

/** 보낸 주문 서류 60일치 {sent:[…]} — 달별 기록을 열 때만 받음 */
export async function pastSheets() { const s = await getDoc(doc(db, 'jarvisData', 'past')); return s.exists() ? parse(s.data().json) : null; }

/** 그 주문의 서류 2장 그림 {v, files:[{name, jpg(base64)}]} */
export async function orderFiles(pid) { const s = await getDoc(doc(db, 'jarvisData', 'doc_' + pid)); return s.exists() ? parse(s.data().json) : null; }

export const codeFromLink = () => { const m = location.hash.match(/j=(\d{8})/); return m ? m[1] : null; };
export const whoami = () => me;

/** [보내기]/[건너뛰기] → 대기열. onStatus({status:'대기'|'보냄'|'실패', msg}) 로 진행 상태 알려 줌 */
export async function enqueue(action, key, text, onStatus) {
  const ref = await addDoc(collection(db, 'jarvisQueue'), { action, key, text: text || '', byUid: uid, byName: me?.name || '',
    status: '대기', at: serverTimestamp() });
  watchQueue(ref.id, key, onStatus);
  const p = JSON.parse(localStorage.getItem('jv_q') || '{}'); p[ref.id] = key; localStorage.setItem('jv_q', JSON.stringify(p));
  return ref.id;
}
export function watchQueue(id, key, onStatus) {
  const un = onSnapshot(doc(db, 'jarvisQueue', id), s => {
    const d = s.data(); if (!d) return;
    onStatus?.({ id, key, status: d.status, msg: d.msg || '', action: d.action });
    if (d.status !== '대기') {
      un(); const p = JSON.parse(localStorage.getItem('jv_q') || '{}'); delete p[id]; localStorage.setItem('jv_q', JSON.stringify(p));
    }
  }, () => {});
}
export function resumeQueue(onStatus) {
  const p = JSON.parse(localStorage.getItem('jv_q') || '{}');
  Object.entries(p).forEach(([id, key]) => watchQueue(id, key, onStatus));
}

// ---------- 사장님 전용: 직원 초대·관리 ----------
export async function makeInvite(name, sales) {
  const code = Array.from(crypto.getRandomValues(new Uint32Array(8)), x => x % 10).join('');
  const h = await sha256(SALT + code);
  await setDoc(doc(db, 'jarvisInvites', h), { role: 'staff', name: String(name || '직원').slice(0, 20), sales: !!sales, used: false,
    createdBy: uid, createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 3 * 86400000) });
  return code;
}
export async function listMembers() {
  const s = await getDocs(collection(db, 'jarvisMembers'));
  return s.docs.map(d => ({ uid: d.id, ...d.data() }));
}
export const setSales = (memberUid, on) => updateDoc(doc(db, 'jarvisMembers', memberUid), { sales: !!on });
export const removeMember = memberUid => deleteDoc(doc(db, 'jarvisMembers', memberUid));
export const myUid = () => uid;
