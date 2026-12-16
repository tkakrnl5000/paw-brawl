import {
  ActionType,
  PLAYER_CENTER_OFFSET,
  PlayerFlag,
  type CharacterId,
  type PlayerSnapshot,
} from '@party/shared';
import * as THREE from 'three';

interface StreetwearPalette {
  fur: number;
  belly: number;
  accent: number;
  nose: number;
  cheek: number;
  jacket: number;
  jacketTrim: number;
  pants: number;
  shoe: number;
  sole: number;
}

const PALETTES: Record<CharacterId, StreetwearPalette> = {
  dog: {
    fur: 0xe69f48,
    belly: 0xf7eedc,
    accent: 0xf3d4b0,
    nose: 0x262426,
    cheek: 0xf28c7d,
    jacket: 0xe04a4a, // Red streetwear hoodie
    jacketTrim: 0xfff5e4,
    pants: 0x2b3a55,
    shoe: 0xe04a4a,
    sole: 0xf8fafc,
  },
  cat: {
    fur: 0x6d7e91,
    belly: 0xf3f2ed,
    accent: 0xef9aa8,
    nose: 0xef9aa8,
    cheek: 0xf3a6b8,
    jacket: 0x242a36, // Sleek dark bomber
    jacketTrim: 0xe65a88, // Hot-pink beanie accent
    pants: 0x3b4456,
    shoe: 0xe65a88,
    sole: 0xf8fafc,
  },
  duck: {
    fur: 0xf2cb4d,
    belly: 0xfff4c2,
    accent: 0xec7b2e,
    nose: 0xec7b2e,
    cheek: 0xf2937e,
    jacket: 0x7b589c, // Purple streetwear oversized hoodie
    jacketTrim: 0x8cc657, // Lime band accent
    pants: 0x334155,
    shoe: 0xec7b2e,
    sole: 0xfef3c7,
  },
  bear: {
    fur: 0xa86c43,
    belly: 0xf1dec2,
    accent: 0x7a4a2a,
    nose: 0x3a251a,
    cheek: 0xea8b7a,
    jacket: 0x375273, // Denim work vest
    jacketTrim: 0xcf423c, // Red bandana
    pants: 0x4b3f35,
    shoe: 0x5c3d2e,
    sole: 0xe2e8f0,
  },
  frog: {
    fur: 0x7bb050,
    belly: 0xd5dca4,
    accent: 0x558432,
    nose: 0x28401a,
    cheek: 0xea8e74,
    jacket: 0xf59e0b, // Bright streetwear anorak
    jacketTrim: 0x1e293b,
    pants: 0x1f3a2e,
    shoe: 0xf59e0b,
    sole: 0xffffff,
  },
  rabbit: {
    fur: 0xf2f3f5,
    belly: 0xffffff,
    accent: 0xf2a8b6,
    nose: 0xe88ca0,
    cheek: 0xf6b2c2,
    jacket: 0x2e3136, // Techwear dark jacket
    jacketTrim: 0x7bc8e2, // Ice-blue goggle lens accent
    pants: 0x475569,
    shoe: 0x38bdf8,
    sole: 0xffffff,
  },
};

// Faceted low-poly shared geometries (low segment counts for crisp flat-shaded style)
const SHARED_GEO = {
  torso: new THREE.CylinderGeometry(0.31, 0.34, 0.44, 8),
  jacketHem: new THREE.CylinderGeometry(0.35, 0.35, 0.1, 8),
  chestZip: new THREE.BoxGeometry(0.055, 0.36, 0.05),
  hoodRoll: new THREE.TorusGeometry(0.28, 0.065, 5, 10),
  pelvis: new THREE.CylinderGeometry(0.32, 0.27, 0.16, 8),
  head: new THREE.IcosahedronGeometry(0.35, 1),
  snout: new THREE.DodecahedronGeometry(0.145, 0),
  nose: new THREE.OctahedronGeometry(0.052, 0),
  eye: new THREE.IcosahedronGeometry(0.044, 0),
  eyeShine: new THREE.BoxGeometry(0.022, 0.022, 0.022),
  eyelid: new THREE.BoxGeometry(0.11, 0.036, 0.06),
  cheek: new THREE.CylinderGeometry(0.055, 0.055, 0.02, 6),
  upperSleeve: new THREE.CylinderGeometry(0.105, 0.092, 0.19, 6),
  forearm: new THREE.CylinderGeometry(0.088, 0.078, 0.15, 6),
  paw: new THREE.IcosahedronGeometry(0.095, 0),
  thigh: new THREE.CylinderGeometry(0.125, 0.105, 0.17, 6),
  shin: new THREE.CylinderGeometry(0.095, 0.085, 0.14, 6),
  shoeUpper: new THREE.BoxGeometry(0.18, 0.11, 0.27),
  shoeSole: new THREE.BoxGeometry(0.195, 0.045, 0.29),
  // Species & streetwear headgear geometries
  pointEar: new THREE.ConeGeometry(0.115, 0.26, 4),
  pointEarIn: new THREE.ConeGeometry(0.07, 0.18, 4),
  bearEar: new THREE.IcosahedronGeometry(0.12, 0),
  rabbitEar: new THREE.BoxGeometry(0.1, 0.36, 0.075),
  rabbitEarTip: new THREE.BoxGeometry(0.095, 0.22, 0.07),
  rabbitTooth: new THREE.BoxGeometry(0.045, 0.055, 0.03),
  duckBill: new THREE.BoxGeometry(0.24, 0.085, 0.21),
  frogEyeOuter: new THREE.IcosahedronGeometry(0.145, 1),
  frogEyeWhite: new THREE.IcosahedronGeometry(0.11, 1),
  frogMouth: new THREE.BoxGeometry(0.26, 0.028, 0.04),
  // Streetwear accessories
  capDome: new THREE.CylinderGeometry(0.28, 0.35, 0.22, 8),
  capBrim: new THREE.BoxGeometry(0.34, 0.04, 0.24),
  capPatch: new THREE.BoxGeometry(0.16, 0.09, 0.04),
  beanieDome: new THREE.IcosahedronGeometry(0.34, 1),
  beanieCuff: new THREE.TorusGeometry(0.31, 0.072, 5, 10),
  bucketCrown: new THREE.CylinderGeometry(0.26, 0.33, 0.22, 8),
  bucketBand: new THREE.CylinderGeometry(0.335, 0.34, 0.065, 8),
  bucketBrim: new THREE.CylinderGeometry(0.34, 0.48, 0.08, 8),
  bandanaTri: new THREE.ConeGeometry(0.22, 0.26, 3),
  goggleStrap: new THREE.TorusGeometry(0.34, 0.042, 5, 12),
  goggleFrame: new THREE.BoxGeometry(0.36, 0.135, 0.11),
  goggleLens: new THREE.BoxGeometry(0.3, 0.09, 0.06),
  // Tail, stars, crown, team ring
  tailSeg: new THREE.ConeGeometry(0.075, 0.2, 5),
  pom: new THREE.IcosahedronGeometry(0.095, 0),
  star: new THREE.OctahedronGeometry(0.078, 0),
  crownBand: new THREE.CylinderGeometry(0.16, 0.14, 0.12, 6),
  crownSpike: new THREE.ConeGeometry(0.048, 0.11, 4),
  teamArmband: new THREE.CylinderGeometry(0.116, 0.112, 0.075, 6),
  localRing: new THREE.RingGeometry(0.56, 0.7, 28),
};
SHARED_GEO.localRing.rotateX(-Math.PI / 2);
SHARED_GEO.cheek.rotateX(Math.PI / 2);

