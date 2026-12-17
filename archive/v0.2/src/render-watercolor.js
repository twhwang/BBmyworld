/**
 * 수채화·그림책 삽화풍 렌더러 (기본 화풍)
 * - 원경(하늘·먼 능선) + 3/4 열린 지면(앞·뒤 원근 깊이감) + 비스듬히 내려앉은 햇빛 자리
 * - 손그림 윤곽선, 수채 번짐(wet edge), 과슈 하이라이트, 그리고
 *   간유리 조각 1종의 분명한 프리즘 굴절 빛 파동 반응을 표현한다.
 */

import {
  PIECE_META,
  PIECE_SHAPES,
  buildOrganicPath,
  createRng,
  getHorizonY,
  getSunPatch,
  getSunlitIntensity,
} from './space.js';

function createWatercolorPaperPattern(ctx) {
  const size = 256;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  const rng = createRng(20260415);

  // 황목 수채화지(cold-press) 미세 요철 입자
  const img = octx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = (rng() - 0.5) * 28;
    const bright = n > 0;
    data[i] = bright ? 255 : 108;
    data[i + 1] = bright ? 252 : 96;
    data[i + 2] = bright ? 245 : 82;
    data[i + 3] = Math.min(22, Math.abs(n) * 0.95);
  }
  octx.putImageData(img, 0, 0);

  // 은은한 종이 결
  octx.lineWidth = 0.75;
  for (let i = 0; i < 80; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 5 + rng() * 14;
    const ang = rng() * Math.PI * 2;
    octx.strokeStyle =
      rng() > 0.5 ? 'rgba(255, 253, 246, 0.26)' : 'rgba(130, 114, 94, 0.07)';
    octx.beginPath();
    octx.moveTo(x, y);
    octx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    octx.stroke();
  }

  return ctx.createPattern(off, 'repeat');
}

function createWashTexture(ctx, seed, lightColor, darkColor) {
  const size = 128;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  const rng = createRng(seed);

  for (let i = 0; i < 28; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 10 + rng() * 26;
    const g = octx.createRadialGradient(x, y, 1, x, y, r);
    const col = rng() > 0.48 ? lightColor : darkColor;
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = g;
    octx.beginPath();
    octx.arc(x, y, r, 0, Math.PI * 2);
    octx.fill();
  }
  return ctx.createPattern(off, 'repeat');
}

const CERAMIC_SPECKLES = (() => {
  const rng = createRng(44109);
  const pts = [];
  for (let i = 0; i < 32; i++) {
    const ang = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 34;
    pts.push({
      x: Math.cos(ang) * r * 1.1,
      y: Math.sin(ang) * r * 0.72,
      size: 0.65 + rng() * 1.25,
      alpha: 0.12 + rng() * 0.2,
    });
  }
  return pts;
})();

// 프리즘 굴절 빛 방울(간유리 반응 시 퍼지는 작은 빛 조각)
const PRISM_SPARKS = (() => {
  const rng = createRng(88321);
  const colors = [
    'rgba(255, 242, 186, 0.92)',
    'rgba(168, 236, 238, 0.92)',
    'rgba(255, 212, 198, 0.86)',
    'rgba(255, 253, 244, 0.96)',
  ];
  const arr = [];
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + (rng() - 0.5) * 0.28;
    arr.push({
      angle,
      dist: 56 + rng() * 58,
      radius: 2.2 + rng() * 3.8,
      color: colors[i % colors.length],
    });
  }
  return arr;
})();

