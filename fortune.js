// 재미로 보는 사주 운세 — 앱(Fortune.kt)과 같은 계산
const STEMS = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
const STEMS_KO = ['갑','을','병','정','무','기','경','신','임','계'];
const BR = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
const BR_KO = ['자','축','인','묘','진','사','오','미','신','유','술','해'];
const ZODIAC = ['쥐','소','호랑이','토끼','용','뱀','말','양','원숭이','닭','개','돼지'];
const ELEM_KO = ['목','화','토','금','수'];
const STEM_EASY = ['곧게 뻗는 큰 나무','부드러운 풀과 꽃','환한 태양','따뜻한 촛불','든든한 산','기름진 밭','단단한 쇠','반짝이는 보석','넓은 바다','촉촉한 비'];
const TERM_DAY = {1:6,2:4,3:6,4:5,5:6,6:6,7:7,8:8,9:8,10:8,11:7,12:7};
const mod = (a, n) => ((a % n) + n) % n;
const elem = (s) => Math.floor(s / 2);

export function epochDay(y, m, d) { return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }
function pillar(stem, branch) {
  return { stem, branch, hanja: STEMS[stem] + (branch == null ? '' : BR[branch]), hangul: STEMS_KO[stem] + (branch == null ? '' : BR_KO[branch]) };
}
export function dayPillar(y, m, d) {
  const n = epochDay(y, m, d) - epochDay(1900, 1, 1);
  const idx = mod(10 + n, 60);
  return pillar(idx % 10, idx % 12);
}
export function saju(y, m, d, hour) {
  const before = m < 2 || (m === 2 && d < 4);
  const sy = before ? y - 1 : y;
  const yS = mod(sy - 4, 10), yB = mod(sy - 4, 12);
  let mm = m; if (d < (TERM_DAY[mm] || 6)) mm -= 1; if (mm === 0) mm = 12;
  const mi = mod(mm - 2, 12);
  const mon = pillar(mod(yS * 2 + 2 + mi, 10), (2 + mi) % 12);
  const day = dayPillar(y, m, d);
  let hr = null;
  if (hour >= 0 && hour <= 23) { const hb = Math.floor((hour + 1) / 2) % 12; hr = pillar(mod(day.stem * 2 + hb, 10), hb); }
  return { year: pillar(yS, yB), month: mon, day, hour: hr };
}

/** 음력 → 양력 (브라우저의 중국력으로 찾기) */
export function lunarToSolar(y, m, d, leap) {
  const fmt = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  for (let i = 0; i < 430; i++) {
    const dt = new Date(Date.UTC(y, 0, 1) + i * 86400000);
    const parts = fmt.formatToParts(dt);
    const get = (t) => (parts.find((p) => p.type === t) || {}).value || '';
    const monthStr = get('month');
    const isLeap = /bis|leap/i.test(monthStr) || /bis/i.test(get('literal'));
    const mo = parseInt(monthStr, 10), da = parseInt(get('day'), 10);
    const ry = parseInt(get('relatedYear') || get('year'), 10);
    if (mo === m && da === d && !!isLeap === !!leap && (isNaN(ry) || ry === y)) {
      return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
    }
  }
  return null;
}

export function lunarLabel(date) {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric' }).formatToParts(date);
    const mo = parts.find((p) => p.type === 'month').value; const da = parts.find((p) => p.type === 'day').value;
    return '음력 ' + (/bis|leap/i.test(mo) ? '윤' : '') + parseInt(mo, 10) + '.' + parseInt(da, 10);
  } catch (e) { return ''; }
}

