import { renderLine, renderNote } from './engine/trombone-synth.js'

// 배음 계산이 3D 렌더링을 가로막지 않도록 별도 스레드에서 실행한다.
self.onmessage = ({ data }) => {
  // 숫자는 '소리 듣기'의 3초짜리 한 음, { key, midi, sec }은 곡 연습의 길이를 정한 한 음이다.
  const { key, midi = data, sec } = data
  const audio = key ? renderLine([{ midi, start: 0, dur: sec }]) : renderNote(midi)
  self.postMessage({ key, midi, audio }, [audio.buffer])
}
