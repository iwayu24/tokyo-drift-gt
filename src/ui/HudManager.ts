import {
  BoostPad,
  CarTelemetry,
  JumpRamp,
  PAINT_PRESETS,
  PoliceState,
  RealRoadSegment,
  StageId,
  TrafficBox,
  VehicleId,
} from '../types';
import { STAGES } from '../geo/GeoCoords';
import { VEHICLE_SPECS } from '../vehicle/ExtraVehicles';

export class HudManager {
  private titleOverlay = document.getElementById('title-overlay')!;
  private hudRoot = document.getElementById('hud')!;
  private areaNameEl = document.getElementById('hud-area-name')!;
  private plateauBadgeEl = document.getElementById('hud-plateau-badge')!;
  private coordsEl = document.getElementById('hud-coords')!;
  private totalDriftEl = document.getElementById('hud-total-drift')!;
  private bestDriftEl = document.getElementById('hud-best-drift')!;
  private topSpeedEl = document.getElementById('hud-top-speed')!;
  private distanceEl = document.getElementById('hud-distance')!;
  private stageLoadingEl = document.getElementById('stage-loading')!;

  private driftBanner = document.getElementById('drift-banner')!;
  private driftScoreEl = document.getElementById('drift-score')!;
  private driftMultEl = document.getElementById('drift-mult')!;
  private driftAngleEl = document.getElementById('drift-angle')!;
  private driftBarFill = document.getElementById('drift-bar-fill')!;
  private driftToast = document.getElementById('drift-toast')!;
  private toastTimeout: number | undefined;

  private btnWeather = document.getElementById('btn-weather')!;
  private btnDriver = document.getElementById('btn-driver')!;
  private btnCamera = document.getElementById('btn-camera')!;
  private btnPaint = document.getElementById('btn-paint')!;
  private paintSwatch = document.getElementById('paint-swatch')!;
  private btnVehicle = document.getElementById('btn-vehicle')!;
  private btnLights = document.getElementById('btn-lights')!;
  private btnSound = document.getElementById('btn-sound')!;
  private btnPolice = document.getElementById('btn-police')!;
  private tankReticle = document.getElementById('tank-reticle')!;
  private tankAmmoLabel = document.getElementById('tank-ammo-label')!;
  private tankReloadFill = document.getElementById('tank-reload-fill')!;
  private touchFireBtn = document.getElementById('touch-fire')!;
  private vehicleChips = document.querySelectorAll<HTMLButtonElement>('.vehicle-chip');
  private speedVignette = document.getElementById('speed-vignette')!;
  private policeVignette = document.getElementById('police-vignette')!;
  private policeHud = document.getElementById('police-hud')!;
  private policeStatusEl = document.getElementById('police-status')!;
  private policeStarsEl = document.getElementById('police-stars')!;
  private policeHeatLabelEl = document.getElementById('police-heat-label')!;
  private policeUnitsEl = document.getElementById('police-units')!;
  private policeTakedownsEl = document.getElementById('police-takedowns')!;
  private policeBountyEl = document.getElementById('police-bounty')!;
  private policeBarWrap = document.getElementById('police-bar-wrap')!;
  private policeBarLabel = document.getElementById('police-bar-label')!;
  private policeBarFill = document.getElementById('police-bar-fill')!;
  private chaseToast = document.getElementById('chase-toast')!;
  private chaseToastTimeout: number | undefined;
  private bustedAlert = document.getElementById('busted-alert')!;
  private chaseModal = document.getElementById('chase-modal')!;
  private modalTimeEl = document.getElementById('modal-time')!;
  private modalTakedownsEl = document.getElementById('modal-takedowns')!;
  private modalHeatEl = document.getElementById('modal-heat')!;
  private modalBountyEl = document.getElementById('modal-bounty')!;
  private spotButtons = document.querySelectorAll<HTMLButtonElement>('.spot-pill');
  private titleStageCards = document.querySelectorAll<HTMLButtonElement>('.title-stage-card');

  private tachoCanvas = document.getElementById('tacho-canvas') as HTMLCanvasElement;
  private tachoCtx = this.tachoCanvas.getContext('2d')!;
  private miniCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  private miniCtx = this.miniCanvas.getContext('2d')!;