const S = (name, easy, advice, work, people, money) => ({ name, easy, advice, work, people, money });
function sipsin(rel, same) {
  switch (rel) {
    case 0: return same
      ? S('비견', '나와 비슷한 사람과 힘을 합치기 좋은', ['혼자보다 함께가 빠른 날이에요. 동료에게 먼저 손을 내밀어 보세요.', '내 생각을 지키되 고집은 내려놓으면 일이 술술 풀려요.'], ['같은 교과·학년 선생님과 일을 나누면 금방 끝나요.', '협의회에서 낸 의견이 잘 받아들여져요.'], ['오랜 동료와 편하게 이야기 나누기 좋아요.', '비슷한 고민을 가진 사람을 만나 힘이 나요.'], ['함께 쓰는 돈은 미리 나눠 정하면 깔끔해요.', '지출은 평소 수준, 무난해요.'])
      : S('겁재', '경쟁과 자극이 생기는', ['누군가와 비교되는 일이 생겨도 내 속도를 지키면 돼요.', '욕심을 조금 덜면 오히려 얻는 게 많아요.'], ['마감이 겹칠 수 있어요. 우선순위를 먼저 정하세요.', '남의 일까지 떠맡지 않도록 선을 그어요.'], ['말이 날카로워지기 쉬워요. 한 박자 쉬고 답하세요.', '가까운 사람의 부탁은 들어주되 무리하지 마세요.'], ['빌려주거나 함께 사는 돈은 조심하세요.', '충동구매만 피하면 괜찮아요.']);
    case 1: return same
      ? S('식신', '말과 표현이 잘 통하는', ['하고 싶은 말을 편하게 꺼내도 좋은 날이에요.', '새로운 아이디어가 술술 떠올라요. 바로 메모해 두세요.'], ['수업·발표가 매끄럽게 흘러가요.', '자료 만들기, 글쓰기에 집중력이 좋아요.'], ['학생들과 웃을 일이 많아요.', '칭찬 한마디가 분위기를 확 바꿔요.'], ['맛있는 것을 먹는 작은 사치는 괜찮아요.', '쓴 만큼 기분이 좋아지는 날이에요.'])
      : S('상관', '재치와 아이디어가 넘치는', ['번뜩이는 생각이 많지만 말은 한 번 더 다듬어서 하세요.', '틀을 바꿔 보는 시도가 잘 통해요.'], ['기존 방식을 고쳐 볼 좋은 아이디어가 나와요.', '보고서는 한 번 더 검토한 뒤 내세요.'], ['윗사람 앞에서는 말투를 부드럽게 하세요.', '재치 있는 말로 분위기를 살려요.'], ['기분 따라 쓰는 돈만 조심하세요.', '필요 없는 구독은 정리하기 좋은 날이에요.']);
    case 2: return same
      ? S('편재', '기회가 넓게 열리는', ['평소와 다른 길에서 좋은 기회를 만날 수 있어요.', '여러 일을 동시에 처리하는 힘이 좋아요.'], ['새로운 업무나 제안을 맡아 보기 좋아요.', '외부 연락·협업이 잘 풀려요.'], ['새로운 사람과의 만남이 즐거워요.', '모임에 가면 뜻밖의 도움을 받아요.'], ['뜻밖의 작은 수입이나 혜택이 생길 수 있어요.', '투자보다는 계획 세우기에 좋은 날이에요.'])
      : S('정재', '꼼꼼히 챙기면 이득이 생기는', ['작은 것부터 차근차근 챙기면 결과가 좋아요.', '계획한 대로 움직이면 마음이 편한 날이에요.'], ['서류·정리·채점처럼 꼼꼼한 일이 잘 돼요.', '미뤄 둔 정리를 끝내기 좋아요.'], ['약속을 잘 지키면 신뢰가 쌓여요.', '가족에게 작은 선물이 기쁨이 돼요.'], ['가계부·영수증 정리에 좋은 날이에요.', '아끼는 만큼 남는 날이에요.']);
    case 3: return same
      ? S('편관', '책임과 압박이 커지는', ['원칙대로 차근차근 처리하면 오히려 신뢰를 얻어요.', '서두르기보다 순서를 지키는 편이 좋아요.'], ['미뤄 둔 보고·마감은 오전에 끝내세요.', '갑작스러운 일이 생겨도 침착하게 하나씩 처리해요.'], ['윗사람의 지적은 조언으로 받아들이면 좋아요.', '단호함이 필요할 땐 부드럽게 선을 그어요.'], ['큰 지출은 다음으로 미루세요.', '예상 못 한 지출에 대비해 두면 좋아요.'])
      : S('정관', '인정받고 질서가 잡히는', ['맡은 일을 성실히 하면 좋은 평가가 따라와요.', '규칙과 절차를 지키는 것이 오늘의 힘이에요.'], ['공문·서류 업무가 깔끔하게 마무리돼요.', '회의에서 맡은 역할을 잘 해내요.'], ['예의를 갖추면 관계가 한층 단단해져요.', '도움을 청하면 흔쾌히 받아 줘요.'], ['정해진 예산 안에서 쓰면 안정적이에요.', '공과금·납부를 챙기기 좋은 날이에요.']);
    default: return same
      ? S('편인', '생각이 깊어지고 영감이 오는', ['혼자 조용히 생각할 시간을 가지면 답이 보여요.', '새로운 공부나 자료 찾기에 좋은 날이에요.'], ['수업 연구, 자료 찾기가 잘 돼요.', '남들이 놓친 부분을 발견해요.'], ['말수가 줄어도 괜찮아요. 듣는 쪽이 이득이에요.', '오래 연락 못 한 사람이 떠올라요.'], ['책·강의처럼 나를 위한 지출은 좋아요.', '충동적인 결제는 하루 미뤄요.'])
      : S('정인', '도움과 배움이 들어오는', ['주변의 도움이 자연스럽게 들어오는 날이에요.', '배운 것을 정리하면 오래 남아요.'], ['연수·공부한 내용이 바로 쓸모 있어요.', '조언을 구하면 좋은 답을 얻어요.'], ['어른이나 선배의 말에 힌트가 있어요.', '따뜻한 말 한마디를 주고받는 날이에요.'], ['받은 만큼 돌려주면 복이 돼요.', '무난하고 편안한 하루예요.']);
  }
}
const HEALTH = ['어깨와 목이 뻐근해요. 쉬는 시간에 스트레칭!', '물을 자주 마시면 오후가 가벼워요.', '목을 많이 쓰는 날이에요. 따뜻한 차를 챙기세요.', '일찍 자면 내일 컨디션이 확 달라져요.', '점심 뒤 10분 걷기가 집중력을 살려 줘요.', '눈이 피곤해요. 화면에서 잠깐씩 눈을 떼세요.'];
const COLORS = ['초록', '빨강', '노랑', '흰색', '검정'];
const NUMS = [[3, 8], [2, 7], [5, 10], [4, 9], [1, 6]];
const TIMES = ['오전 7~9시', '오전 9~11시', '오전 11시~오후 1시', '오후 1~3시', '오후 3~5시', '오후 5~7시'];