const MAT_EYE = new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.2, flatShading: true });
const MAT_CAT_EYE = new THREE.MeshStandardMaterial({ color: 0xf2b33d, roughness: 0.25, flatShading: true });
const MAT_SHINE = new THREE.MeshBasicMaterial({ color: 0xffffff });
const MAT_STAR = new THREE.MeshBasicMaterial({ color: 0xffe066 });
const MAT_CROWN = new THREE.MeshStandardMaterial({
  color: 0xffca28,
  roughness: 0.28,
  metalness: 0.45,
  flatShading: true,
});
const MAT_LOCAL_RING = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 0.84,
  depthWrite: false,
});

function flatMat(color: number, roughness = 0.72, metalness = 0.04): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });
}

function setShadow(mesh: THREE.Mesh, cast: boolean): void {
  mesh.castShadow = cast;
  mesh.receiveShadow = false;
}

/**
 * 6 Faceted Low-Poly Streetwear Animal Rigs (Maru/Dog, Nero/Cat, Quacky/Duck,
 * Bruno/Bear, Pogo/Frog, Hoppy/Rabbit) with multi-joint 2nd-order spring
 * active ragdoll physics animation. Zero per-frame heap allocations.
 */
export class AnimalRig {
  readonly root = new THREE.Group();
  readonly characterId: CharacterId;
  readonly isLocal: boolean;

  private readonly _bodyPivot = new THREE.Group();
  private readonly _chestPivot = new THREE.Group();
  private readonly _headPivot = new THREE.Group();
  private readonly _leftArm = new THREE.Group();
  private readonly _leftForearm = new THREE.Group();
  private readonly _rightArm = new THREE.Group();
  private readonly _rightForearm = new THREE.Group();
  private readonly _leftLeg = new THREE.Group();
  private readonly _leftShin = new THREE.Group();
  private readonly _rightLeg = new THREE.Group();
  private readonly _rightShin = new THREE.Group();
  private readonly _tailPivot = new THREE.Group();
  private readonly _tailTip = new THREE.Group();
  private readonly _leftEar: THREE.Object3D | null = null;
  private readonly _rightEar: THREE.Object3D | null = null;
  private readonly _starsGroup = new THREE.Group();
  private readonly _crownGroup = new THREE.Group();
  private readonly _localRing: THREE.Mesh | null = null;
  private readonly _teamRing: THREE.Mesh | null = null;

  private readonly _furMat: THREE.MeshStandardMaterial;
  private readonly _jacketMat: THREE.MeshStandardMaterial;
  private readonly _ownedMaterials: THREE.Material[] = [];

  // 2nd-order spring states
  private _tiltX = 0;
  private _tiltZ = 0;
  private _tiltVx = 0;
  private _tiltVz = 0;
  private _chestTwistY = 0;
  private _chestTwistV = 0;
  private _headTiltX = 0;
  private _headTiltZ = 0;
  private _headVx = 0;
  private _headVz = 0;
  private _squash = 1;
  private _squashVel = 0;
  private _tumbleAngle = 0;

  // Limb spring smoothing
  private _lArmX = 0;
  private _rArmX = 0;
  private _lArmZ = 0.22;
  private _rArmZ = -0.22;
  private _lForeX = 0;
  private _rForeX = 0;
  private _lLegX = 0;
  private _rLegX = 0;
  private _lShinX = 0;
  private _rShinX = 0;

  private _prevVx = 0;
  private _prevVy = 0;
  private _prevVz = 0;
  private _wasGrounded = true;
  private _walkPhase = 0;
  private _hitFlash = 0;
  private _punchSide = 1;
  private _lastAction: number = ActionType.None;
  private _koSide = 1;
  private _wasStunned = false;
  private _elapsed = 0;

