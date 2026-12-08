import gsap from "gsap";
import normalizeWheel from "normalize-wheel";
import { Camera, Plane, Renderer, Transform } from "ogl";
import { SCENE_CONFIG } from "../config/gallery.js";
import AutoBind from "../utils/bind.js";
import { clamp } from "../utils/math.js";
import {
  clampScroll,
  computeGalleryBounds,
  getResponsiveCardSizes,
  getViewportWorldSize,
} from "./layout.js";
import { MediaPlane } from "./media.js";

const SPIRAL_MODES = {
  SPIRAL: "spiral",
  GALLERY: "gallery",
};

const MAX_DELTA_SECONDS = 0.05;
const SPIRAL_DAMPING_RATE = 5.5;
const GALLERY_LERP_RATE = 7.5;

export class SpiralScene {
  constructor({ container, images, onModeChange, onError }) {
    AutoBind(this);

    this.container = container;
    this.images = images;
    this.onModeChange = onModeChange;
    this.onError = onError;

    this.mode = SPIRAL_MODES.SPIRAL;
    this.prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    this.screen = { width: window.innerWidth, height: window.innerHeight };
    this.viewport = { width: 1, height: 1, aspect: 1 };
    this.cardSizes = null;
    this.galleryBounds = { firstCardY: 0, stepY: 1, maxScroll: 0 };

    this.spinAngle = 0;
    this.spinVelocityOffset = 0;
    this.spinControl = { speedMultiplier: 1 };

    this.scroll = { current: 0, target: 0, velocity: 0 };
    this.pointer = { isDown: false, lastX: 0, lastY: 0 };

    this.rafId = null;
    this.elapsedTime = 0;
    this.lastFrameTime = performance.now();
    this.introDelayCall = null;
    this.morphTimeline = null;
    this.isDestroyed = false;

    this.initRenderer();
    this.initCamera();
    this.initScene();
    this.initMedias();
    this.handleResize();
    this.bindEvents();
    this.startIntroSequence();
    this.animate();
  }

  initRenderer() {
    this.renderer = new Renderer({
      alpha: true,
      antialias: true,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      powerPreference: "high-performance",
    });

    if (!this.renderer.gl) {
      throw new Error("WebGL context could not be created.");
    }

    this.gl = this.renderer.gl;
    this.gl.clearColor(0, 0, 0, 0);
    this.canvas = this.gl.canvas;
    this.canvas.className = "webgl-canvas";
    this.canvas.setAttribute("aria-hidden", "true");
    this.container.appendChild(this.canvas);
  }

  initCamera() {
    this.camera = new Camera(this.gl, {
      fov: SCENE_CONFIG.cameraFov,
      near: 0.1,
      far: 100,
    });
    this.camera.position.z = SCENE_CONFIG.cameraZ;
  }

  initScene() {
    this.scene = new Transform();
    this.planeGeometry = new Plane(this.gl, {
      widthSegments: SCENE_CONFIG.planeWidthSegments,
      heightSegments: SCENE_CONFIG.planeHeightSegments,
    });
  }

  initMedias() {
    this.medias = this.images.map(
      (imageElement, index) =>
        new MediaPlane({
          gl: this.gl,
          geometry: this.planeGeometry,
          scene: this.scene,
          imageElement,
          index,
          total: this.images.length,
        })
    );
  }

  startIntroSequence() {
    if (this.prefersReducedMotion) {
      this.medias.forEach((media) => {
        media.alpha = 1;
        media.setProgressImmediate(1);
      });
      this.spinControl.speedMultiplier = 0;
      this.setMode(SPIRAL_MODES.GALLERY);
      return;
    }

    gsap.to(this.medias, {
      alpha: 1,
      duration: 0.7,
      stagger: 0.04,
      ease: "power2.out",
    });

    this.setMode(SPIRAL_MODES.SPIRAL);

    this.introDelayCall = gsap.delayedCall(SCENE_CONFIG.introHoldSeconds, () => {
      if (this.mode === SPIRAL_MODES.SPIRAL) {
        this.transitionToGallery();
      }
    });
  }

  cancelPendingTransitions() {
    if (this.introDelayCall) {
      this.introDelayCall.kill();
      this.introDelayCall = null;
    }
    if (this.morphTimeline) {
      this.morphTimeline.kill();
      this.morphTimeline = null;
    }
  }

  setMode(nextMode) {
    this.mode = nextMode;
    this.canvas.dataset.mode = nextMode;
    if (typeof this.onModeChange === "function") {
      this.onModeChange(nextMode);
    }
  }

  toggleMode() {
    if (this.mode === SPIRAL_MODES.SPIRAL) {
      this.transitionToGallery();
      return;
    }

    this.transitionToSpiral();
  }

