// 트롬본 GLB 를 three.js 로 움직이는 예. 어느 자리에서 어느 자리로든 이어서 움직인다.
//   const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('trombone_hands_web.glb');
//   const player = createPlayer(THREE, gltf);
//   player.show('D3');           바로 보이기(그 음의 기본 위치)
//   player.go('C2');             이어서 움직이기. 슬라이드가 갈 거리에 맞춰 0.4~1.4초
//   player.go('F2', 1);          그 음의 둘째 위치(대체). 차례는 player.notes.F2.positions 와 같다
//   player.go('5');              자리 이름으로도 된다: '1'~'7', 'L1'~'L6'
//   player.tenor('F');           1~7번도 F관 테너로 보이기(엄지는 레버 위). 'plain' 이면 기본 테너
//   player.glass(true);          벨을 비치게 하기
//   player.update(지난시간_초);  화면을 그릴 때마다 부른다
export function createPlayer(THREE, gltf) {
  const { notes, positions, slideClip, thumbClips } = gltf.parser.json.extras;
  const node = name => gltf.scene.getObjectByName(name);
  // 동작 하나를 '때를 주면 그 모습으로 바꾸는 것' 으로 만든다
  const film = name => {
    const clip = gltf.animations.find(c => c.name === name);
    const parts = clip.tracks.map(t => { const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(t.name); return { object: node(nodeName), property: propertyName, curve: t.createInterpolant() }; });
    return { length: clip.duration, at(t) { for (const { object, property, curve } of parts) { const v = curve.evaluate(t); if (property === 'morphTargetInfluences') for (let i = 0; i < v.length; i += 1) object.morphTargetInfluences[i] = v[i]; else object[property].fromArray(v); } } };
  };
  const slide = film(slideClip.name); // 오른손과 슬라이드: 때 = 밀어낸 거리 / 빠르기
  const lift = film(thumbClips.tenorToLever); // 왼손 엄지: 벨 가로대 → 레버 위. 악기도 함께 바뀐다
  const press = film(thumbClips.pressLever); // 왼손 엄지: 레버 위 → 누름

  let kind = 'plain';
  let place = '4';
  let now = { x: positions[place].slide_m, thumb: 0 }; // 밀어낸 거리(m), 엄지가 지나온 길(초)
  let move = null;

  function pose() {
    slide.at(now.x / slideClip.metersPerSecond);
    if (now.thumb <= lift.length) {
      // 압축 모델의 lift에는 레버 회전 트랙이 없다. 즉시 이동과 큰
      // 프레임 간격에서도 이전 누름 각도가 남지 않게 먼저 해제한다.
      press.at(0);
      lift.at(now.thumb);
    } else {
      press.at(now.thumb - lift.length);
    }
  }
  const placeOf = (id, which) => (notes[id] ? notes[id].positions[which] : id);
  const goal = p => ({ x: positions[p].slide_m, thumb: positions[p].lever ? lift.length + press.length : kind === 'F' ? lift.length : 0 });
  function go(id, which = 0, seconds) {
    place = placeOf(id, which); if (positions[place].lever) kind = 'F'; const to = goal(place); const far = Math.abs(to.x - now.x);
    move = { from: now, to, t: 0, seconds: seconds ?? Math.max(0.2, far && 0.42 + 1.1 * far, Math.abs(to.thumb - now.thumb)) };
  }
  pose();
  return {
    notes, positions, go,
    show(id, which = 0) { place = placeOf(id, which); if (positions[place].lever) kind = 'F'; now = goal(place); move = null; pose(); },
    tenor(name) { kind = name; go(name === 'plain' && positions[place].lever ? '1' : place); },
    update(dt) {
      if (!move) return;
      move.t = Math.min(1, move.t + dt / move.seconds); const s = move.t * move.t * (3 - 2 * move.t); // 슬라이드는 부드럽게 시작하고 멈춘다. 엄지의 동작에는 그 느낌이 이미 들어 있다
      now = move.t === 1 ? move.to : { x: move.from.x + (move.to.x - move.from.x) * s, thumb: move.from.thumb + (move.to.thumb - move.from.thumb) * move.t };
      if (move.t === 1) move = null; pose();
    },
    glass(on) { node('bell').scale.setScalar(on ? 0 : 1); node('bell_glass').scale.setScalar(on ? 1 : 0); },
    get place() { return place; }, get kind() { return kind; }, get moving() { return move !== null; },
  };
}
