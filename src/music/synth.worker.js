import { renderNote } from './engine/trombone-synth.js'

// 배음 계산이 3D 렌더링을 가로막지 않도록 별도 스레드에서 실행한다.
self.onmessage = ({ data: midi }) => {
  const audio = renderNote(midi)
  self.postMessage({ midi, audio }, [audio.buffer])
}