/** settings: { birthDate:'YYYY-MM-DD', birthLunar, birthLeap, birthHour } */
export function solarBirth(st) {
  if (!st || !st.birthDate) return null;
  const [y, m, d] = st.birthDate.split('-').map(Number);
  if (!y) return null;
  if (st.birthLunar) return lunarToSolar(y, m, d, !!st.birthLeap) || { y, m, d };
  return { y, m, d };
}

export function reading(st, today = new Date()) {
  const b = solarBirth(st);
  if (!b) return null;
  const s = saju(b.y, b.m, b.d, st.birthHour ?? -1);
  const ty = today.getFullYear(), tm = today.getMonth() + 1, td = today.getDate();
  const t = dayPillar(ty, tm, td);
  const me = s.day.stem;
  const rel = mod(elem(t.stem) - elem(me), 5);
  const ss = sipsin(rel, (t.stem % 2) === (me % 2));
  const seed = mod(epochDay(ty, tm, td) * 31 + epochDay(b.y, b.m, b.d) * 7, 1000);
  const pick = (l, k) => l[mod(seed + k, l.length)];
  const helper = mod(elem(me) - 1, 5);
  const advice = pick(ss.advice, 0);
  return {
    headline: `오늘은 ${STEM_EASY[t.stem]}의 기운이 들어와, ${STEM_EASY[me]} 같은 당신에게 ${ss.easy} 날이에요.`,
    advice, work: pick(ss.work, 1), people: pick(ss.people, 2), health: pick(HEALTH, 3), money: pick(ss.money, 4),
    color: COLORS[helper], number: pick(NUMS[helper], 5), goodTime: pick(TIMES, 6),
    zodiac: ZODIAC[s.year.branch] + '띠',
    termLine: `일간 ${STEMS_KO[me]}${ELEM_KO[elem(me)]}(${STEMS[me]}) · 오늘 일진 ${t.hangul}(${t.hanja}) → 십신 ${ss.name}`,
    saju: s,
    shortLine: `${ss.easy} 날 · ${advice.split('.')[0]}`,
  };
}
