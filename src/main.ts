import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import './style.css';
import { InputState, PAINT_PRESETS, StageId, VehicleId } from './types';
import { STAGES } from './geo/GeoCoords';
import { ProceduralTextures } from './textures/ProceduralTextures';
import { GameTerrainWorld } from './world/GameTerrainWorld';
import { GinzaFurniture } from './world/GinzaFurniture';
import { shouldReflectWetStreet, WetStreetReflection } from './world/WetStreetReflection';
import { WeatherSystem } from './world/WeatherSystem';
import { TrafficManager } from './world/TrafficManager';
import { PoliceManager } from './world/PoliceManager';
import { CarModel } from './vehicle/CarModel';
import { CarPhysics } from './vehicle/CarPhysics';
import { EffectsManager } from './vehicle/EffectsManager';
import { WeaponSystem } from './vehicle/WeaponSystem';
import { VEHICLE_ORDER, VEHICLE_SPECS } from './vehicle/ExtraVehicles';
import { CameraController } from './camera/CameraController';
import { SoundEngine } from './audio/SoundEngine';
import { HudManager } from './ui/HudManager';
import { PersonalBests } from './PersonalBests';
import { RecordsDialog } from './ui/RecordsDialog';
import { getGraphicsSettings, isGraphicsQuality, loadGraphicsQuality, saveGraphicsQuality } from './render/GraphicsQuality';