  constructor(
    characterId: CharacterId,
    isLocal: boolean,
    castShadows: boolean,
    team = 0,
    teamMode = false,
  ) {
    this.characterId = characterId;
    this.isLocal = isLocal;

    const pal = PALETTES[characterId];
    this._furMat = flatMat(pal.fur, 0.76);
    const bellyMat = flatMat(pal.belly, 0.8);
    const accentMat = flatMat(pal.accent, 0.72);
    const noseMat = flatMat(pal.nose, 0.35);
    const cheekMat = new THREE.MeshBasicMaterial({ color: pal.cheek });
    this._jacketMat = flatMat(pal.jacket, 0.68);
    const trimMat = flatMat(pal.jacketTrim, 0.55);
    const pantsMat = flatMat(pal.pants, 0.78);
    const shoeMat = flatMat(pal.shoe, 0.5);
    const soleMat = flatMat(pal.sole, 0.65);
    const teamColor = team === 0 ? 0x2563eb : 0xef4444;
    const teamMat = flatMat(teamColor, 0.42);
    this._ownedMaterials.push(
      this._furMat,
      bellyMat,
      accentMat,
      noseMat,
      cheekMat,
      this._jacketMat,
      trimMat,
      pantsMat,
      shoeMat,
      soleMat,
      teamMat,
    );

    this.root.add(this._bodyPivot);

    // Pelvis / streetwear shorts
    const pelvis = new THREE.Mesh(SHARED_GEO.pelvis, pantsMat);
    pelvis.position.y = 0.36;
    setShadow(pelvis, castShadows);
    this._bodyPivot.add(pelvis);

    // Chest pivot (streetwear hoodie / bomber / vest)
    this._chestPivot.position.y = 0.42;
    this._bodyPivot.add(this._chestPivot);

    const torso = new THREE.Mesh(SHARED_GEO.torso, this._jacketMat);
    torso.position.y = 0.22;
    setShadow(torso, castShadows);
    this._chestPivot.add(torso);

    const hem = new THREE.Mesh(SHARED_GEO.jacketHem, trimMat);
    hem.position.y = 0.03;
    this._chestPivot.add(hem);

    const zip = new THREE.Mesh(SHARED_GEO.chestZip, trimMat);
    zip.position.set(0, 0.22, 0.315);
    this._chestPivot.add(zip);

    const hoodRoll = new THREE.Mesh(SHARED_GEO.hoodRoll, this._jacketMat);
    hoodRoll.rotation.x = Math.PI / 2;
    hoodRoll.position.set(0, 0.44, -0.02);
    this._chestPivot.add(hoodRoll);

    // Bruno's signature red bandana triangle on chest
    if (characterId === 'bear') {
      const bandana = new THREE.Mesh(SHARED_GEO.bandanaTri, trimMat);
      bandana.rotation.x = Math.PI;
      bandana.position.set(0, 0.32, 0.24);
      setShadow(bandana, castShadows);
      this._chestPivot.add(bandana);
    }

    // Head pivot
    this._headPivot.position.set(0, 0.72, 0.02);
    this._chestPivot.add(this._headPivot);

    const head = new THREE.Mesh(SHARED_GEO.head, this._furMat);
    head.scale.set(
      characterId === 'frog' ? 1.18 : 1.06,
      characterId === 'frog' ? 0.86 : 0.98,
      1.02,
    );
    setShadow(head, castShadows);
    this._headPivot.add(head);

    // Crown (sits cleanly above headgear)
    this._crownGroup.position.set(0, 0.56, 0);
    this._crownGroup.visible = false;
    const band = new THREE.Mesh(SHARED_GEO.crownBand, MAT_CROWN);
    this._crownGroup.add(band);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const spk = new THREE.Mesh(SHARED_GEO.crownSpike, MAT_CROWN);
      spk.position.set(Math.cos(ang) * 0.13, 0.1, Math.sin(ang) * 0.13);
      this._crownGroup.add(spk);
    }
    this._headPivot.add(this._crownGroup);

    // Species-specific face, ears & streetwear headgear (matched 1:1 with animalIcons.ts)
    if (characterId === 'frog') {
      // Pogo: big bulging top eyes, creamy lower jaw, wide smile, cheeks
      const chin = new THREE.Mesh(SHARED_GEO.snout, bellyMat);
      chin.position.set(0, -0.14, 0.2);
      chin.scale.set(1.75, 0.65, 1.15);
      this._headPivot.add(chin);

      const mouth = new THREE.Mesh(SHARED_GEO.frogMouth, noseMat);
      mouth.position.set(0, -0.06, 0.34);
      this._headPivot.add(mouth);

      for (const side of [-1, 1]) {
        const eyeOuter = new THREE.Mesh(SHARED_GEO.frogEyeOuter, this._furMat);
        eyeOuter.position.set(side * 0.21, 0.28, 0.11);
        setShadow(eyeOuter, castShadows);
        this._headPivot.add(eyeOuter);

        const sclera = new THREE.Mesh(SHARED_GEO.frogEyeWhite, MAT_SHINE);
        sclera.position.set(side * 0.21, 0.28, 0.19);
        this._headPivot.add(sclera);

        const pupil = new THREE.Mesh(SHARED_GEO.eye, MAT_EYE);
        pupil.position.set(side * 0.21, 0.28, 0.275);
        pupil.scale.set(1.2, 1.2, 0.8);
        this._headPivot.add(pupil);

        const shine = new THREE.Mesh(SHARED_GEO.eyeShine, MAT_SHINE);
        shine.position.set(side * 0.19, 0.31, 0.305);
        this._headPivot.add(shine);

        const cheek = new THREE.Mesh(SHARED_GEO.cheek, cheekMat);
        cheek.position.set(side * 0.28, -0.04, 0.26);
        this._headPivot.add(cheek);
      }
    } else {
      // Standard face eyes & cheeks
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(SHARED_GEO.eye, characterId === 'cat' ? MAT_CAT_EYE : MAT_EYE);
        eye.position.set(side * 0.14, 0.02, 0.31);
        if (characterId === 'cat') eye.scale.set(1.35, 1.05, 0.8);
        this._headPivot.add(eye);

        if (characterId === 'cat') {
          const pupil = new THREE.Mesh(SHARED_GEO.eye, MAT_EYE);
          pupil.position.set(side * 0.14, 0.015, 0.338);
          pupil.scale.set(0.65, 0.72, 0.5);
          this._headPivot.add(pupil);

          const lid = new THREE.Mesh(SHARED_GEO.eyelid, this._furMat);
          lid.position.set(side * 0.14, 0.068, 0.32);
          this._headPivot.add(lid);
        } else {
          const shine = new THREE.Mesh(SHARED_GEO.eyeShine, MAT_SHINE);
          shine.position.set(side * 0.128, 0.042, 0.345);
          this._headPivot.add(shine);
        }

        const cheek = new THREE.Mesh(SHARED_GEO.cheek, cheekMat);
        cheek.position.set(side * 0.23, -0.06, 0.24);
        this._headPivot.add(cheek);
      }

