/**
 * Web Audio API 절차적 공간음 엔진 (외부 음원 파일·비용 0원)
 * - 바깥의 잔잔한 빗소리 + 옅은 바람결을 생성하고,
 *   가림 정도(depth: 0 열림 → 1 안쪽)에 따라 실시간 로우패스 필터를 부드럽게 조절해
 *   "바깥 소리 ↔ 한 겹 안쪽의 먹먹하고 포근한 소리" 차이를 즉각 체감하게 한다.
 */

export function createShelterAudio() {
  let audioCtx = null;
  let masterGain = null;
  let rainFilter = null;
  let rainGain = null;
  let innerWarmGain = null;
  let isEnabled = false;
  let volume = 0.55;
  let currentDepth = 0.35;

  function initGraph() {
    if (audioCtx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;

    audioCtx = new Ctx();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(audioCtx.destination);

    // 4초 분량의 부드러운 핑크/브라운 노이즈 버퍼 (이음새 없이 루프)
    const sampleRate = audioCtx.sampleRate;
    const length = sampleRate * 4;
    const buffer = audioCtx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
        b6 = white * 0.115926;
      }
      // 루프 경계 클릭 방지 크로스페이드
      const fade = Math.floor(sampleRate * 0.08);
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        out[i] = out[i] * t + out[length - fade + i] * (1 - t);
      }
    }

    // 1) 바깥 빗소리·바람결 채널 (가림 정도에 따라 3200Hz → 300Hz로 먹먹해짐!)
    const rainSource = audioCtx.createBufferSource();
    rainSource.buffer = buffer;
    rainSource.loop = true;

    rainFilter = audioCtx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.Q.value = 0.65;

    const rainHighpass = audioCtx.createBiquadFilter();
    rainHighpass.type = 'highpass';
    rainHighpass.frequency.value = 110;

    rainGain = audioCtx.createGain();
    rainGain.gain.value = 0.55;

    rainSource.connect(rainHighpass);
    rainHighpass.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);
    rainSource.start();

    // 2) 안쪽에 깊이 들어왔을 때 은은하게 감싸는 아주 낮은 실내 온기(저주파 룸톤)
    const warmSource = audioCtx.createBufferSource();
    warmSource.buffer = buffer;
    warmSource.loop = true;

    const warmFilter = audioCtx.createBiquadFilter();
    warmFilter.type = 'lowpass';
    warmFilter.frequency.value = 180;

    innerWarmGain = audioCtx.createGain();
    innerWarmGain.gain.value = 0.12;

    warmSource.connect(warmFilter);
    warmFilter.connect(innerWarmGain);
    innerWarmGain.connect(masterGain);
    warmSource.start();

    applyDepthParams(true);
  }

  function applyDepthParams(immediate = false) {
    if (!audioCtx || !rainFilter || !rainGain || !innerWarmGain) return;
    const now = audioCtx.currentTime;
    const ramp = immediate ? 0.02 : 0.18;

    // depth 0(열림): 3400Hz 또렷한 바깥 빗소리
    // depth 1(안쪽): 280Hz 한 겹 막힌 먹먹하고 포근한 빗소리
    const cutoff = 3400 * Math.pow(280 / 3400, currentDepth);
    rainFilter.frequency.setTargetAtTime(cutoff, now, ramp);

    // 깊어질수록 바깥 빗소리 볼륨은 살짝 잦아들고, 안쪽 저음 온기가 살짝 살아남
    rainGain.gain.setTargetAtTime(0.62 - currentDepth * 0.22, now, ramp);
    innerWarmGain.gain.setTargetAtTime(0.04 + currentDepth * 0.24, now, ramp);
  }

  function applyMasterVolume() {
    if (!audioCtx || !masterGain) return;
    const now = audioCtx.currentTime;
    const target = isEnabled ? Math.max(0.0001, volume * 0.85) : 0.0001;
    masterGain.gain.setTargetAtTime(target, now, 0.12);
  }

  function setEnabled(next) {
    isEnabled = Boolean(next);
    if (isEnabled) {
      initGraph();
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
    }
    applyDepthParams(false);
    applyMasterVolume();
  }

  function setVolume(normVol) {
    volume = Math.max(0, Math.min(1, normVol));
    applyMasterVolume();
  }

  function setDepth(depth) {
    currentDepth = Math.max(0, Math.min(1, depth));
    applyDepthParams(false);
  }

  /**
   * 매듭/작은 줄 손장난 시 아주 조용하고 부드러운 나무·매듭 울림 1음
   */
  function playSoftKnotTap(strength = 0.6) {
    if (!isEnabled || !audioCtx || !masterGain) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    osc.type = 'triangle';
    // 안쪽이 깊을수록 조금 더 포근하고 낮은 울림
    const baseFreq = 440 - currentDepth * 110 + (Math.random() - 0.5) * 24;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.88, now + 0.24);

    filter.type = 'lowpass';
    filter.frequency.value = 1200 - currentDepth * 550;

    const peak = Math.min(0.16, 0.06 + strength * 0.08) * volume;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start(now);
    osc.stop(now + 0.3);
  }

  return {
    setEnabled,
    setVolume,
    setDepth,
    playSoftKnotTap,
    isEnabled: () => isEnabled,
  };
}
