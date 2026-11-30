// Open-Meteo 날씨·미세먼지 (무료, 키 없음) — 앱과 같은 방식
export const CITIES = [['광주', 35.1595, 126.8526], ['서울', 37.5665, 126.978], ['부산', 35.1796, 129.0756], ['대구', 35.8714, 128.6014], ['대전', 36.3504, 127.3845], ['인천', 37.4563, 126.7052], ['울산', 35.5384, 129.3114], ['세종', 36.48, 127.289], ['전주', 35.8242, 127.148], ['목포', 34.8118, 126.3922], ['여수', 34.7604, 127.6622], ['순천', 34.9507, 127.4872], ['나주', 35.016, 126.7108], ['제주', 33.4996, 126.5312]];
export function codeText(c) {
  if (c === 0) return '맑음'; if (c === 1) return '대체로 맑음'; if (c === 2) return '구름 조금'; if (c === 3) return '흐림';
  if ([45, 48].includes(c)) return '안개'; if (c >= 51 && c <= 57) return '이슬비'; if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return '비';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return '눈'; if (c >= 95) return '뇌우'; return '-';
}
export function dust(v) { if (v == null) return '-'; if (v <= 30) return '좋음'; if (v <= 80) return '보통'; if (v <= 150) return '나쁨'; return '매우 나쁨'; }
export async function fetchWeather(cityName) {
  const c = CITIES.find((x) => x[0] === cityName) || CITIES[0];
  const key = 'wx_' + c[0];
  try {
    const cached = JSON.parse(localStorage.getItem(key) || 'null');
    if (cached && Date.now() - cached.updated < 25 * 60000) return cached;
  } catch (e) {}
  try {
    const f = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c[1]}&longitude=${c[2]}&current=temperature_2m,apparent_temperature,weather_code&hourly=temperature_2m,weather_code,precipitation_probability&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max&timezone=Asia%2FSeoul&forecast_days=3`)).json();
    let air = null;
    try { air = (await (await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${c[1]}&longitude=${c[2]}&current=pm10,pm2_5&timezone=Asia%2FSeoul`)).json()).current; } catch (e) {}
    const now = new Date(); const hours = [];
    f.hourly.time.forEach((t, i) => { const d = new Date(t); if (d > now && d.getHours() % 3 === 0 && hours.length < 4) hours.push({ label: d.getHours() + '시', code: f.hourly.weather_code[i], temp: Math.round(f.hourly.temperature_2m[i]), pop: f.hourly.precipitation_probability[i] }); });
    hours.push({ label: '내일', code: f.daily.weather_code[1], temp: Math.round(f.daily.temperature_2m_max[1]), pop: f.daily.precipitation_probability_max[1] });
    const w = { city: c[0], temp: Math.round(f.current.temperature_2m), feels: Math.round(f.current.apparent_temperature), code: f.current.weather_code,
      max: Math.round(f.daily.temperature_2m_max[0]), min: Math.round(f.daily.temperature_2m_min[0]), pop: f.daily.precipitation_probability_max[0],
      pm10: air ? Math.round(air.pm10) : null, hours, updated: Date.now() };
    w.desc = codeText(w.code); w.dust = dust(w.pm10);
    localStorage.setItem(key, JSON.stringify(w));
    return w;
  } catch (e) { return null; }
}
