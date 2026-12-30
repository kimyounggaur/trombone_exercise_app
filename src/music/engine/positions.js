/** 트롬본의 43음: 슬라이드 자리(1~7, L1~L6 은 F관 레버를 누른 자리)와 배음 번호. 야마하 포지션표를 옮긴 것(claude/trombone-공식-포지션표-출처.md) */
export const NOTES = [
  {"midi": 34, "id": "As1", "ko": "라♯·시♭", "en": "A♯1·B♭1", "short": "시♭", "name": "B♭1", "pos": "1", "partial": 1, "alts": [], "pedal": true, "lever": false, "pull": false},
  {"midi": 36, "id": "C2", "ko": "도", "en": "C2", "short": "도", "name": "C2", "pos": "L6", "partial": 2, "alts": [], "pedal": false, "lever": true, "pull": false},
  {"midi": 37, "id": "Cs2", "ko": "도♯·레♭", "en": "C♯2·D♭2", "short": "레♭", "name": "D♭2", "pos": "L5", "partial": 2, "alts": [], "pedal": false, "lever": true, "pull": false},
  {"midi": 38, "id": "D2", "ko": "레", "en": "D2", "short": "레", "name": "D2", "pos": "L4", "partial": 2, "alts": [], "pedal": false, "lever": true, "pull": false},
  {"midi": 39, "id": "Ds2", "ko": "레♯·미♭", "en": "D♯2·E♭2", "short": "미♭", "name": "E♭2", "pos": "L3", "partial": 2, "alts": [], "pedal": false, "lever": true, "pull": false},
  {"midi": 40, "id": "E2", "ko": "미", "en": "E2", "short": "미", "name": "E2", "pos": "7", "partial": 2, "alts": [{"pos": "L2", "partial": 2}], "pedal": false, "lever": false, "pull": false},
  {"midi": 41, "id": "F2", "ko": "파", "en": "F2", "short": "파", "name": "F2", "pos": "6", "partial": 2, "alts": [{"pos": "L1", "partial": 2}], "pedal": false, "lever": false, "pull": false},
  {"midi": 42, "id": "Fs2", "ko": "파♯·솔♭", "en": "F♯2·G♭2", "short": "솔♭", "name": "G♭2", "pos": "5", "partial": 2, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 43, "id": "G2", "ko": "솔", "en": "G2", "short": "솔", "name": "G2", "pos": "4", "partial": 2, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 44, "id": "Gs2", "ko": "솔♯·라♭", "en": "G♯2·A♭2", "short": "라♭", "name": "A♭2", "pos": "3", "partial": 2, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 45, "id": "A2", "ko": "라", "en": "A2", "short": "라", "name": "A2", "pos": "2", "partial": 2, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 46, "id": "As2", "ko": "라♯·시♭", "en": "A♯2·B♭2", "short": "시♭", "name": "B♭2", "pos": "1", "partial": 2, "alts": [{"pos": "L3", "partial": 3}], "pedal": false, "lever": false, "pull": false},
  {"midi": 47, "id": "B2", "ko": "시", "en": "B2", "short": "시", "name": "B2", "pos": "7", "partial": 3, "alts": [{"pos": "L2", "partial": 3}], "pedal": false, "lever": false, "pull": false},
  {"midi": 48, "id": "C3", "ko": "도", "en": "C3", "short": "도", "name": "C3", "pos": "6", "partial": 3, "alts": [{"pos": "L1", "partial": 3}], "pedal": false, "lever": false, "pull": false},
  {"midi": 49, "id": "Cs3", "ko": "도♯·레♭", "en": "C♯3·D♭3", "short": "레♭", "name": "D♭3", "pos": "5", "partial": 3, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 50, "id": "D3", "ko": "레", "en": "D3", "short": "레", "name": "D3", "pos": "4", "partial": 3, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 51, "id": "Ds3", "ko": "레♯·미♭", "en": "D♯3·E♭3", "short": "미♭", "name": "E♭3", "pos": "3", "partial": 3, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 52, "id": "E3", "ko": "미", "en": "E3", "short": "미", "name": "E3", "pos": "2", "partial": 3, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 53, "id": "F3", "ko": "파", "en": "F3", "short": "파", "name": "F3", "pos": "1", "partial": 3, "alts": [{"pos": "6", "partial": 4}], "pedal": false, "lever": false, "pull": false},
  {"midi": 54, "id": "Fs3", "ko": "파♯·솔♭", "en": "F♯3·G♭3", "short": "솔♭", "name": "G♭3", "pos": "5", "partial": 4, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 55, "id": "G3", "ko": "솔", "en": "G3", "short": "솔", "name": "G3", "pos": "4", "partial": 4, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 56, "id": "Gs3", "ko": "솔♯·라♭", "en": "G♯3·A♭3", "short": "라♭", "name": "A♭3", "pos": "3", "partial": 4, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 57, "id": "A3", "ko": "라", "en": "A3", "short": "라", "name": "A3", "pos": "2", "partial": 4, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 58, "id": "As3", "ko": "라♯·시♭", "en": "A♯3·B♭3", "short": "시♭", "name": "B♭3", "pos": "1", "partial": 4, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 59, "id": "B3", "ko": "시", "en": "B3", "short": "시", "name": "B3", "pos": "4", "partial": 5, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 60, "id": "C4", "ko": "도", "en": "C4", "short": "도", "name": "C4", "pos": "3", "partial": 5, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 61, "id": "Cs4", "ko": "도♯·레♭", "en": "C♯4·D♭4", "short": "레♭", "name": "D♭4", "pos": "2", "partial": 5, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 62, "id": "D4", "ko": "레", "en": "D4", "short": "레", "name": "D4", "pos": "1", "partial": 5, "alts": [{"pos": "4", "partial": 6}], "pedal": false, "lever": false, "pull": false},
  {"midi": 63, "id": "Ds4", "ko": "레♯·미♭", "en": "D♯4·E♭4", "short": "미♭", "name": "E♭4", "pos": "3", "partial": 6, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 64, "id": "E4", "ko": "미", "en": "E4", "short": "미", "name": "E4", "pos": "2", "partial": 6, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 65, "id": "F4", "ko": "파", "en": "F4", "short": "파", "name": "F4", "pos": "1", "partial": 6, "alts": [{"pos": "4", "partial": 7}], "pedal": false, "lever": false, "pull": false},
  {"midi": 66, "id": "Fs4", "ko": "파♯·솔♭", "en": "F♯4·G♭4", "short": "솔♭", "name": "G♭4", "pos": "3", "partial": 7, "alts": [], "pedal": false, "lever": false, "pull": true},
  {"midi": 67, "id": "G4", "ko": "솔", "en": "G4", "short": "솔", "name": "G4", "pos": "2", "partial": 7, "alts": [], "pedal": false, "lever": false, "pull": true},
  {"midi": 68, "id": "Gs4", "ko": "솔♯·라♭", "en": "G♯4·A♭4", "short": "라♭", "name": "A♭4", "pos": "3", "partial": 8, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 69, "id": "A4", "ko": "라", "en": "A4", "short": "라", "name": "A4", "pos": "2", "partial": 8, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 70, "id": "As4", "ko": "라♯·시♭", "en": "A♯4·B♭4", "short": "시♭", "name": "B♭4", "pos": "1", "partial": 8, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 71, "id": "B4", "ko": "시", "en": "B4", "short": "시", "name": "B4", "pos": "2", "partial": 9, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 72, "id": "C5", "ko": "도", "en": "C5", "short": "도", "name": "C5", "pos": "1", "partial": 9, "alts": [{"pos": "3", "partial": 10}], "pedal": false, "lever": false, "pull": false},
  {"midi": 73, "id": "Cs5", "ko": "도♯·레♭", "en": "C♯5·D♭5", "short": "레♭", "name": "D♭5", "pos": "2", "partial": 10, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 74, "id": "D5", "ko": "레", "en": "D5", "short": "레", "name": "D5", "pos": "1", "partial": 10, "alts": [{"pos": "2", "partial": 11}], "pedal": false, "lever": false, "pull": false},
  {"midi": 75, "id": "Ds5", "ko": "레♯·미♭", "en": "D♯5·E♭5", "short": "미♭", "name": "E♭5", "pos": "3", "partial": 12, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 76, "id": "E5", "ko": "미", "en": "E5", "short": "미", "name": "E5", "pos": "2", "partial": 12, "alts": [], "pedal": false, "lever": false, "pull": false},
  {"midi": 77, "id": "F5", "ko": "파", "en": "F5", "short": "파", "name": "F5", "pos": "1", "partial": 12, "alts": [], "pedal": false, "lever": false, "pull": false}
];
const byMidi = new Map(NOTES.map((n) => [n.midi, n]));
export const noteOf = (midi) => byMidi.get(midi);

/** 앞 음에서 이 음으로 혀를 쓰지 않고 넘어갈 때: 같은 배음이면 슬라이드로 미끄러지고(gliss), 배음이 바뀌면 입술로 넘는다(slur) */
export function joinOf(from, to) {
  const a = byMidi.get(from); const b = byMidi.get(to);
  if (!a || !b) return 'slur';
  return a.partial === b.partial && a.lever === b.lever ? 'gliss' : 'slur';
}