  transitionToGallery() {
    this.cancelPendingTransitions();
    this.setMode(SPIRAL_MODES.GALLERY);
    this.scroll.target = 0;
    this.scroll.current = 0;

    if (this.prefersReducedMotion) {
      this.medias.forEach((media) => media.setProgressImmediate(1));
      this.spinControl.speedMultiplier = 0;
      return;
    }

    this.morphTimeline = gsap.timeline();
    this.morphTimeline
      .to(
        this.spinControl,
        {
          speedMultiplier: 0,
          duration: SCENE_CONFIG.dropDuration * 0.9,
          ease: "power2.out",
        },
        0
      )
      .to(
        this.medias,
        {
          dropProgress: 1,
          duration: SCENE_CONFIG.dropDuration,
          stagger: SCENE_CONFIG.dropStagger,
          ease: "power3.inOut",
        },
        0
      )
      .to(
        this.medias,
        {
          unfurlProgress: 1,
          duration: SCENE_CONFIG.unfurlDuration,
          stagger: SCENE_CONFIG.unfurlStagger,
          ease: "expo.inOut",
        },
        SCENE_CONFIG.unfurlOffset
      )
      .to(
        this.medias,
        {
          settleProgress: 1,
          duration: SCENE_CONFIG.settleDuration,
          stagger: SCENE_CONFIG.settleStagger,
          ease: "power3.out",
        },
        SCENE_CONFIG.settleOffset
      );
  }

  transitionToSpiral() {
    this.cancelPendingTransitions();
    this.setMode(SPIRAL_MODES.SPIRAL);
    this.scroll.target = 0;

    if (this.prefersReducedMotion) {
      this.medias.forEach((media) => media.setProgressImmediate(0));
      this.spinControl.speedMultiplier = 0;
      return;
    }

    this.morphTimeline = gsap.timeline();
    this.morphTimeline
      .to(
        this.medias,
        {
          settleProgress: 0,
          duration: SCENE_CONFIG.settleDuration * 0.65,
          stagger: { each: SCENE_CONFIG.settleStagger * 0.8, from: "end" },
          ease: "power2.inOut",
        },
        0
      )
      .to(
        this.medias,
        {
          unfurlProgress: 0,
          duration: SCENE_CONFIG.unfurlDuration * 0.85,
          stagger: { each: SCENE_CONFIG.unfurlStagger * 0.85, from: "end" },
          ease: "expo.inOut",
        },
        0.1
      )
      .to(
        this.medias,
        {
          dropProgress: 0,
          duration: SCENE_CONFIG.dropDuration * 0.9,
          stagger: { each: SCENE_CONFIG.dropStagger * 0.85, from: "end" },
          ease: "power3.inOut",
        },
        0.3
      )
      .to(
        this.spinControl,
        {
          speedMultiplier: 1,
          duration: SCENE_CONFIG.dropDuration * 0.85,
          ease: "power2.inOut",
        },
        0.35
      );
  }

  bindEvents() {
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("wheel", this.handleWheel, { passive: false });
    window.addEventListener("keydown", this.handleKeyDown);

    this.canvas.addEventListener("pointerdown", this.handlePointerDown);
    window.addEventListener("pointermove", this.handlePointerMove);
    window.addEventListener("pointerup", this.handlePointerUp);
    window.addEventListener("pointercancel", this.handlePointerUp);
    this.canvas.addEventListener("webglcontextlost", this.handleContextLost, false);
  }

  handleResize() {
    this.screen.width = window.innerWidth;
    this.screen.height = window.innerHeight;

    this.renderer.setSize(this.screen.width, this.screen.height);
    this.camera.perspective({
      aspect: this.screen.width / Math.max(this.screen.height, 1),
    });

    this.viewport = getViewportWorldSize(
      this.screen.width,
      this.screen.height,
      SCENE_CONFIG.cameraFov,
      this.camera.position.z
    );

    const firstImage = this.images[0];
    const imageAspect =
      firstImage && firstImage.naturalWidth && firstImage.naturalHeight
        ? firstImage.naturalWidth / firstImage.naturalHeight
        : SCENE_CONFIG.defaultImageAspect;

    this.cardSizes = getResponsiveCardSizes(this.viewport, this.screen.width, imageAspect);
    this.galleryBounds = computeGalleryBounds({
      total: this.medias.length,
      cardSizes: this.cardSizes,
      viewport: this.viewport,
    });

    this.scroll.target = clampScroll(this.scroll.target, this.galleryBounds.maxScroll);
    this.scroll.current = clampScroll(this.scroll.current, this.galleryBounds.maxScroll);
  }

  handleWheel(event) {
    event.preventDefault();
    const { pixelY } = normalizeWheel(event);

    if (this.mode === SPIRAL_MODES.GALLERY) {
      const nextTarget = this.scroll.target + pixelY * SCENE_CONFIG.wheelSpeedMultiplier;
      this.scroll.target = clampScroll(nextTarget, this.galleryBounds.maxScroll);
      return;
    }

    this.spinVelocityOffset += pixelY * 0.004;
  }