  private roadSegments: RealRoadSegment[] = [];
  private boostPads: BoostPad[] = [];
  private jumpRamps: JumpRamp[] = [];
  private activeStageId: StageId = 'tokyo';

  constructor(actions: {
    onDrive: (stageId?: StageId) => void;
    onDrivePolice: () => void;
    onWeather: () => void;
    onDriverView: () => void;
    onCamera: () => void;
    onPaint: () => void;
    onCycleVehicle: () => void;
    onSelectVehicle: (id: VehicleId) => void;
    onLights: () => void;
    onSound: () => void;
    onTogglePolice: () => void;
    onRetryChase: () => void;
    onExitChase: () => void;
    onReset: () => void;
    onSwitchStage: (stageId: StageId) => void;
  }) {
    const blurActive = () => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    };
    const bindNoFocus = (el: Element, handler: () => void) => {
      el.addEventListener('mousedown', (e) => e.preventDefault());
      el.addEventListener('click', () => {
        blurActive();
        handler();
      });
    };

    bindNoFocus(document.getElementById('btn-drive')!, () => actions.onDrive());
    bindNoFocus(document.getElementById('btn-drive-police')!, actions.onDrivePolice);
    bindNoFocus(this.btnWeather, actions.onWeather);
    bindNoFocus(this.btnDriver, actions.onDriverView);
    bindNoFocus(this.btnCamera, actions.onCamera);
    bindNoFocus(this.btnPaint, actions.onPaint);
    bindNoFocus(this.btnVehicle, actions.onCycleVehicle);
    bindNoFocus(this.btnLights, actions.onLights);
    bindNoFocus(this.btnSound, actions.onSound);
    bindNoFocus(this.btnPolice, actions.onTogglePolice);
    bindNoFocus(document.getElementById('btn-chase-retry')!, actions.onRetryChase);
    bindNoFocus(document.getElementById('btn-chase-freeroam')!, actions.onExitChase);
    bindNoFocus(document.getElementById('btn-reset')!, actions.onReset);

    this.vehicleChips.forEach((btn) => {
      bindNoFocus(btn, () => {
        const vid = btn.dataset.vehicle as VehicleId | undefined;
        if (vid) actions.onSelectVehicle(vid);
      });
    });

    this.spotButtons.forEach((btn) => {
      bindNoFocus(btn, () => {
        const stage = btn.dataset.stage as StageId | undefined;
        if (stage) actions.onSwitchStage(stage);
      });
    });