function bootstrap(): void {
  const container = document.getElementById('app')!;

  // 1. WebGL Renderer
  const renderer = new THREE.WebGLRenderer({
    antialias: false, // The scene renders off-screen; SMAA runs after the final composite.
    powerPreference: 'high-performance',
  });
  let graphicsQuality = loadGraphicsQuality(matchMedia('(pointer: coarse)').matches ? 'performance' : 'high');
  const graphicsSettings = () => getGraphicsSettings(
    graphicsQuality, innerWidth, innerHeight, devicePixelRatio, renderer.capabilities.maxTextureSize,
  );
  renderer.setPixelRatio(graphicsSettings().pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    58,
    window.innerWidth / window.innerHeight,
    0.15,
    2600
  );

  // 2. Post-Processing Pipeline
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.36,
    0.42,
    0.82
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);
  const smaaPass = new SMAAPass(innerWidth, innerHeight);
  composer.addPass(smaaPass);

  // 3. Shared Subsystems & Initial Detailed Game Stage (Tokyo)
  const textures = new ProceduralTextures(renderer);
  const weather = new WeatherSystem(scene, renderer, bloomPass, textures);
  const qualityControls = document.querySelectorAll<HTMLSelectElement>('[data-graphics-quality]');
  const resizeGraphics = () => {
    const { pixelRatio, shadowSize, antialias } = graphicsSettings();
    const w = innerWidth;
    const h = innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // Resize both targets with the same effective scale. Bloom sizes itself.
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
    smaaPass.enabled = antialias;
    weather.setShadowQuality(shadowSize);
  };
  qualityControls.forEach((control) => {
    control.value = graphicsQuality;
    control.addEventListener('change', () => {
      if (!isGraphicsQuality(control.value)) return;
      graphicsQuality = control.value;
      saveGraphicsQuality(graphicsQuality);
      qualityControls.forEach((other) => { other.value = graphicsQuality; });
      resizeGraphics();
    });
  });
  resizeGraphics();


  let currentStageId: StageId = 'tokyo';
  let world = new GameTerrainWorld(scene, textures, currentStageId);
  const ginzaFurniture = new GinzaFurniture(scene);
  let wetReflection: WetStreetReflection | null = null;
  const reduceEffects = matchMedia('(prefers-reduced-motion: reduce)');
  const getElev = (x: number, z: number) => world.getMeshHeightAt(x, z);

  weather.bindWorldMaterials(
    world.getTerrainMaterials(),
    world.getRoadMaterials(),
    world.getNightEmissiveMaterials()
  );

  const effects = new EffectsManager(scene, textures);
  const sound = new SoundEngine();
  const camCtrl = new CameraController(camera);

  const traffic = new TrafficManager(scene, getElev, {
    onCrashBounce: (x, y, z, intensity) => effects.spawnSparks(x, y, z, intensity),
    onCrashedSmoke: (x, y, z) => effects.spawnDarkSmoke(x, y, z),
  });
  traffic.setRoads(world.roadSegments, 32, world.spawn);

  // 4. Player Vehicle, Physics & 120mm Weapons
  let paintIndex = 0;
  let currentVehicleId: VehicleId = 'ferrari';
  const records = new PersonalBests();
  let recordEligible = true;
  const canSetRecords = () =>
    isPlaying && recordEligible && currentVehicleId !== 'tank' && !police.isEnabled();
  const carModel = new CarModel(textures, PAINT_PRESETS[paintIndex].hex);
  scene.add(carModel.root);

  let hud: HudManager;
  let police: PoliceManager;
  let hitStopTimer = 0;
  let latestTelemetry: ReturnType<CarPhysics['step']>;

  const weapons = new WeaponSystem(scene, {
    onExplosion: (ev) => {
      effects.spawnCrashExplosion(ev.x, ev.y, ev.z, 55);
      camCtrl.triggerCrashPunch(44);
      sound.playCrash(48);

      let kills = 0;
      for (const th of ev.trafficHits) {
        traffic.triggerCrash(th.index, ev.vx, ev.vz, 48, th.awayNx, th.awayNz);
        kills++;
      }
      for (const ph of ev.policeHits) {
        police.handlePlayerHit(ph.index, ev.vx, ev.vz, 52, ph.awayNx, ph.awayNz, true);
        kills++;
      }
      if (police.isEnabled() && ev.trafficHits.length > 0) {
        police.addHeatAction(ev.trafficHits.length * 14);
      }
      if (kills > 0) {
        hud.showChaseToast(`120mm DIRECT HIT! x${kills}`, 'takedown');
      }
    },
  });

  const muzzlePos = new THREE.Vector3();
  const muzzleDir = new THREE.Vector3();

  const carPhysics = new CarPhysics({
    onBankDrift: (pts) => {
      hud.showBankedToast(pts);
      if (canSetRecords()) records.bankDrift(currentStageId, currentVehicleId, pts);
    },
    onCollision: (ev) => {
      effects.spawnSparks(ev.x, ev.y, ev.z, ev.intensity);
      camCtrl.addShake(Math.min(0.65, ev.intensity * 0.035));
      sound.playImpact(ev.intensity);
    },
    onTrafficHit: (ev) => {
      traffic.triggerCrash(ev.index, ev.vx, ev.vz, ev.intensity, ev.awayNx, ev.awayNz);
      effects.spawnCrashExplosion(ev.x, ev.y, ev.z, ev.intensity);
      camCtrl.triggerCrashPunch(ev.intensity);
      sound.playCrash(ev.intensity);
      if (police.isEnabled()) {
        police.addHeatAction(14);
      }
    },
    onPoliceHit: (ev) => {
      const isTakedown = police.handlePlayerHit(
        ev.index,
        ev.vx,
        ev.vz,
        ev.intensity,
        ev.awayNx,
        ev.awayNz,
        latestTelemetry ? latestTelemetry.isBoosting : false
      );
      if (!isTakedown) {
        effects.spawnSparks(ev.x, ev.y, ev.z, ev.intensity);
        camCtrl.addShake(Math.min(0.45, ev.intensity * 0.03));
        sound.playImpact(ev.intensity);
      }
    },
    onGearShift: () => sound.playShiftPop(),
    onBoostPad: () => {
      sound.playBoostPad();
      camCtrl.triggerCrashPunch(18);
      hud.showChaseToast('BOOST PAD! HYPER SPEED!', 'stunt');
    },
    onCannonFire: () => {
      if (carModel.getCannonMuzzlePose(muzzlePos, muzzleDir)) {
        weapons.fire(muzzlePos, muzzleDir, carPhysics.vx, carPhysics.vz);
        sound.playCannonFire();
        camCtrl.triggerCrashPunch(26);
      }
    },
    onBigAir: (info) => {
      sound.playLanding(info.impactVy);
      camCtrl.addShake(Math.min(0.6, info.impactVy * 0.025));
      hud.showChaseToast(`BIG AIR! ${info.distanceM}m +${info.bonus.toLocaleString()}`, 'stunt');
    },
  });
  carPhysics.setStage(currentStageId, world.getWaterLevel(), world.surfaceGrip);
  carPhysics.teleportTo(world.spawn.x, world.spawn.z, world.spawn.heading, getElev);

  police = new PoliceManager(scene, getElev, {
    onCrashBounce: (x, y, z, intensity) => effects.spawnSparks(x, y, z, intensity),
    onCrashedSmoke: (x, y, z) => effects.spawnDarkSmoke(x, y, z),
    onTakedown: (info) => {
      hitStopTimer = 0.15;
      carPhysics.addBoost(0.35);
      effects.spawnCrashExplosion(info.x, info.y, info.z, 38);
      camCtrl.triggerCrashPunch(38);
      sound.playTakedown();
      hud.showChaseToast(`POLICE TAKEDOWN! +$${info.bonus.toLocaleString()}`, 'takedown');
    },
    onEscaped: (info) => {
      sound.playEscaped();
      hud.showChaseToast(`ESCAPED! +$${info.bonus.toLocaleString()} BOUNTY`, 'escape');
    },
    onHeatUp: (newHeat) => {
      hud.showChaseToast(`HEAT LEVEL ★${newHeat}`, 'heat');
    },
    onBusted: () => {
      carPhysics.haltForBusted();
      sound.playBusted();
    },
  });
  police.setWorld(world.roadSegments, world.colliders, world.getWaterLevel());

  // 5. Game State & Stage Switching
  let isPlaying = false;

  const switchStage = (nextId: StageId) => {
    if (nextId === currentStageId) return;
    const nextStage = STAGES[nextId];
    currentStageId = nextId;
    recordEligible = true;
    hud.setActiveStage(nextId);

    world.dispose();
    world = new GameTerrainWorld(scene, textures, nextId);
    ginzaFurniture.setActive(nextId === 'ginza');
    if (nextId !== 'ginza') {
      wetReflection?.dispose();
      wetReflection = null;
    }


    weather.applyPreset(nextStage.defaultWeather);
    weather.bindWorldMaterials(
      world.getTerrainMaterials(),
      world.getRoadMaterials(),
      world.getNightEmissiveMaterials()
    );
    hud.setWeatherLabel(weather.getLabel());

    carPhysics.setStage(nextId, world.getWaterLevel(), world.surfaceGrip);
    carPhysics.teleportTo(world.spawn.x, world.spawn.z, world.spawn.heading, getElev);

    traffic.setRoads(world.roadSegments, 32, world.spawn);
    weapons.clear();
    police.setWorld(world.roadSegments, world.colliders, world.getWaterLevel());
    if (police.isEnabled()) {
      police.restartChase(world.spawn.x, world.spawn.z, world.spawn.heading, true);
    }
    hud.setRoadNetwork(world.roadSegments);
    hud.setTrackGimmicks(world.boostPads, world.jumpRamps);

    const tel = carPhysics.step(
      0,
      {
        throttle: false,
        brake: false,
        steerLeft: false,
        steerRight: false,
        handbrake: false,
        boost: false,
        turretLeft: false,
        turretRight: false,
        fireCannon: false,
      },
      getElev,
      world.colliders,
      []
    );
    camCtrl.snapTo(tel);
  };

  const startDriving = (stageOverride?: StageId) => {
    if (stageOverride && stageOverride !== currentStageId) {
      switchStage(stageOverride);
    }
    if (!isPlaying) {
      isPlaying = true;
      sound.initOnGesture();
      hud.showGameplayHud();
      carModel.setCockpitMode(camCtrl.mode === 'cockpit');
    }
  };

  const togglePoliceMode = () => {
    const next = !police.isEnabled();
    if (!next) recordEligible = false;
    police.setEnabled(next, carPhysics.x, carPhysics.z, carPhysics.heading);
    hud.setPoliceEnabled(next);
    if (next) {
      hud.showChaseToast('POLICE CHASE STARTED!', 'heat');
    }
  };

  const startDrivingPolice = () => {
    startDriving();
    police.setEnabled(true, carPhysics.x, carPhysics.z, carPhysics.heading);
    hud.setPoliceEnabled(true);
    hud.showChaseToast('POLICE CHASE STARTED!', 'heat');
  };

  const retryChase = () => {
    hud.hideChaseModal();
    carPhysics.reset(getElev);
    police.restartChase(carPhysics.x, carPhysics.z, carPhysics.heading, true);
    hud.setPoliceEnabled(true);
  };

  const exitChaseToFreeRoam = () => {
    recordEligible = true;
    hud.hideChaseModal();
    police.setEnabled(false);
    hud.setPoliceEnabled(false);
    carPhysics.reset(getElev);
  };

  const cycleWeather = () => {
    weather.cyclePreset();
    hud.setWeatherLabel(weather.getLabel());
  };

  const cycleCamera = () => {
    camCtrl.cycleMode();
    hud.setCameraLabel(camCtrl.getLabel());
    carModel.setCockpitMode(isPlaying && camCtrl.mode === 'cockpit');
  };

  const toggleDriverView = () => {
    camCtrl.toggleDriverView();
    hud.setCameraLabel(camCtrl.getLabel());
    carModel.setCockpitMode(isPlaying && camCtrl.mode === 'cockpit');
  };

  const cyclePaint = () => {
    paintIndex = (paintIndex + 1) % PAINT_PRESETS.length;
    carModel.setPaintColor(PAINT_PRESETS[paintIndex].hex);
    hud.setPaintPreset(paintIndex);
  };

  const selectVehicle = (id: VehicleId) => {
    if (isPlaying && id !== currentVehicleId) recordEligible = false;
    currentVehicleId = id;
    carModel.setVehicle(id);
    carPhysics.setVehicle(id);
    hud.setActiveVehicle(id);
    if (isPlaying) {
      hud.showChaseToast(VEHICLE_SPECS[id].label, id === 'tank' ? 'heat' : 'stunt');
    }
  };

  const cycleVehicle = () => {
    const idx = VEHICLE_ORDER.indexOf(currentVehicleId);
    const next = VEHICLE_ORDER[(idx + 1) % VEHICLE_ORDER.length];
    selectVehicle(next);
  };

  const toggleLights = () => {
    const on = carModel.toggleHeadlights();
    hud.setLightsState(on);
  };

  const toggleSound = () => {
    sound.initOnGesture();
    const on = sound.toggleMute();
    hud.setSoundState(on);
  };

  const resetCar = () => {
    recordEligible = true;
    if (police.isEnabled() && police.getState().status === 'busted') {
      retryChase();
      return;
    }
    carPhysics.reset(getElev);
  };

  hud = new HudManager({
    onDrive: startDriving,
    onDrivePolice: startDrivingPolice,
    onWeather: cycleWeather,
    onDriverView: toggleDriverView,
    onCamera: cycleCamera,
    onPaint: cyclePaint,
    onCycleVehicle: cycleVehicle,
    onSelectVehicle: selectVehicle,
    onLights: toggleLights,
    onSound: toggleSound,
    onTogglePolice: togglePoliceMode,
    onRetryChase: retryChase,
    onExitChase: exitChaseToFreeRoam,
    onReset: resetCar,
    onSwitchStage: switchStage,
  });
  hud.setRoadNetwork(world.roadSegments);
  hud.setTrackGimmicks(world.boostPads, world.jumpRamps);
  hud.setActiveStage(currentStageId);
  hud.setActiveVehicle(currentVehicleId);
  hud.setWeatherLabel(weather.getLabel());

  const input: InputState = {
    throttle: false,
    brake: false,
    steerLeft: false,
    steerRight: false,
    handbrake: false,
    boost: false,
    turretLeft: false,
    turretRight: false,
    fireCannon: false,
  };
  let clickFireQueued = false;
  const clearHeldInput = () => {
    for (const key of Object.keys(input) as Array<keyof InputState>) input[key] = false;
    clickFireQueued = false;
  };
  const recordsStage = document.querySelector<HTMLSelectElement>('#records-stage')!;
  const recordsBody = document.querySelector<HTMLTableSectionElement>('#records-table-body')!;
  const recordVehicles = VEHICLE_ORDER.filter((id) => id !== 'tank');
  const formatNumber = new Intl.NumberFormat('ja-JP');
  for (const stage of Object.values(STAGES)) {
    recordsStage.add(new Option(stage.label, stage.id));
  }
  const renderRecords = () => {
    const stage = recordsStage.value as StageId;
    recordsBody.replaceChildren(...recordVehicles.map((vehicle) => {
      const best = records.get(stage, vehicle);
      const row = document.createElement('tr');
      const label = document.createElement('th');
      label.scope = 'row';
      label.textContent = VEHICLE_SPECS[vehicle].label;
      row.append(label);
      row.insertCell().textContent = best.topSpeedKmh > 0 ? `${formatNumber.format(best.topSpeedKmh)} km/h` : '—';
      row.insertCell().textContent = best.bestDriftCombo > 0 ? `${formatNumber.format(best.bestDriftCombo)} pt` : '—';
      return row;
    }));
  };
  const recordsDialog = new RecordsDialog(document.querySelector<HTMLDialogElement>('#records-dialog')!, () => {
    clearHeldInput();
    records.flush();
    recordsStage.value = currentStageId;
    renderRecords();
  });
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-records-open]')) {
    button.addEventListener('click', () => recordsDialog.open(button));
  }
  recordsStage.addEventListener('change', renderRecords);
  window.addEventListener('blur', clearHeldInput);
  window.addEventListener('pagehide', () => records.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) records.flush();
  });
  qualityControls.forEach((control) => control.addEventListener('focus', clearHeldInput));

  renderer.domElement.addEventListener('pointerdown', (ev) => {
    if (ev.button === 0 && isPlaying && currentVehicleId === 'tank') {
      sound.initOnGesture();
      clickFireQueued = true;
    }
  });

  const isRecordsButtonActivation = (e: KeyboardEvent) =>
    (e.code === 'Enter' || e.code === 'Space') &&
    e.target instanceof Element && Boolean(e.target.closest('[data-records-open]'));
  window.addEventListener('keydown', (e) => {
    if (recordsDialog.isOpen || isRecordsButtonActivation(e)) return;
    if (e.target instanceof HTMLSelectElement) return;
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (isPlaying && (e.code === 'Space' || e.code === 'Enter')) {
      if (document.activeElement instanceof HTMLButtonElement) {
        document.activeElement.blur();
      }
    }
    if (e.repeat) return;
    sound.initOnGesture();

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        input.throttle = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        input.brake = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        input.steerLeft = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        input.steerRight = true;
        break;
      case 'Space':
        e.preventDefault();
        input.handbrake = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        input.boost = true;
        break;
      case 'KeyQ':
        input.turretLeft = true;
        break;
      case 'KeyE':
        input.turretRight = true;
        break;
      case 'KeyF':
        input.fireCannon = true;
        break;
      case 'KeyG':
        cycleVehicle();
        break;
      case 'KeyC':
        cycleCamera();
        break;
      case 'KeyV':
        toggleDriverView();
        break;
      case 'KeyT':
        cycleWeather();
        break;
      case 'KeyP':
        cyclePaint();
        break;
      case 'KeyL':
        toggleLights();
        break;
      case 'KeyM':
        toggleSound();
        break;
      case 'KeyX':
        if (isPlaying) togglePoliceMode();
        break;
      case 'KeyR':
        resetCar();
        break;
      case 'Digit1':
        switchStage('tokyo');
        break;
      case 'Digit2':
        switchStage('hakone');
        break;
      case 'Digit3':
        switchStage('shonan');
        break;
      case 'Digit4':
        switchStage('ginza');
        break;
      case 'Digit5':
        switchStage('wangan');
        break;
      case 'Digit6':
        switchStage('fuji');
        break;
      case 'Digit7':
        switchStage('stunt');
        break;
      case 'Enter':
        if (!isPlaying) {
          startDriving();
        } else if (police.isEnabled() && police.getState().status === 'busted') {
          retryChase();
        }
        break;
    }
  });

  window.addEventListener('keyup', (e) => {
    if (recordsDialog.isOpen || isRecordsButtonActivation(e)) return;
    if (e.target instanceof HTMLSelectElement) return;
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        input.throttle = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        input.brake = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        input.steerLeft = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        input.steerRight = false;
        break;
      case 'Space':
        input.handbrake = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        input.boost = false;
        break;
      case 'KeyQ':
        input.turretLeft = false;
        break;
      case 'KeyE':
        input.turretRight = false;
        break;
      case 'KeyF':
        input.fireCannon = false;
        break;
    }
  });

  const bindTouch = (id: string, key: keyof InputState) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      sound.initOnGesture();
      input[key] = true;
    });
    const release = () => {
      input[key] = false;
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
  };
  bindTouch('touch-left', 'steerLeft');
  bindTouch('touch-right', 'steerRight');
  bindTouch('touch-gas', 'throttle');
  bindTouch('touch-brake', 'brake');
  bindTouch('touch-drift', 'handbrake');
  bindTouch('touch-boost', 'boost');
  bindTouch('touch-fire', 'fireCannon');

  window.addEventListener('resize', resizeGraphics);

  // 6. Fixed-Timestep Simulation & Render Loop
  let lastTime = performance.now();
  let elapsed = 0;
  let accumulator = 0;
  const fixedDt = 1 / 60;
  latestTelemetry = carPhysics.step(0, input, getElev, world.colliders, [], []);
  camCtrl.snapTo(latestTelemetry);

  const zeroInput: InputState = {
    throttle: false,
    brake: false,
    steerLeft: false,
    steerRight: false,
    handbrake: false,
    boost: false,
    turretLeft: false,
    turretRight: false,
    fireCannon: false,
  };

  const tick = (now: number) => {
    requestAnimationFrame(tick);
    const frameDt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (recordsDialog.isOpen) {
      if (isPlaying) sound.update(latestTelemetry, false, police.getState());
      return;
    }

    if (hitStopTimer > 0) {
      hitStopTimer = Math.max(0, hitStopTimer - frameDt);
    }
    const simDt = hitStopTimer > 0 ? frameDt * 0.25 : frameDt;
    elapsed += simDt;

    traffic.update(simDt, carPhysics.x, carPhysics.z);
    const trafficBoxes = traffic.getBoxes();

    if (isPlaying) {
      police.update(simDt, elapsed, latestTelemetry);
    }
    const policeState = police.getState();
    const policeBoxes = police.getBoxes();

    if (isPlaying && policeState.status !== 'busted') {
      const stepInput = clickFireQueued ? { ...input, fireCannon: true } : input;
      clickFireQueued = false;
      accumulator += simDt;
      while (accumulator >= fixedDt) {
        latestTelemetry = carPhysics.step(
          fixedDt,
          stepInput,
          getElev,
          world.colliders,
          trafficBoxes,
          policeBoxes,
          world.boostPads
        );
        // A vehicle or mode change can preserve momentum and a pending combo.
        // Re-arm only after stopping, so the new record cannot inherit either.
        if (!recordEligible && latestTelemetry.speedKmh < 1 && latestTelemetry.driftScore === 0) {
          recordEligible = true;
        }
        if (canSetRecords()) records.recordSpeed(currentStageId, currentVehicleId, latestTelemetry.speedKmh);
        accumulator -= fixedDt;
      }
    } else {
      latestTelemetry = carPhysics.step(
        0,
        zeroInput,
        getElev,
        world.colliders,
        trafficBoxes,
        policeBoxes
      );
    }

    weapons.update(simDt, getElev, world.colliders, trafficBoxes, policeBoxes);
    weather.update(simDt, latestTelemetry.x, latestTelemetry.y, latestTelemetry.z);
    const reflectWet = shouldReflectWetStreet(
      currentStageId, weather.currentPreset, graphicsQuality, latestTelemetry.x, latestTelemetry.z,
    );
    if (reflectWet && !wetReflection) {
      wetReflection = new WetStreetReflection();
      scene.add(wetReflection.mesh);
    }
    wetReflection?.update(reflectWet, reduceEffects.matches ? 0 : elapsed);

    world.update(elapsed, weather.nightFactor, weather.getWaterUniforms());
    carModel.updateVisuals(latestTelemetry, weather.nightFactor, elapsed);
    effects.update(simDt, latestTelemetry);
    camCtrl.update(simDt, latestTelemetry, !isPlaying, carModel);
    sound.update(latestTelemetry, isPlaying, policeState);

    if (isPlaying) {
      hud.update(latestTelemetry, trafficBoxes, policeState);
    }

    composer.render();
  };

  requestAnimationFrame(tick);
}

bootstrap();