  handlePointerDown(event) {
    this.pointer.isDown = true;
    this.pointer.lastX = event.clientX;
    this.pointer.lastY = event.clientY;
    this.canvas.classList.add("is-dragging");
  }

  handlePointerMove(event) {
    if (!this.pointer.isDown) return;

    const deltaX = event.clientX - this.pointer.lastX;
    const deltaY = event.clientY - this.pointer.lastY;
    this.pointer.lastX = event.clientX;
    this.pointer.lastY = event.clientY;

    if (this.mode === SPIRAL_MODES.GALLERY) {
      const nextTarget = this.scroll.target - deltaY * SCENE_CONFIG.touchSpeedMultiplier;
      this.scroll.target = clampScroll(nextTarget, this.galleryBounds.maxScroll);
      return;
    }

    this.spinAngle += deltaX * SCENE_CONFIG.spiralDragSensitivity;
    this.spinVelocityOffset = deltaX * 0.04;
  }

  handlePointerUp() {
    if (!this.pointer.isDown) return;
    this.pointer.isDown = false;
    this.canvas.classList.remove("is-dragging");
  }

  handleKeyDown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const activeTag = document.activeElement?.tagName;
    const isInteractiveFocus = activeTag === "BUTTON" || activeTag === "A";

    if (event.code === "Space" && !isInteractiveFocus) {
      event.preventDefault();
      this.toggleMode();
      return;
    }

    if (this.mode !== SPIRAL_MODES.GALLERY) return;

    const step = this.galleryBounds.stepY * SCENE_CONFIG.keyboardScrollStepRatio;

    if (event.key === "ArrowDown" || event.key === "PageDown") {
      event.preventDefault();
      this.scroll.target = clampScroll(this.scroll.target + step, this.galleryBounds.maxScroll);
    } else if (event.key === "ArrowUp" || event.key === "PageUp") {
      event.preventDefault();
      this.scroll.target = clampScroll(this.scroll.target - step, this.galleryBounds.maxScroll);
    } else if (event.key === "Home") {
      event.preventDefault();
      this.scroll.target = 0;
    } else if (event.key === "End") {
      event.preventDefault();
      this.scroll.target = this.galleryBounds.maxScroll;
    }
  }

  handleContextLost(event) {
    event.preventDefault();
    this.destroy();
    if (typeof this.onError === "function") {
      this.onError(new Error("WebGL rendering context was lost."));
    }
  }

  animate(now = performance.now()) {
    if (this.isDestroyed) return;

    const dt = Math.min((now - this.lastFrameTime) / 1000, MAX_DELTA_SECONDS);
    this.lastFrameTime = now;
    this.elapsedTime += dt;

    let currentSpinSpeed = 0;
    if (!this.prefersReducedMotion) {
      const baseSpin = SCENE_CONFIG.spiralSpinSpeed * this.spinControl.speedMultiplier;
      currentSpinSpeed = baseSpin + this.spinVelocityOffset;
      this.spinAngle += currentSpinSpeed * dt;
      this.spinVelocityOffset *= Math.exp(-SPIRAL_DAMPING_RATE * dt);
    }

    const previousScroll = this.scroll.current;
    const smoothing = 1 - Math.exp(-GALLERY_LERP_RATE * dt);
    this.scroll.current += (this.scroll.target - this.scroll.current) * smoothing;

    const rawVelocity = dt > 0 ? (this.scroll.current - previousScroll) / dt : 0;
    this.scroll.velocity = clamp(
      -SCENE_CONFIG.velocityClamp,
      SCENE_CONFIG.velocityClamp,
      rawVelocity * 0.25
    );

    for (let i = 0; i < this.medias.length; i += 1) {
      this.medias[i].update({
        time: this.elapsedTime,
        dt,
        spinAngle: this.spinAngle,
        spinSpeed: currentSpinSpeed,
        scrollY: this.scroll.current,
        scrollVelocity: this.scroll.velocity,
        cardSizes: this.cardSizes,
        galleryBounds: this.galleryBounds,
        tiltX: SCENE_CONFIG.spiralGroupTiltX,
        tiltZ: SCENE_CONFIG.spiralGroupTiltZ,
      });
    }

    this.renderer.render({
      scene: this.scene,
      camera: this.camera,
    });

    this.rafId = window.requestAnimationFrame(this.animate);
  }

  destroy() {
    if (this.isDestroyed) return;
    this.isDestroyed = true;

    this.cancelPendingTransitions();
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("wheel", this.handleWheel);
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("pointermove", this.handlePointerMove);
    window.removeEventListener("pointerup", this.handlePointerUp);
    window.removeEventListener("pointercancel", this.handlePointerUp);

    if (this.canvas) {
      this.canvas.removeEventListener("pointerdown", this.handlePointerDown);
      this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
      this.canvas.remove();
    }

    this.medias.forEach((media) => media.destroy());
    this.medias = [];
  }
}
