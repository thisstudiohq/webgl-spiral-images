import { Mesh, Program, Quat, Texture } from "ogl";
import { SCENE_CONFIG } from "../config/gallery.js";
import fragmentShader from "../shaders/plane.frag.glsl";
import vertexShader from "../shaders/plane.vert.glsl";
import { clamp } from "../utils/math.js";
import {
  computeGalleryCardTransform,
  computeMorphedCardTransform,
  computeSpiralCardTransform,
} from "./layout.js";

const PHASE_STEP = 0.85;
const DROP_VELOCITY_DAMPING = 9;
const DROP_VELOCITY_SCALE = 0.32;

export class MediaPlane {
  constructor({ gl, geometry, scene, imageElement, index, total }) {
    this.gl = gl;
    this.index = index;
    this.total = total;
    this.imageElement = imageElement;

    this.dropProgress = 0;
    this.unfurlProgress = 0;
    this.settleProgress = 0;
    this.alpha = 0;

    this.previousY = null;
    this.dropVelocity = 0;

    this.spiralQuat = new Quat();
    this.targetQuat = new Quat();

    this.texture = this.createTexture(imageElement);
    this.program = this.createProgram();
    this.mesh = new Mesh(this.gl, {
      geometry,
      program: this.program,
    });
    this.mesh.setParent(scene);

    this.bindImageEvents(imageElement);
  }

  createTexture(imageElement) {
    const texture = new Texture(this.gl, {
      generateMipmaps: true,
      minFilter: this.gl.LINEAR_MIPMAP_LINEAR,
      magFilter: this.gl.LINEAR,
      anisotropy: 4,
    });

    if (imageElement.complete && imageElement.naturalWidth > 0) {
      texture.image = imageElement;
    }

    return texture;
  }

  createProgram() {
    const naturalWidth = this.imageElement.naturalWidth || 1456;
    const naturalHeight = this.imageElement.naturalHeight || 816;

    return new Program(this.gl, {
      vertex: vertexShader,
      fragment: fragmentShader,
      cullFace: false,
      transparent: true,
      depthTest: true,
      depthWrite: true,
      uniforms: {
        tMap: { value: this.texture },
        uImageSizes: { value: [naturalWidth, naturalHeight] },
        uPlaneSizes: { value: [1, 1] },
        uTime: { value: 0 },
        uPhase: { value: this.index * PHASE_STEP },
        uWindStrength: { value: 1 },
        uSpinSpeed: { value: 0 },
        uDropVelocity: { value: 0 },
        uScrollVelocity: { value: 0 },
        uMorph: { value: 0 },
        uAlpha: { value: 0 },
      },
    });
  }

  bindImageEvents(imageElement) {
    this.handleImageLoad = () => {
      this.texture.image = imageElement;
      this.program.uniforms.uImageSizes.value = [
        imageElement.naturalWidth || 1456,
        imageElement.naturalHeight || 816,
      ];
    };

    if (imageElement.complete && imageElement.naturalWidth > 0) {
      this.handleImageLoad();
      return;
    }

    imageElement.addEventListener("load", this.handleImageLoad, { once: true });
  }

  setProgressImmediate(progress) {
    this.dropProgress = progress;
    this.unfurlProgress = progress;
    this.settleProgress = progress;
    this.dropVelocity = 0;
  }

  updateDropVelocity(nextY, dt) {
    if (this.previousY === null || dt <= 0) {
      this.previousY = nextY;
      this.dropVelocity = 0;
      return;
    }

    const isTransitionActive =
      this.dropProgress > 0.001 && this.settleProgress < 0.999;
    const rawVelocity = isTransitionActive ? (nextY - this.previousY) / dt : 0;
    const targetVelocity = clamp(
      -SCENE_CONFIG.dropVelocityClamp,
      SCENE_CONFIG.dropVelocityClamp,
      rawVelocity * DROP_VELOCITY_SCALE
    );

    const damping = 1 - Math.exp(-DROP_VELOCITY_DAMPING * dt);
    this.dropVelocity += (targetVelocity - this.dropVelocity) * damping;
    this.previousY = nextY;
  }

  update({
    time,
    dt,
    spinAngle,
    spinSpeed,
    scrollY,
    scrollVelocity,
    cardSizes,
    galleryBounds,
    tiltX,
    tiltZ,
  }) {
    const spiral = computeSpiralCardTransform({
      index: this.index,
      total: this.total,
      spinAngle,
      cardSizes,
      tiltX,
      tiltZ,
    });

    const gallery = computeGalleryCardTransform({
      index: this.index,
      scrollY,
      cardSizes,
      galleryBounds,
    });

    const morphed = computeMorphedCardTransform({
      index: this.index,
      spiral,
      gallery,
      cardSizes,
      dropProgress: this.dropProgress,
      unfurlProgress: this.unfurlProgress,
      settleProgress: this.settleProgress,
    });

    this.updateDropVelocity(morphed.position.y, dt);

    this.mesh.position.set(morphed.position.x, morphed.position.y, morphed.position.z);
    this.mesh.scale.set(morphed.scale.x, morphed.scale.y, 1);

    this.spiralQuat
      .identity()
      .rotateZ(spiral.rotation.tiltZ)
      .rotateX(spiral.rotation.tiltX)
      .rotateY(spiral.rotation.localY);

    this.targetQuat
      .identity()
      .rotateZ(morphed.dropTiltZ)
      .rotateX(morphed.dropPitchX);

    this.mesh.quaternion
      .copy(this.spiralQuat)
      .slerp(this.targetQuat, this.unfurlProgress);

    this.program.uniforms.uPlaneSizes.value = [morphed.scale.x, morphed.scale.y];
    this.program.uniforms.uTime.value = time;
    this.program.uniforms.uWindStrength.value = morphed.windStrength;
    this.program.uniforms.uSpinSpeed.value = spinSpeed;
    this.program.uniforms.uDropVelocity.value = this.dropVelocity;
    this.program.uniforms.uScrollVelocity.value = scrollVelocity;
    this.program.uniforms.uMorph.value = this.unfurlProgress;
    this.program.uniforms.uAlpha.value = this.alpha;
  }

  destroy() {
    this.imageElement.removeEventListener("load", this.handleImageLoad);
    this.mesh.setParent(null);
    this.program.remove();
    if (this.texture.texture) {
      this.gl.deleteTexture(this.texture.texture);
    }
  }
}