export function createWatercolorRenderer(ctx) {
  const paperPattern = createWatercolorPaperPattern(ctx);
  const linenWash = createWashTexture(
    ctx,
    7011,
    'rgba(255, 238, 224, 0.22)',
    'rgba(148, 76, 52, 0.14)'
  );
  const glassWash = createWashTexture(
    ctx,
    9022,
    'rgba(232, 254, 255, 0.28)',
    'rgba(62, 134, 144, 0.16)'
  );

  const paths = {
    linen: buildOrganicPath(PIECE_SHAPES.linen),
    ceramic: buildOrganicPath(PIECE_SHAPES.ceramic),
    glass: buildOrganicPath(PIECE_SHAPES.glass),
  };

  function drawSceneBackground(w, h) {
    const horizonY = getHorizonY(h);
    const sunPatch = getSunPatch(w, h);

    // 1. 상단 하늘 수채 워시 (따뜻한 오후의 옅은 하늘)
    const skyGrad = ctx.createLinearGradient(0, 0, w * 0.6, horizonY + 30);
    skyGrad.addColorStop(0, '#f4ebd9');
    skyGrad.addColorStop(0.45, '#e7eceb');
    skyGrad.addColorStop(1, '#dce3e0');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, horizonY + 34);

    // 부드러운 구름 번짐
    ctx.save();
    const cloud1 = ctx.createRadialGradient(w * 0.22, horizonY * 0.42, 8, w * 0.22, horizonY * 0.42, w * 0.22);
    cloud1.addColorStop(0, 'rgba(255, 252, 244, 0.72)');
    cloud1.addColorStop(1, 'rgba(255, 252, 244, 0)');
    ctx.fillStyle = cloud1;
    ctx.fillRect(0, 0, w, horizonY + 20);

    const cloud2 = ctx.createRadialGradient(w * 0.72, horizonY * 0.55, 10, w * 0.72, horizonY * 0.55, w * 0.26);
    cloud2.addColorStop(0, 'rgba(255, 249, 238, 0.52)');
    cloud2.addColorStop(1, 'rgba(255, 249, 238, 0)');
    ctx.fillStyle = cloud2;
    ctx.fillRect(0, 0, w, horizonY + 20);
    ctx.restore();

    // 2. 원경의 아주 옅은 두 겹 능선 (공간감·깊이 부여, 물리 벽 아님)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 18);
    ctx.bezierCurveTo(
      w * 0.22, horizonY - 26,
      w * 0.48, horizonY + 8,
      w * 0.74, horizonY - 18
    );
    ctx.bezierCurveTo(w * 0.88, horizonY - 28, w * 0.96, horizonY - 6, w, horizonY + 2);
    ctx.lineTo(w, horizonY + 40);
    ctx.lineTo(0, horizonY + 40);
    ctx.closePath();
    ctx.fillStyle = 'rgba(176, 186, 178, 0.36)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, horizonY + 24);
    ctx.bezierCurveTo(
      w * 0.18, horizonY - 6,
      w * 0.42, horizonY - 14,
      w * 0.66, horizonY + 6
    );
    ctx.bezierCurveTo(w * 0.84, horizonY + 18, w * 0.93, horizonY - 2, w, horizonY + 8);
    ctx.lineTo(w, horizonY + 48);
    ctx.lineTo(0, horizonY + 48);
    ctx.closePath();
    ctx.fillStyle = 'rgba(189, 186, 171, 0.42)';
    ctx.fill();
    ctx.restore();

    // 3. 열린 지면 (원근감을 주는 상단 부드러운 곡선 경계 + 앞쪽으로 따뜻해지는 수채 바탕)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 14);
    ctx.quadraticCurveTo(w * 0.5, horizonY - 10, w, horizonY + 16);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();

    const groundGrad = ctx.createLinearGradient(0, horizonY, w * 0.35, h);
    groundGrad.addColorStop(0, '#e3dfd3');
    groundGrad.addColorStop(0.28, '#ebe4d6');
    groundGrad.addColorStop(0.7, '#e6dccb');
    groundGrad.addColorStop(1, '#dbd0be');
    ctx.fillStyle = groundGrad;
    ctx.fill();

    // 지면 우측/가장자리의 서늘한 그늘 수채 워시 (햇빛 자리와 대비)
    const shadeGrad = ctx.createRadialGradient(
      w * 0.84, h * 0.66, 20,
      w * 0.82, h * 0.64, Math.max(w, h) * 0.52
    );
    shadeGrad.addColorStop(0, 'rgba(132, 142, 146, 0.20)');
    shadeGrad.addColorStop(0.6, 'rgba(142, 148, 148, 0.08)');
    shadeGrad.addColorStop(1, 'rgba(142, 148, 148, 0)');
    ctx.fillStyle = shadeGrad;
    ctx.fill();

    // 지면 원근감을 살짝 돕는 극히 연한 수채 붓자국/지표 결 (격자 아님)
    ctx.strokeStyle = 'rgba(134, 122, 106, 0.07)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 5; i++) {
      const y = horizonY + 48 + i * ((h - horizonY - 80) / 4.8);
      ctx.beginPath();
      ctx.moveTo(w * (0.08 + i * 0.02), y);
      ctx.quadraticCurveTo(w * 0.48, y + (i % 2 === 0 ? 6 : -5), w * (0.9 - i * 0.01), y + 4);
      ctx.stroke();
    }
    ctx.restore();

    // 4. 좌상단에서 비스듬히 내려앉는 햇빛 기둥과 지면의 햇빛 자리(Sun Patch)
    ctx.save();
    // 공중 사선 빛줄기 (은은한 공간감)
    const beamGrad = ctx.createLinearGradient(w * 0.1, 0, sunPatch.cx + 80, sunPatch.cy + 120);
    beamGrad.addColorStop(0, 'rgba(255, 249, 228, 0.34)');
    beamGrad.addColorStop(0.55, 'rgba(255, 247, 222, 0.14)');
    beamGrad.addColorStop(1, 'rgba(255, 247, 222, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.02, 0);
    ctx.lineTo(w * 0.36, 0);
    ctx.lineTo(sunPatch.cx + sunPatch.rx * 0.92, sunPatch.cy + sunPatch.ry * 0.4);
    ctx.lineTo(sunPatch.cx - sunPatch.rx * 0.85, sunPatch.cy + sunPatch.ry * 0.55);
    ctx.closePath();
    ctx.fill();

    // 지면에 고인 따뜻한 햇빛 자리 (수채 번짐 2겹)
    ctx.translate(sunPatch.cx, sunPatch.cy);
    ctx.rotate(sunPatch.angle);

    const outerSun = ctx.createRadialGradient(0, 0, sunPatch.ry * 0.15, 0, 0, sunPatch.rx * 1.08);
    outerSun.addColorStop(0, 'rgba(255, 250, 232, 0.84)');
    outerSun.addColorStop(0.58, 'rgba(255, 244, 212, 0.48)');
    outerSun.addColorStop(0.88, 'rgba(250, 234, 198, 0.14)');
    outerSun.addColorStop(1, 'rgba(250, 234, 198, 0)');

    ctx.save();
    ctx.scale(1, sunPatch.ry / sunPatch.rx);
    ctx.fillStyle = outerSun;
    ctx.beginPath();
    ctx.arc(0, 0, sunPatch.rx * 1.08, 0, Math.PI * 2);
    ctx.fill();

    // 햇빛 가장자리의 아주 옅은 수채화 물감 경계선
    ctx.strokeStyle = 'rgba(232, 206, 158, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, sunPatch.rx * 0.86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // 5. 전체 수채화지 질감 오버레이
    if (paperPattern) {
      ctx.save();
      ctx.fillStyle = paperPattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  function drawPiece(piece, options) {
    const {
      isSelected,
      liftAmount,
      depthScale,
      sunlit,
      responsePulse,
      settleBounce,
    } = options;

    const path = paths[piece.id];
    const meta = PIECE_META[piece.id];
    const totalElevation = meta.elevationBase + liftAmount;

    // 3/4 시점 지면 투영 그림자 (햇빛 안에서는 조금 더 선명하고 길게)
    const shadowDx = totalElevation * (1.45 + sunlit * 0.35);
    const shadowDy = totalElevation * (1.35 + sunlit * 0.2);

    // 놓을 때의 미세한 물리 안착감(settleBounce: 0~1)
    const settleScaleX = 1 + settleBounce * 0.045;
    const settleScaleY = 1 - settleBounce * 0.04;
    const scaleX = depthScale * (1 + liftAmount * 0.0022) * settleScaleX;
    const scaleY = depthScale * (1 + liftAmount * 0.0022) * settleScaleY;

    ctx.save();
    ctx.translate(piece.x, piece.y - liftAmount * 0.7);
    ctx.rotate(piece.rotation);
    ctx.scale(scaleX, scaleY);

    // --- A. 간유리 전용 추가 반응 (추가 반응: 있음 일 때만, 체감 확실한 프리즘 수채 빛 파동) ---
    if (piece.id === 'glass' && responsePulse > 0 && responsePulse < 1) {
      const easeOut = 1 - Math.pow(1 - responsePulse, 3);
      const fade = Math.sin(Math.PI * Math.pow(responsePulse, 0.72));
      // 햇빛 자리 안쪽에 놓이면 훨씬 환하고 넓게 번짐!
      const boost = 1 + sunlit * 0.65;

      ctx.save();
      // 1) 지면에 퍼지는 수채 프리즘 광채
      ctx.translate(shadowDx * 0.7 + easeOut * 10, shadowDy * 0.7 + easeOut * 8);
      const poolR = (78 + easeOut * 54) * boost;
      const bloomGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, poolR);
      bloomGrad.addColorStop(0, `rgba(255, 252, 232, ${Math.min(0.85, 0.56 * fade * boost)})`);
      bloomGrad.addColorStop(0.38, `rgba(148, 224, 228, ${Math.min(0.75, 0.44 * fade * boost)})`);
      bloomGrad.addColorStop(0.7, `rgba(246, 206, 178, ${Math.min(0.45, 0.24 * fade * boost)})`);
      bloomGrad.addColorStop(1, 'rgba(148, 224, 228, 0)');
      ctx.fillStyle = bloomGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, poolR, poolR * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2) 동심원 수채 빛 파동 2겹
      const ring1 = (54 + easeOut * 66) * boost;
      ctx.strokeStyle = `rgba(255, 250, 234, ${Math.min(0.85, 0.68 * fade)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, ring1, ring1 * 0.64, 0, 0, Math.PI * 2);
      ctx.stroke();

      const ring2 = (42 + easeOut * 92) * boost;
      ctx.strokeStyle = `rgba(116, 198, 206, ${Math.min(0.72, 0.48 * fade * boost)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, ring2, ring2 * 0.64, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 3) 흩어지는 작은 프리즘 빛 방울 (햇빛 안에서 더욱 또렷)
      for (const sp of PRISM_SPARKS) {
        const d = sp.dist * (0.45 + easeOut * 0.85) * boost;
        const sx = Math.cos(sp.angle) * d;
        const sy = Math.sin(sp.angle) * d * 0.64;
        ctx.globalAlpha = Math.min(1, fade * (0.65 + sunlit * 0.45));
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sx, sy, sp.radius * (1 - easeOut * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // --- B. 지면 접지 그림자 (수채화 인디고-세피아 톤) ---
    if (piece.id === 'linen') {
      ctx.save();
      ctx.shadowColor = `rgba(82, 66, 54, ${0.18 + sunlit * 0.06 - liftAmount * 0.005})`;
      ctx.shadowBlur = 5 + totalElevation * 1.6;
      ctx.shadowOffsetX = shadowDx * 0.7;
      ctx.shadowOffsetY = shadowDy * 0.75;
      ctx.fillStyle = '#cf8c6e';
      ctx.fill(path);
      ctx.restore();
    } else if (piece.id === 'ceramic') {
      // 넓은 수채 투영 그림자 + 좁은 접지 그림자
      ctx.save();
      ctx.shadowColor = `rgba(68, 72, 78, ${0.22 + sunlit * 0.08 - liftAmount * 0.006})`;
      ctx.shadowBlur = 9 + totalElevation * 1.9;
      ctx.shadowOffsetX = shadowDx * 1.15;
      ctx.shadowOffsetY = shadowDy * 1.15;
      ctx.fillStyle = '#d6d5cc';
      ctx.fill(path);
      ctx.restore();

      ctx.save();
      ctx.shadowColor = `rgba(52, 48, 44, ${Math.max(0.06, 0.26 - liftAmount * 0.016)})`;
      ctx.shadowBlur = 3 + liftAmount * 0.6;
      ctx.shadowOffsetX = 1.5;
      ctx.shadowOffsetY = 2.6;
      ctx.fillStyle = '#d6d5cc';
      ctx.fill(path);
      ctx.restore();
    } else if (piece.id === 'glass') {
      // 간유리: 햇빛이 투과한 맑은 청록 수채 그림자 (햇빛 안쪽이면 내부에 밝은 투과광 점!)
      ctx.save();
      ctx.shadowColor = `rgba(66, 126, 134, ${0.26 + sunlit * 0.1 - liftAmount * 0.006})`;
      ctx.shadowBlur = 8 + totalElevation * 1.8;
      ctx.shadowOffsetX = shadowDx * 1.1;
      ctx.shadowOffsetY = shadowDy * 1.1;
      ctx.fillStyle = 'rgba(118, 184, 190, 0.26)';
      ctx.fill(path);
      ctx.restore();

      // 햇빛 영역 안에 놓여 있을 때 정적 상태에서도 은은하게 맺히는 투과 빛 얼룩
      if (sunlit > 0.15) {
        ctx.save();
        ctx.translate(shadowDx * 0.9, shadowDy * 0.9);
        const caustic = ctx.createRadialGradient(0, 0, 4, 0, 0, 44);
        caustic.addColorStop(0, `rgba(255, 252, 232, ${0.42 * sunlit})`);
        caustic.addColorStop(0.55, `rgba(164, 224, 228, ${0.24 * sunlit})`);
        caustic.addColorStop(1, 'rgba(164, 224, 228, 0)');
        ctx.fillStyle = caustic;
        ctx.beginPath();
        ctx.ellipse(0, 0, 44, 28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // --- C. 수채화 본체 채색 ---
    ctx.save();
    ctx.clip(path);

    if (piece.id === 'linen') {
      const grad = ctx.createLinearGradient(-105, -45, 105, 45);
      grad.addColorStop(0, sunlit > 0.3 ? '#eba988' : '#df9f7f');
      grad.addColorStop(0.55, '#d59071');
      grad.addColorStop(1, '#c37b5d');
      ctx.fillStyle = grad;
      ctx.fillRect(-125, -65, 250, 130);

      if (linenWash) {
        ctx.fillStyle = linenWash;
        ctx.fillRect(-125, -65, 250, 130);
      }

      // 수채 물감 번짐 가장자리(wet edge)
      ctx.strokeStyle = 'rgba(148, 74, 48, 0.24)';
      ctx.lineWidth = 4.5;
      ctx.stroke(path);

      // 미세한 손바느질/직조 선
      ctx.strokeStyle = 'rgba(255, 245, 234, 0.25)';
      ctx.lineWidth = 0.8;
      for (let y = -32; y <= 32; y += 11) {
        ctx.beginPath();
        ctx.moveTo(-98, y);
        ctx.quadraticCurveTo(0, y + 2, 98, y - 1);
        ctx.stroke();
      }
    } else if (piece.id === 'ceramic') {
      // 그림책 수채화 도자기/강돌 (따뜻한 백자빛 + 서늘한 그림자면)
      const grad = ctx.createRadialGradient(-16, -16, 4, 6, 8, 62);
      grad.addColorStop(0, sunlit > 0.3 ? '#fffdf5' : '#f4f2ea');
      grad.addColorStop(0.45, '#e2e1d7');
      grad.addColorStop(0.82, '#c8cabf');
      grad.addColorStop(1, '#aeb3aa');
      ctx.fillStyle = grad;
      ctx.fillRect(-68, -52, 136, 104);

      for (const sp of CERAMIC_SPECKLES) {
        ctx.fillStyle = `rgba(92, 84, 72, ${sp.alpha})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // 과슈(불투명 흰색) 손붓 하이라이트
      ctx.fillStyle = `rgba(255, 253, 246, ${0.52 + sunlit * 0.2})`;
      ctx.beginPath();
      ctx.ellipse(-18, -14, 14, 6.5, -0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (piece.id === 'glass') {
      // 반투명 수채 간유리 (아래 조각과 지면이 맑게 비침)
      const grad = ctx.createLinearGradient(-60, -36, 60, 36);
      grad.addColorStop(0, `rgba(202, 240, 242, ${0.64 + sunlit * 0.08})`);
      grad.addColorStop(0.5, 'rgba(132, 196, 202, 0.48)');
      grad.addColorStop(1, 'rgba(92, 162, 170, 0.56)');
      ctx.fillStyle = grad;
      ctx.fillRect(-75, -52, 150, 104);

      if (glassWash) {
        ctx.fillStyle = glassWash;
        ctx.fillRect(-75, -52, 150, 104);
      }

      // 간유리 안쪽 사선 과슈 빛결
      ctx.fillStyle = `rgba(255, 255, 250, ${0.46 + sunlit * 0.24})`;
      ctx.beginPath();
      ctx.ellipse(-20, -13, 18, 6, -0.32, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // --- D. 그림책풍 연필·잉크 손윤곽선 (균일한 벡터선 대신 따뜻한 이중 선) ---
    if (piece.id === 'linen') {
      ctx.strokeStyle = 'rgba(132, 74, 52, 0.42)';
      ctx.lineWidth = 1.25;
      ctx.stroke(path);
    } else if (piece.id === 'ceramic') {
      ctx.strokeStyle = 'rgba(96, 92, 82, 0.42)';
      ctx.lineWidth = 1.25;
      ctx.stroke(path);
    } else if (piece.id === 'glass') {
      ctx.strokeStyle = 'rgba(250, 254, 254, 0.82)';
      ctx.lineWidth = 1.9;
      ctx.stroke(path);
      ctx.strokeStyle = 'rgba(66, 126, 134, 0.44)';
      ctx.lineWidth = 1.0;
      ctx.stroke(path);
    }

    // --- E. 선택 상태 표시 ---
    if (isSelected) {
      ctx.save();
      ctx.scale(1.06, 1.08);
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = 'rgba(68, 114, 118, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.stroke(path);
      ctx.restore();
    }

    ctx.restore();
  }

  return {
    paths,
    drawSceneBackground,
    drawPiece,
  };
}