      if (characterId === 'duck') {
        // Quacky: Orange bill + purple bucket hat with lime band
        const bill = new THREE.Mesh(SHARED_GEO.duckBill, accentMat);
        bill.position.set(0, -0.07, 0.37);
        setShadow(bill, castShadows);
        this._headPivot.add(bill);

        const hatCrown = new THREE.Mesh(SHARED_GEO.bucketCrown, this._jacketMat);
        hatCrown.position.set(0, 0.34, 0);
        setShadow(hatCrown, castShadows);
        this._headPivot.add(hatCrown);

        const hatBand = new THREE.Mesh(SHARED_GEO.bucketBand, trimMat);
        hatBand.position.set(0, 0.24, 0);
        this._headPivot.add(hatBand);

        const hatBrim = new THREE.Mesh(SHARED_GEO.bucketBrim, this._jacketMat);
        hatBrim.position.set(0, 0.18, 0);
        setShadow(hatBrim, castShadows);
        this._headPivot.add(hatBrim);
      } else {
        // Snout + nose
        const snout = new THREE.Mesh(SHARED_GEO.snout, bellyMat);
        snout.position.set(0, -0.08, 0.31);
        snout.scale.set(1.22, 0.82, 0.95);
        this._headPivot.add(snout);

        const nose = new THREE.Mesh(SHARED_GEO.nose, noseMat);
        nose.position.set(0, -0.03, 0.43);
        nose.scale.set(1.2, 0.85, 0.8);
        this._headPivot.add(nose);

        if (characterId === 'dog') {
          // Maru: Pointed Shiba ears + Red snapback cap
          const lEar = new THREE.Mesh(SHARED_GEO.pointEar, this._furMat);
          lEar.position.set(-0.24, 0.26, 0);
          lEar.rotation.z = 0.32;
          setShadow(lEar, castShadows);
          this._headPivot.add(lEar);
          const lEarIn = new THREE.Mesh(SHARED_GEO.pointEarIn, accentMat);
          lEarIn.position.set(0, -0.02, 0.04);
          lEar.add(lEarIn);

          const rEar = new THREE.Mesh(SHARED_GEO.pointEar, this._furMat);
          rEar.position.set(0.24, 0.26, 0);
          rEar.rotation.z = -0.32;
          setShadow(rEar, castShadows);
          this._headPivot.add(rEar);
          const rEarIn = new THREE.Mesh(SHARED_GEO.pointEarIn, accentMat);
          rEarIn.position.set(0, -0.02, 0.04);
          rEar.add(rEarIn);

          this._leftEar = lEar;
          this._rightEar = rEar;

          // Red snapback cap
          const capDome = new THREE.Mesh(SHARED_GEO.capDome, this._jacketMat);
          capDome.position.set(0, 0.26, -0.01);
          setShadow(capDome, castShadows);
          this._headPivot.add(capDome);

          const brimMat = flatMat(0xc93838, 0.55);
          this._ownedMaterials.push(brimMat);
          const capBrim = new THREE.Mesh(SHARED_GEO.capBrim, brimMat);
          capBrim.position.set(0, 0.16, 0.25);
          capBrim.rotation.x = 0.08;
          setShadow(capBrim, castShadows);
          this._headPivot.add(capBrim);

          const patch = new THREE.Mesh(SHARED_GEO.capPatch, this._furMat);
          patch.position.set(0, 0.23, 0.32);
          this._headPivot.add(patch);
        } else if (characterId === 'cat') {
          // Nero: Pointed cat ears + Hot-pink cuffed beanie
          const lEar = new THREE.Mesh(SHARED_GEO.pointEar, this._furMat);
          lEar.position.set(-0.22, 0.33, 0);
          lEar.rotation.set(0.05, 0.2, 0.22);
          setShadow(lEar, castShadows);
          this._headPivot.add(lEar);
          const lIn = new THREE.Mesh(SHARED_GEO.pointEarIn, accentMat);
          lIn.position.set(0, -0.02, 0.04);
          lEar.add(lIn);

          const rEar = new THREE.Mesh(SHARED_GEO.pointEar, this._furMat);
          rEar.position.set(0.22, 0.33, 0);
          rEar.rotation.set(0.05, -0.2, -0.22);
          setShadow(rEar, castShadows);
          this._headPivot.add(rEar);
          const rIn = new THREE.Mesh(SHARED_GEO.pointEarIn, accentMat);
          rIn.position.set(0, -0.02, 0.04);
          rEar.add(rIn);

          this._leftEar = lEar;
          this._rightEar = rEar;

          const beanie = new THREE.Mesh(SHARED_GEO.beanieDome, trimMat);
          beanie.position.set(0, 0.16, -0.02);
          beanie.scale.set(1.02, 0.72, 1.02);
          setShadow(beanie, castShadows);
          this._headPivot.add(beanie);

          const cuffMat = flatMat(0xd44675, 0.72);
          this._ownedMaterials.push(cuffMat);
          const cuff = new THREE.Mesh(SHARED_GEO.beanieCuff, cuffMat);
          cuff.rotation.x = Math.PI / 2;
          cuff.position.set(0, 0.14, 0);
          this._headPivot.add(cuff);
        } else if (characterId === 'rabbit') {
          // Hoppy: Asymmetric bunny ears + buck teeth + sky-blue forehead snow goggles
          const lEar = new THREE.Mesh(SHARED_GEO.rabbitEar, this._furMat);
          lEar.position.set(-0.15, 0.44, -0.02);
          lEar.rotation.z = 0.14;
          setShadow(lEar, castShadows);
          this._headPivot.add(lEar);

          const rEarGroup = new THREE.Group();
          rEarGroup.position.set(0.15, 0.31, -0.02);
          const rEarBase = new THREE.Mesh(SHARED_GEO.rabbitEarTip, this._furMat);
          rEarBase.position.y = 0.1;
          rEarBase.rotation.z = -0.2;
          const rEarFold = new THREE.Mesh(SHARED_GEO.rabbitEarTip, this._furMat);
          rEarFold.position.set(0.1, 0.18, 0.04);
          rEarFold.rotation.z = -1.15;
          setShadow(rEarBase, castShadows);
          setShadow(rEarFold, castShadows);
          rEarGroup.add(rEarBase, rEarFold);
          this._headPivot.add(rEarGroup);

          this._leftEar = lEar;
          this._rightEar = rEarGroup;

          // Cute rabbit buck teeth
          for (const side of [-1, 1]) {
            const tooth = new THREE.Mesh(SHARED_GEO.rabbitTooth, MAT_SHINE);
            tooth.position.set(side * 0.028, -0.155, 0.39);
            this._headPivot.add(tooth);
          }

          // Streetwear goggles on forehead
          const strap = new THREE.Mesh(SHARED_GEO.goggleStrap, this._jacketMat);
          strap.rotation.x = Math.PI / 2;
          strap.position.set(0, 0.18, 0);
          this._headPivot.add(strap);

          const frame = new THREE.Mesh(SHARED_GEO.goggleFrame, bellyMat);
          frame.position.set(0, 0.19, 0.31);
          setShadow(frame, castShadows);
          this._headPivot.add(frame);

          const lensMat = new THREE.MeshStandardMaterial({
            color: 0x7bc8e2,
            roughness: 0.15,
            metalness: 0.35,
            flatShading: true,
          });
          this._ownedMaterials.push(lensMat);
          const lens = new THREE.Mesh(SHARED_GEO.goggleLens, lensMat);
          lens.position.set(0, 0.19, 0.355);
          this._headPivot.add(lens);
        } else {
          // Bruno: Bear rounded ears with cream inner
          for (const side of [-1, 1]) {
            const ear = new THREE.Mesh(SHARED_GEO.bearEar, this._furMat);
            ear.position.set(side * 0.27, 0.28, -0.02);
            setShadow(ear, castShadows);
            this._headPivot.add(ear);

            const inner = new THREE.Mesh(SHARED_GEO.cheek, bellyMat);
            inner.position.set(side * 0.27, 0.28, 0.085);
            this._headPivot.add(inner);
          }
        }
      }
    }

    // Two-segment arms (hoodie sleeve -> forearm + paw, plus team armband in team mode)
    this._leftArm.position.set(-0.38, 0.34, 0);
    this._rightArm.position.set(0.38, 0.34, 0);
    this._chestPivot.add(this._leftArm, this._rightArm);

    const armPairs: Array<[THREE.Group, THREE.Group]> = [
      [this._leftArm, this._leftForearm],
      [this._rightArm, this._rightForearm],
    ];
    for (const [upper, fore] of armPairs) {
      const sleeve = new THREE.Mesh(SHARED_GEO.upperSleeve, this._jacketMat);
      sleeve.position.y = -0.09;
      setShadow(sleeve, castShadows);
      upper.add(sleeve);

      if (teamMode) {
        const armband = new THREE.Mesh(SHARED_GEO.teamArmband, teamMat);
        armband.position.y = -0.1;
        upper.add(armband);
      }

      fore.position.y = -0.18;
      upper.add(fore);

      const fMesh = new THREE.Mesh(SHARED_GEO.forearm, this._furMat);
      fMesh.position.y = -0.07;
      setShadow(fMesh, castShadows);
      fore.add(fMesh);

      const paw = new THREE.Mesh(SHARED_GEO.paw, characterId === 'duck' ? accentMat : this._furMat);
      paw.position.y = -0.15;
      fore.add(paw);
    }

    // Two-segment legs (pants -> shin + chunky streetwear sneakers!)
    this._leftLeg.position.set(-0.17, 0.34, 0);
    this._rightLeg.position.set(0.17, 0.34, 0);
    this._bodyPivot.add(this._leftLeg, this._rightLeg);

    const legPairs: Array<[THREE.Group, THREE.Group]> = [
      [this._leftLeg, this._leftShin],
      [this._rightLeg, this._rightShin],
    ];
    for (const [thigh, shin] of legPairs) {
      const tMesh = new THREE.Mesh(SHARED_GEO.thigh, pantsMat);
      tMesh.position.y = -0.08;
      setShadow(tMesh, castShadows);
      thigh.add(tMesh);

      shin.position.y = -0.15;
      thigh.add(shin);

      const sMesh = new THREE.Mesh(SHARED_GEO.shin, this._furMat);
      sMesh.position.y = -0.06;
      setShadow(sMesh, castShadows);
      shin.add(sMesh);

      const shoe = new THREE.Mesh(SHARED_GEO.shoeUpper, shoeMat);
      shoe.position.set(0, -0.13, 0.055);
      setShadow(shoe, castShadows);
      shin.add(shoe);

      const sole = new THREE.Mesh(SHARED_GEO.shoeSole, soleMat);
      sole.position.set(0, -0.19, 0.055);
      shin.add(sole);
    }

    // Two-segment tail
    this._tailPivot.position.set(0, 0.05, -0.34);
    this._chestPivot.add(this._tailPivot);
    if (characterId === 'bear' || characterId === 'rabbit' || characterId === 'frog') {
      const pom = new THREE.Mesh(SHARED_GEO.pom, characterId === 'rabbit' ? bellyMat : this._furMat);
      if (characterId === 'frog') pom.scale.set(0.45, 0.45, 0.45);
      this._tailPivot.add(pom);
      this._tailPivot.add(this._tailTip);
    } else {
      const tBase = new THREE.Mesh(SHARED_GEO.tailSeg, this._furMat);
      tBase.rotation.x = -0.95;
      tBase.position.set(0, 0.06, -0.07);
      this._tailPivot.add(tBase);

      this._tailTip.position.set(0, 0.12, -0.15);
      this._tailPivot.add(this._tailTip);
      const tTipMesh = new THREE.Mesh(SHARED_GEO.tailSeg, characterId === 'dog' ? bellyMat : this._furMat);
      tTipMesh.rotation.x = -0.65;
      tTipMesh.scale.set(0.76, characterId === 'cat' ? 1.25 : 0.85, 0.76);
      tTipMesh.position.set(0, 0.04, -0.05);
      this._tailTip.add(tTipMesh);
    }

    // KO dizzy stars
    this._starsGroup.position.set(0, 1.56, 0);
    this._starsGroup.visible = false;
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2;
      const star = new THREE.Mesh(SHARED_GEO.star, MAT_STAR);
      star.position.set(Math.cos(angle) * 0.38, 0, Math.sin(angle) * 0.38);
      this._starsGroup.add(star);
    }
    this.root.add(this._starsGroup);

    // Team floor ring (clean non-intrusive team indicator that doesn't clash with hats/goggles)
    if (teamMode) {
      const tRingMat = new THREE.MeshBasicMaterial({
        color: teamColor,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      this._ownedMaterials.push(tRingMat);
      this._teamRing = new THREE.Mesh(SHARED_GEO.localRing, tRingMat);
      this._teamRing.scale.set(1.16, 1, 1.16);
      this._teamRing.position.y = 0.025;
      this.root.add(this._teamRing);
    }

    // Local player floor ring indicator
    if (isLocal) {
      this._localRing = new THREE.Mesh(SHARED_GEO.localRing, MAT_LOCAL_RING);
      this._localRing.position.y = 0.032;
      this.root.add(this._localRing);
    }
  }

  setCastShadows(cast: boolean): void {
    this._bodyPivot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = cast;
      }
    });
  }

  setLeaderCrown(show: boolean): void {
    this._crownGroup.visible = show;
  }

  triggerHitFlash(heavy = false): void {
    this._hitFlash = heavy ? 0.22 : 0.15;
    this._squashVel -= heavy ? 6.5 : 4.2;
    this._headVx += heavy ? -9.5 : -5.0;
  }

  update(snap: PlayerSnapshot, dt: number): void {
    const alive = (snap.flags & PlayerFlag.Alive) !== 0;
    this.root.visible = alive;
    if (!alive) return;

    this._elapsed += dt;
    const grounded = (snap.flags & PlayerFlag.Grounded) !== 0;
    const stunned = (snap.flags & PlayerFlag.Stunned) !== 0;
    const grabbing = (snap.flags & PlayerFlag.Grabbing) !== 0;
    const grabbed = (snap.flags & PlayerFlag.Grabbed) !== 0;
    const running = (snap.flags & PlayerFlag.Running) !== 0;
    const climbing = (snap.flags & PlayerFlag.Climbing) !== 0;
    const slipping = (snap.flags & PlayerFlag.Slipping) !== 0;
    const sliding = (snap.flags & PlayerFlag.Sliding) !== 0;
    const invuln = (snap.flags & PlayerFlag.Invuln) !== 0;

    if (
      (snap.action === ActionType.Punch || snap.action === ActionType.HeavyPunch) &&
      this._lastAction !== snap.action
    ) {
      this._punchSide *= -1;
    }
    this._lastAction = snap.action;

    if (stunned && !this._wasStunned) {
      this._koSide = snap.hitDirX >= 0 ? 1 : -1;
      this._tiltVz += this._koSide * 9.5;
      this._tiltVx -= 6.5;
    }
    this._wasStunned = stunned;

    this.root.position.set(snap.x, snap.y - PLAYER_CENTER_OFFSET, snap.z);
    this.root.rotation.y = snap.yaw;

    this._bodyPivot.visible = !invuln || Math.floor(this._elapsed * 18) % 2 === 0;

    const feetY = snap.y - PLAYER_CENTER_OFFSET;
    const hasGround = snap.groundY > -50;
    const ringY = Math.max(0.025, snap.groundY - feetY + 0.03);
    if (this._localRing) {
      this._localRing.visible = !grabbed && !climbing && hasGround;
      if (hasGround) this._localRing.position.y = ringY + 0.005;
    }
    if (this._teamRing) {
      this._teamRing.visible = !grabbed && !climbing && hasGround;
      if (hasGround) this._teamRing.position.y = ringY;
    }

    const invDt = dt > 0.0001 ? 1 / dt : 60;
    const ax = (snap.vx - this._prevVx) * invDt;
    const az = (snap.vz - this._prevVz) * invDt;
    const sinY = Math.sin(snap.yaw);
    const cosY = Math.cos(snap.yaw);
    const localAx = ax * cosY - az * sinY;
    const localAz = ax * sinY + az * cosY;

    if (grounded && !this._wasGrounded && this._prevVy < -3.0) {
      this._squashVel -= Math.min(6.2, Math.abs(this._prevVy) * 0.48);
    } else if (!grounded && this._wasGrounded && snap.vy > 3.0) {
      this._squashVel += 4.5;
    }
    this._prevVx = snap.vx;
    this._prevVy = snap.vy;
    this._prevVz = snap.vz;
    this._wasGrounded = grounded;

    const speed = Math.hypot(snap.vx, snap.vz);
    if (grounded && speed > 0.35 && !stunned && !sliding) {
      this._walkPhase += dt * speed * (running ? 2.25 : 1.85);
    }

    let targetTiltX = Math.max(-0.34, Math.min(0.34, -localAz * 0.011));
    let targetTiltZ = Math.max(-0.34, Math.min(0.34, localAx * 0.011));
    let targetChestY = 0;
    let bodyY = 0;

    if (Math.abs(snap.spinVel) > 0.4 && (!grounded || stunned || slipping)) {
      this._tumbleAngle += snap.spinVel * dt * 0.45;
    } else {
      this._tumbleAngle *= Math.max(0, 1 - 10 * dt);
    }

    if (climbing) {
      targetTiltX = 0.22;
      targetTiltZ = Math.sin(this._elapsed * 8.5) * 0.08;
      bodyY = -0.18;
    } else if (slipping) {
      targetTiltX = -1.38;
      targetTiltZ = Math.sin(this._elapsed * 18) * 0.32;
      bodyY = 0.26;
    } else if (stunned) {
      if (grabbed) {
        targetTiltX = 0.95 + Math.sin(this._elapsed * 12) * 0.22;
        targetTiltZ = Math.cos(this._elapsed * 10) * 0.35;
        bodyY = 0.24;
      } else {
        targetTiltX = 0.35 + Math.sin(this._tumbleAngle) * 0.3;
        targetTiltZ = this._koSide * 1.42;
        bodyY = 0.28;
      }
    } else if (grabbed) {
      targetTiltX = 0.72 + Math.sin(this._elapsed * 18) * 0.2;
      targetTiltZ = Math.cos(this._elapsed * 15) * 0.32;
      bodyY = 0.2;
    } else if (sliding) {
      targetTiltX = 1.32;
      targetTiltZ = Math.sin(this._elapsed * 20) * 0.1;
      bodyY = 0.26;
    } else if (snap.action === ActionType.Dropkick) {
      targetTiltX = -1.25;
      targetTiltZ = 0;
      bodyY = 0.36;
    } else if (snap.action === ActionType.Headbutt) {
      const p = snap.actionProgress;
      targetTiltX = p < 0.25 ? -0.45 : Math.sin(p * Math.PI) * 0.95;
      bodyY = Math.sin(p * Math.PI) * 0.14;
    } else if (snap.action === ActionType.HeavyPunch) {
      const p = snap.actionProgress;
      const wind = p < 0.22 ? -0.65 * (p / 0.22) : Math.sin(((p - 0.22) / 0.78) * Math.PI) * 1.15;
      targetTiltX = 0.38;
      targetChestY = this._punchSide * wind;
      bodyY = Math.sin(p * Math.PI) * 0.18;
    } else if (snap.action === ActionType.Punch) {
      const p = Math.sin(snap.actionProgress * Math.PI);
      targetChestY = this._punchSide * 0.62 * p;
      targetTiltX += 0.16 * p;
    } else if (snap.action === ActionType.Climb) {
      targetTiltX = 0.45 * (1 - snap.actionProgress);
      bodyY = 0.15;
    } else if (running) {
      targetTiltX += 0.32;
      targetTiltZ += Math.sin(this._walkPhase) * 0.1;
      bodyY = Math.abs(Math.sin(this._walkPhase)) * 0.11;
    } else if (grounded && speed > 0.45) {
      targetTiltZ += Math.sin(this._walkPhase) * 0.065;
      bodyY = Math.abs(Math.sin(this._walkPhase)) * 0.06;
    } else {
      bodyY = Math.sin(this._elapsed * 2.8 + snap.slot) * 0.02;
    }

    const stiffness = stunned || slipping ? 52 : 135;
    const damping = stunned || slipping ? 6.2 : 12.2;
    this._tiltVx += ((targetTiltX - this._tiltX) * stiffness - this._tiltVx * damping) * dt;
    this._tiltVz += ((targetTiltZ - this._tiltZ) * stiffness - this._tiltVz * damping) * dt;
    this._tiltX += this._tiltVx * dt;
    this._tiltZ += this._tiltVz * dt;

    this._chestTwistV += ((targetChestY - this._chestTwistY) * 190 - this._chestTwistV * 14) * dt;
    this._chestTwistY += this._chestTwistV * dt;

    const hStiff = stunned ? 55 : 92;
    const hDamp = stunned ? 6.5 : 8.2;
    let hTargetX = -this._tiltVx * 0.075 + (stunned ? 0.25 : 0);
    if (snap.action === ActionType.Headbutt) {
      hTargetX += snap.actionProgress < 0.25 ? -0.55 : 0.72;
    }
    const hTargetZ = -this._tiltVz * 0.075;
    this._headVx += ((hTargetX - this._headTiltX) * hStiff - this._headVx * hDamp) * dt;
    this._headVz += ((hTargetZ - this._headTiltZ) * hStiff - this._headVz * hDamp) * dt;
    this._headTiltX += this._headVx * dt;
    this._headTiltZ += this._headVz * dt;

    this._squashVel += ((1.0 - this._squash) * 185 - this._squashVel * 13.5) * dt;
    this._squash = Math.max(0.74, Math.min(1.28, this._squash + this._squashVel * dt));
    const invSquash = 1 / Math.sqrt(this._squash);

    this._bodyPivot.position.y = bodyY;
    this._bodyPivot.rotation.set(this._tiltX, 0, this._tiltZ);
    this._bodyPivot.scale.set(invSquash, this._squash, invSquash);
    this._chestPivot.rotation.y = this._chestTwistY;
    this._headPivot.rotation.set(this._headTiltX, 0, this._headTiltZ);

    const swing =
      grounded && speed > 0.45 && !stunned && !sliding && !climbing
        ? Math.sin(this._walkPhase) * (running ? 1.1 : 0.72)
        : 0;
    let tLArmX = swing;
    let tRArmX = -swing;
    let tLArmZ = running ? 0.42 : 0.22;
    let tRArmZ = running ? -0.42 : -0.22;
    let tLForeX = running ? -0.65 : -0.25;
    let tRForeX = running ? -0.65 : -0.25;
    let tLLegX = -swing;
    let tRLegX = swing;
    let tLShinX = swing < 0 ? Math.abs(swing) * 0.75 : 0.1;
    let tRShinX = swing > 0 ? Math.abs(swing) * 0.75 : 0.1;

    if (climbing) {
      tLArmX = -2.85;
      tRArmX = -2.85;
      tLArmZ = 0.25;
      tRArmZ = -0.25;
      tLForeX = -0.45;
      tRForeX = -0.45;
      tLLegX = Math.sin(this._elapsed * 9) * 0.35;
      tRLegX = -Math.sin(this._elapsed * 9) * 0.35;
      tLShinX = 0.45;
      tRShinX = 0.45;
    } else if (slipping) {
      tLArmX = -1.6 + Math.sin(this._elapsed * 24) * 0.6;
      tRArmX = -1.6 - Math.sin(this._elapsed * 24) * 0.6;
      tLArmZ = 1.1;
      tRArmZ = -1.1;
      tLLegX = -1.25;
      tRLegX = -1.05;
      tLShinX = 0.2;
      tRShinX = 0.2;
    } else if (stunned) {
      const limp = Math.sin(this._elapsed * 6.5) * 0.18;
      tLArmX = -0.7 + limp;
      tRArmX = 0.6 - limp;
      tLArmZ = 1.15;
      tRArmZ = -1.15;
      tLForeX = -0.2;
      tRForeX = -0.2;
      tLLegX = 0.3 + limp;
      tRLegX = -0.35 - limp;
      tLShinX = 0.35;
      tRShinX = 0.2;
    } else if (grabbed) {
      const flail = Math.sin(this._elapsed * 26) * 0.95;
      tLArmX = -1.9 + flail;
      tRArmX = -1.9 - flail;
      tLArmZ = 0.8;
      tRArmZ = -0.8;
      tLForeX = -0.5;
      tRForeX = -0.5;
      tLLegX = flail * 0.9;
      tRLegX = -flail * 0.9;
      tLShinX = 0.5;
      tRShinX = 0.5;
    } else if (grabbing) {
      tLArmX = -2.25;
      tRArmX = -2.25;
      tLArmZ = -0.15;
      tRArmZ = 0.15;
      tLForeX = -0.35;
      tRForeX = -0.35;
    } else if (sliding) {
      tLArmX = -2.35;
      tRArmX = -2.35;
      tLArmZ = 0.55;
      tRArmZ = -0.55;
      tLLegX = 0.45;
      tRLegX = 0.45;
      tLShinX = 0.25;
      tRShinX = 0.25;
    } else if (snap.action === ActionType.Dropkick) {
      tLArmX = 0.95;
      tRArmX = 0.95;
      tLArmZ = 0.8;
      tRArmZ = -0.8;
      tLLegX = -1.52;
      tRLegX = -1.52;
      tLShinX = 0.05;
      tRShinX = 0.05;
    } else if (snap.action === ActionType.Headbutt) {
      tLArmX = 0.85;
      tRArmX = 0.85;
      tLArmZ = 0.72;
      tRArmZ = -0.72;
    } else if (snap.action === ActionType.HeavyPunch) {
      const p = Math.sin(snap.actionProgress * Math.PI);
      if (this._punchSide > 0) {
        tRArmX = -2.15 * p;
        tRForeX = -0.1;
        tLArmX = 0.85 * p;
      } else {
        tLArmX = -2.15 * p;
        tLForeX = -0.1;
        tRArmX = 0.85 * p;
      }
    } else if (snap.action === ActionType.Punch) {
      const p = Math.sin(snap.actionProgress * Math.PI);
      if (this._punchSide > 0) {
        tRArmX = -1.85 * p;
        tRForeX = -0.15;
      } else {
        tLArmX = -1.85 * p;
        tLForeX = -0.15;
      }
    } else if (snap.action === ActionType.Throw) {
      const p = Math.sin(snap.actionProgress * Math.PI);
      tLArmX = -2.45 + p * 1.65;
      tRArmX = -2.45 + p * 1.65;
    } else if (!grounded) {
      const flail = Math.sin(this._elapsed * 16) * 0.25;
      tLArmZ = 0.95;
      tRArmZ = -0.95;
      tLArmX = -0.4 + flail;
      tRArmX = -0.4 - flail;
      tLLegX = 0.35 + flail;
      tRLegX = -0.25 - flail;
      tLShinX = 0.5;
      tRShinX = 0.35;
    }

    const limbLerp = 1 - Math.exp(-(stunned ? 9 : 22) * dt);
    this._lArmX += (tLArmX - this._lArmX) * limbLerp;
    this._rArmX += (tRArmX - this._rArmX) * limbLerp;
    this._lArmZ += (tLArmZ - this._lArmZ) * limbLerp;
    this._rArmZ += (tRArmZ - this._rArmZ) * limbLerp;
    this._lForeX += (tLForeX - this._lForeX) * limbLerp;
    this._rForeX += (tRForeX - this._rForeX) * limbLerp;
    this._lLegX += (tLLegX - this._lLegX) * limbLerp;
    this._rLegX += (tRLegX - this._rLegX) * limbLerp;
    this._lShinX += (tLShinX - this._lShinX) * limbLerp;
    this._rShinX += (tRShinX - this._rShinX) * limbLerp;

    this._leftArm.rotation.set(this._lArmX, 0, this._lArmZ);
    this._rightArm.rotation.set(this._rArmX, 0, this._rArmZ);
    this._leftForearm.rotation.x = this._lForeX;
    this._rightForearm.rotation.x = this._rForeX;
    this._leftLeg.rotation.set(this._lLegX, 0, 0);
    this._rightLeg.rotation.set(this._rLegX, 0, 0);
    this._leftShin.rotation.x = this._lShinX;
    this._rightShin.rotation.x = this._rShinX;

    const tailFreq = running ? 15 : 6.5;
    this._tailPivot.rotation.y = Math.sin(this._elapsed * tailFreq + snap.slot) * 0.42;
    this._tailTip.rotation.y = Math.sin(this._elapsed * tailFreq + snap.slot - 0.9) * 0.48;

    if (this._leftEar && this._rightEar) {
      if (this.characterId === 'rabbit') {
        const bounce = Math.sin(this._walkPhase) * 0.22 - this._headTiltX * 0.7;
        this._leftEar.rotation.x = bounce;
        this._rightEar.rotation.x = bounce * 1.15;
      } else {
        const twitch = this._headTiltX * 0.28 + Math.sin(this._walkPhase) * 0.08;
        this._leftEar.rotation.x = twitch;
        this._rightEar.rotation.x = twitch;
      }
    }

    const showStars = stunned || slipping;
    this._starsGroup.visible = showStars;
    if (showStars) {
      this._starsGroup.rotation.y = this._elapsed * 5.2;
      this._starsGroup.position.set(this._koSide * 0.24, 0.98, 0.15);
    }

    if (this._hitFlash > 0) {
      this._hitFlash = Math.max(0, this._hitFlash - dt);
      const t = this._hitFlash / 0.18;
      this._furMat.emissive.setRGB(t * 0.85, t * 0.28, t * 0.16);
      this._jacketMat.emissive.setRGB(t * 0.7, t * 0.22, t * 0.12);
    } else {
      this._furMat.emissive.setRGB(0, 0, 0);
      this._jacketMat.emissive.setRGB(0, 0, 0);
    }
  }

  dispose(): void {
    for (const m of this._ownedMaterials) m.dispose();
  }
}