    this.titleStageCards.forEach((btn) => {
      bindNoFocus(btn, () => {
        const stage = btn.dataset.stage as StageId | undefined;
        if (stage) actions.onDrive(stage);
      });
    });
  }

  public setRoadNetwork(segments: RealRoadSegment[]): void {
    this.roadSegments = segments;
  }

  public setTrackGimmicks(boostPads: BoostPad[], jumpRamps: JumpRamp[]): void {
    this.boostPads = boostPads;
    this.jumpRamps = jumpRamps;
  }

  public setActiveStage(stageId: StageId): void {
    this.activeStageId = stageId;
    const st = STAGES[stageId];
    this.areaNameEl.textContent = st.label;
    this.spotButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.stage === stageId);
    });
    this.titleStageCards.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.stage === stageId);
    });
  }

  public setLoading(visible: boolean, label?: string): void {
    if (visible && label) {
      this.stageLoadingEl.textContent = `${label} — 地形・実道路データ読込中...`;
    }
    this.stageLoadingEl.classList.toggle('show', visible);
  }

  public showGameplayHud(): void {
    this.titleOverlay.classList.add('hidden');
    this.hudRoot.classList.remove('hidden');
  }

  public setWeatherLabel(label: string): void {
    this.btnWeather.querySelector('.pill-label')!.textContent = label;
  }

  public setCameraLabel(label: string): void {
    this.btnCamera.querySelector('.pill-label')!.textContent = label;
    this.btnDriver.classList.toggle('active', label === 'COCKPIT');
  }

  public setPaintPreset(idx: number): void {
    const preset = PAINT_PRESETS[idx];
    this.paintSwatch.style.background = preset.css;
    this.btnPaint.querySelector('.pill-label')!.textContent = preset.name;
  }

  public setActiveVehicle(id: VehicleId): void {
    const spec = VEHICLE_SPECS[id];
    this.btnVehicle.querySelector('.pill-label')!.textContent = spec.shortLabel;
    this.btnVehicle.classList.toggle('vehicle-btn-tank', id === 'tank');
    this.vehicleChips.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.vehicle === id);
    });
    this.tankReticle.classList.toggle('hidden', id !== 'tank');
    this.touchFireBtn.classList.toggle('hidden', id !== 'tank');
  }

  public setLightsState(on: boolean): void {
    this.btnLights.classList.toggle('active', on);
    this.btnLights.querySelector('.pill-label')!.textContent = on ? 'LIGHTS ON' : 'LIGHTS OFF';
  }

  public setSoundState(on: boolean): void {
    this.btnSound.classList.toggle('active', on);
    this.btnSound.querySelector('.pill-label')!.textContent = on ? 'AUDIO' : 'MUTED';
  }

  public setPoliceEnabled(enabled: boolean): void {
    this.btnPolice.classList.toggle('police-btn-active', enabled);
    this.btnPolice.querySelector('.pill-label')!.textContent = enabled ? 'CHASE ON' : 'POLICE';
    if (!enabled) {
      this.policeHud.classList.add('hidden');
      this.policeVignette.classList.remove('active', 'danger');
      this.bustedAlert.classList.remove('show');
      this.chaseModal.classList.remove('show');
    }
  }

  public showChaseToast(
    text: string,
    variant: 'takedown' | 'escape' | 'heat' | 'stunt' = 'takedown'
  ): void {
    this.chaseToast.textContent = text;
    this.chaseToast.className = `chase-toast show ${variant}`;
    if (this.chaseToastTimeout !== undefined) window.clearTimeout(this.chaseToastTimeout);
    this.chaseToastTimeout = window.setTimeout(() => {
      this.chaseToast.classList.remove('show');
    }, 2000);
  }

  public hideChaseModal(): void {
    this.chaseModal.classList.remove('show');
  }

  public showBankedToast(points: number): void {
    this.driftToast.textContent = `BANKED +${points.toLocaleString()}`;
    this.driftToast.classList.add('show');
    if (this.toastTimeout !== undefined) window.clearTimeout(this.toastTimeout);
    this.toastTimeout = window.setTimeout(() => {
      this.driftToast.classList.remove('show');
    }, 1500);
  }

  public update(t: CarTelemetry, traffic: TrafficBox[], police?: PoliceState): void {
    const st = STAGES[this.activeStageId];
    this.plateauBadgeEl.textContent = st.badgeText;
    this.coordsEl.textContent = `${t.lat.toFixed(4)}°N ${t.lon.toFixed(4)}°E • ${t.altitudeM.toFixed(1)}m`;

    this.totalDriftEl.textContent = t.totalDriftScore.toLocaleString();
    this.bestDriftEl.textContent = t.bestDriftCombo.toLocaleString();
    this.topSpeedEl.innerHTML = `${t.topSpeedKmh} <small>km/h</small>`;
    this.distanceEl.innerHTML = `${t.distanceKm.toFixed(2)} <small>km</small>`;

    const vigOpacity = t.speedKmh > 320 ? Math.min(0.75, ((t.speedKmh - 320) / 190) * 0.75) : 0;
    this.speedVignette.style.opacity = vigOpacity.toFixed(2);

    if (t.driftScore > 5) {
      this.driftBanner.classList.add('active');
      this.driftScoreEl.textContent = `+${t.driftScore.toLocaleString()}`;
      this.driftMultEl.textContent = `x${t.driftMultiplier}`;
      this.driftAngleEl.textContent = `${Math.round(t.driftAngleDeg)}°`;
      this.driftBarFill.style.width = `${Math.min(100, (t.driftAngleDeg / 60) * 100)}%`;
    } else {
      this.driftBanner.classList.remove('active');
    }

    if (police && police.enabled) {
      this.policeHud.classList.remove('hidden');
      this.policeHud.classList.remove('pursuit', 'evading', 'danger', 'standby');

      const inDanger = police.bustedProgress > 0.08 && police.status === 'pursuit';
      if (inDanger) {
        this.policeHud.classList.add('danger');
      } else if (police.status === 'evading' || police.status === 'escaped') {
        this.policeHud.classList.add('evading');
      } else if (police.status === 'standby') {
        this.policeHud.classList.add('standby');
      } else {
        this.policeHud.classList.add('pursuit');
      }

      this.policeStatusEl.textContent = police.status.toUpperCase();
      this.policeStarsEl.textContent =
        '★'.repeat(police.heatLevel) + '☆'.repeat(5 - police.heatLevel);
      this.policeHeatLabelEl.textContent = `HEAT ${police.heatLevel}`;
      this.policeUnitsEl.textContent = String(police.activeUnits);
      this.policeTakedownsEl.textContent = String(police.takedowns);
      this.policeBountyEl.textContent = `$${police.bounty.toLocaleString()}`;

      if (inDanger) {
        this.policeBarWrap.classList.remove('hidden');
        this.policeBarLabel.textContent = 'BUSTED RISK';
        this.policeBarFill.style.width = `${Math.round(police.bustedProgress * 100)}%`;
      } else if (police.status === 'evading') {
        this.policeBarWrap.classList.remove('hidden');
        this.policeBarLabel.textContent = 'EVASION';
        this.policeBarFill.style.width = `${Math.round(police.evadeProgress * 100)}%`;
      } else {
        this.policeBarWrap.classList.add('hidden');
      }

      const showSirenVignette =
        police.status === 'pursuit' && police.activeUnits > 0 && police.closestDist < 65;
      this.policeVignette.classList.toggle('danger', inDanger);
      this.policeVignette.classList.toggle('active', showSirenVignette && !inDanger);
      this.bustedAlert.classList.toggle('show', inDanger);

      if (police.status === 'busted') {
        this.modalTimeEl.textContent = `${Math.round(police.chaseTimeSec)}s`;
        this.modalTakedownsEl.textContent = String(police.takedowns);
        this.modalHeatEl.textContent = `★${police.heatLevel}`;
        this.modalBountyEl.textContent = `$${police.bounty.toLocaleString()}`;
        this.chaseModal.classList.add('show');
      } else {
        this.chaseModal.classList.remove('show');
      }
    } else {
      this.policeHud.classList.add('hidden');
      this.policeVignette.classList.remove('active', 'danger');
      this.bustedAlert.classList.remove('show');
      this.chaseModal.classList.remove('show');
    }

    if (t.vehicleId === 'tank') {
      const readyFrac = 1 - Math.max(0, Math.min(1, t.cannonCooldown));
      this.tankReloadFill.style.width = `${Math.round(readyFrac * 100)}%`;
      this.tankAmmoLabel.textContent =
        t.cannonCooldown <= 0.02
          ? '120mm READY [F / CLICK] • Q/E TURRET'
          : '120mm RELOADING...';
    }

    this.drawTachometer(t);
    this.drawMinimap(t, traffic, police);
  }

  private drawTachometer(t: CarTelemetry): void {
    const ctx = this.tachoCtx;
    const w = this.tachoCanvas.width;
    const h = this.tachoCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.56;
    const cy = h * 0.55;
    const r = 84;
    const startA = Math.PI * 0.78;
    const endA = Math.PI * 2.15;
    const span = endA - startA;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r + 14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8, 13, 26, 0.64)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, endA);
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
    ctx.stroke();

    const redStart = startA + span * 0.84;
    ctx.beginPath();
    ctx.arc(cx, cy, r, redStart, endA);
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(255, 48, 82, 0.35)';
    ctx.stroke();

    const rpmFrac = Math.min(1, Math.max(0.02, t.rpm / t.maxRpm));
    const curEnd = startA + span * rpmFrac;
    const grad = ctx.createLinearGradient(cx - r, cy + r, cx + r, cy - r);
    grad.addColorStop(0, '#36d1ff');
    grad.addColorStop(0.68, '#ff9c38');
    grad.addColorStop(1, '#ff2a5f');

    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, curEnd);
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.strokeStyle = grad;
    ctx.stroke();

    ctx.font = '600 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 9; i++) {
      const a = startA + (i / 9) * span;
      const inner = r - 15;
      const outer = r - 8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
      ctx.lineWidth = 2;
      ctx.strokeStyle = i >= 8 ? '#ff4466' : 'rgba(220,235,255,0.6)';
      ctx.stroke();

      const tx = cx + Math.cos(a) * (r - 25);
      const ty = cy + Math.sin(a) * (r - 25);
      ctx.fillStyle = i >= 8 ? '#ff5577' : 'rgba(210,225,250,0.68)';
      ctx.fillText(String(i), tx, ty);
    }

    const speedRounded = Math.round(t.speedKmh);
    if (speedRounded >= 450) {
      ctx.shadowColor = '#ff2e63';
      ctx.shadowBlur = 20;
      ctx.fillStyle = '#ff6b96';
    } else if (speedRounded >= 350) {
      ctx.shadowColor = '#ff9c38';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#ffcf5c';
    } else if (speedRounded >= 250) {
      ctx.shadowColor = '#36d1ff';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#8ef5ff';
    } else {
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
    }
    ctx.font = '800 38px ui-monospace, Menlo, monospace';
    ctx.fillText(String(speedRounded), cx, cy - 6);
    ctx.shadowBlur = 0;

    ctx.fillStyle = 'rgba(180, 205, 245, 0.72)';
    ctx.font = '700 10px sans-serif';
    ctx.fillText('KM/H', cx, cy + 19);

    const gearText = t.gear === 0 ? 'R' : String(t.gear);
    ctx.fillStyle = t.gear === 0 ? '#ff6b5a' : '#5ce1e6';
    ctx.font = '800 18px ui-monospace, monospace';
    ctx.fillText(`G${gearText}`, cx, cy + 44);

    const barW = 92;
    const barH = 6;
    const bx = cx - barW / 2;
    const by = cy + 62;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = t.isBoosting ? '#42f5ff' : '#2ea8ff';
    ctx.fillRect(bx, by, barW * t.boost, barH);

    ctx.fillStyle = t.isBoosting ? '#74f9ff' : 'rgba(180,210,245,0.65)';
    ctx.font = '700 9px ui-monospace, monospace';
    ctx.fillText(t.isBoosting ? 'NITRO ACTIVE' : 'N2O BOOST', cx, by + 15);
    ctx.restore();
  }

  private drawMinimap(t: CarTelemetry, traffic: TrafficBox[], police?: PoliceState): void {
    const ctx = this.miniCtx;
    const size = this.miniCanvas.width;
    const half = size * 0.5;
    const scale = 0.24;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#09101c';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(t.heading - Math.PI);
    ctx.translate(-t.x * scale, -t.z * scale);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const pass of [false, true]) {
      ctx.strokeStyle = pass ? 'rgba(110, 228, 240, 0.56)' : 'rgba(130, 160, 205, 0.22)';
      for (const seg of this.roadSegments) {
        if (seg.isMajor !== pass) continue;
        const p0 = seg.points[0];
        if (Math.abs(p0.x - t.x) > 580 && Math.abs(p0.z - t.z) > 580) continue;

        ctx.lineWidth = Math.max(1.2, seg.width * scale * 0.68);
        ctx.beginPath();
        ctx.moveTo(p0.x * scale, p0.z * scale);
        for (let i = 1; i < seg.points.length; i++) {
          ctx.lineTo(seg.points[i].x * scale, seg.points[i].z * scale);
        }
        ctx.stroke();
      }
    }

    // Boost Pads (cyan dots) & Jump Ramps (orange markers)
    ctx.fillStyle = '#36f5ff';
    for (const p of this.boostPads) {
      ctx.beginPath();
      ctx.arc(p.x * scale, p.z * scale, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ff8a2c';
    for (const r of this.jumpRamps) {
      ctx.fillRect(r.x * scale - 2.4, r.z * scale - 2.4, 4.8, 4.8);
    }

    ctx.fillStyle = '#ffcf5c';
    for (const v of traffic) {
      ctx.beginPath();
      ctx.arc(v.x * scale, v.z * scale, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    if (police && police.enabled) {
      const flashRed = Math.floor(performance.now() / 160) % 2 === 0;
      for (const u of police.units) {
        if (u.crashed) continue;
        const px = u.x * scale;
        const pz = u.z * scale;
        ctx.beginPath();
        ctx.arc(px, pz, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = flashRed ? 'rgba(255, 36, 72, 0.36)' : 'rgba(38, 140, 255, 0.36)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(px, pz, 3.1, 0, Math.PI * 2);
        ctx.fillStyle = flashRed ? '#ff2448' : '#268cff';
        ctx.fill();
      }
    }

    ctx.restore();

    ctx.save();
    ctx.translate(half, half);
    ctx.fillStyle = '#ff3e6c';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
