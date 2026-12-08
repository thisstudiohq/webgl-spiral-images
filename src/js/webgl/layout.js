import { SCENE_CONFIG } from "../config/gallery.js";
import { clamp, lerp } from "../utils/math.js";

const TWO_PI = Math.PI * 2;

export function getViewportWorldSize(screenWidth, screenHeight, fovDegrees, cameraZ) {
  const aspect = screenWidth / Math.max(screenHeight, 1);
  const fovRadians = (fovDegrees * Math.PI) / 180;
  const height = 2 * Math.tan(fovRadians / 2) * cameraZ;
  const width = height * aspect;

  return { width, height, aspect };
}

export function getResponsiveCardSizes(viewport, screenWidth, imageAspect = SCENE_CONFIG.defaultImageAspect) {
  const isMobile = screenWidth <= SCENE_CONFIG.mobileBreakpointPx;

  const galleryWidthRatio = isMobile
    ? SCENE_CONFIG.galleryCardWidthMobile
    : SCENE_CONFIG.galleryCardWidthDesktop;
  const maxGalleryWidth = viewport.width * galleryWidthRatio;
  const maxGalleryHeight = viewport.height * 0.56;

  let galleryWidth = maxGalleryWidth;
  let galleryHeight = galleryWidth / imageAspect;
  if (galleryHeight > maxGalleryHeight) {
    galleryHeight = maxGalleryHeight;
    galleryWidth = galleryHeight * imageAspect;
  }

  const baseSpiralWidth = isMobile
    ? viewport.width * SCENE_CONFIG.spiralCardMaxWidthRatio
    : Math.min(viewport.width * SCENE_CONFIG.spiralCardWidthRatio, viewport.height * 0.22);
  const spiralWidth = baseSpiralWidth;
  const spiralHeight = spiralWidth / imageAspect;

  const galleryGap = galleryHeight * SCENE_CONFIG.galleryGapRatio * 2.2;

  return {
    spiral: { width: spiralWidth, height: spiralHeight },
    gallery: { width: galleryWidth, height: galleryHeight },
    galleryGap,
  };
}

export function applySpiralTilt(position, tiltX, tiltZ) {
  const cosX = Math.cos(tiltX);
  const sinX = Math.sin(tiltX);
  const yAfterX = position.y * cosX - position.z * sinX;
  const zAfterX = position.y * sinX + position.z * cosX;

  const cosZ = Math.cos(tiltZ);
  const sinZ = Math.sin(tiltZ);
  return {
    x: position.x * cosZ - yAfterX * sinZ,
    y: position.x * sinZ + yAfterX * cosZ,
    z: zAfterX,
  };
}

export function computeSpiralCardTransform({
  index,
  total,
  spinAngle,
  cardSizes,
  tiltX = SCENE_CONFIG.spiralGroupTiltX,
  tiltZ = SCENE_CONFIG.spiralGroupTiltZ,
}) {
  const angleStep = (TWO_PI * SCENE_CONFIG.spiralTurns) / total;
  const angle = index * angleStep + spinAngle;
  const radius = cardSizes.spiral.width * SCENE_CONFIG.spiralRadiusMultiplier;

  const localPosition = {
    x: Math.cos(angle) * radius,
    y: 0,
    z: Math.sin(angle) * radius,
  };

  return {
    position: applySpiralTilt(localPosition, tiltX, tiltZ),
    rotation: {
      tiltX,
      tiltZ,
      localY: -angle,
    },
    scale: {
      x: cardSizes.spiral.width,
      y: cardSizes.spiral.height,
    },
  };
}

export function computeGalleryBounds({ total, cardSizes, viewport }) {
  const cardHeight = cardSizes.gallery.height;
  const stepY = cardHeight + cardSizes.galleryGap;
  const firstCardY = viewport.height * SCENE_CONFIG.galleryTopOffsetRatio;
  const totalSpan = Math.max(0, (total - 1) * stepY);

  return {
    firstCardY,
    stepY,
    maxScroll: totalSpan,
  };
}

export function computeGalleryCardTransform({ index, scrollY, cardSizes, galleryBounds }) {
  const y = galleryBounds.firstCardY - index * galleryBounds.stepY + scrollY;

  return {
    position: {
      x: 0,
      y,
      z: 0,
    },
    rotation: {
      x: 0,
      y: 0,
      z: 0,
    },
    scale: {
      x: cardSizes.gallery.width,
      y: cardSizes.gallery.height,
    },
  };
}

export function computeMorphedCardTransform({
  index,
  spiral,
  gallery,
  cardSizes,
  dropProgress,
  unfurlProgress,
  settleProgress,
}) {
  const unsettleWeight = 1 - settleProgress;
  const arrivalOffsetY =
    cardSizes.gallery.height * SCENE_CONFIG.dropArrivalOffsetRatio * unsettleWeight +
    index * cardSizes.galleryGap * SCENE_CONFIG.dropArrivalGapTighten * unsettleWeight;
  const targetY = gallery.position.y + arrivalOffsetY;

  const arrivalDepthZ =
    SCENE_CONFIG.dropArrivalDepthOffset * unfurlProgress * unsettleWeight;

  const position = {
    x: lerp(spiral.position.x, gallery.position.x, dropProgress),
    y: lerp(spiral.position.y, targetY, dropProgress),
    z: lerp(spiral.position.z, gallery.position.z, dropProgress) + arrivalDepthZ,
  };

  const scale = {
    x: lerp(spiral.scale.x, gallery.scale.x, unfurlProgress),
    y: lerp(spiral.scale.y, gallery.scale.y, unfurlProgress),
  };

  const dropPitchX =
    Math.sin(unfurlProgress * Math.PI) * -0.16 +
    unfurlProgress * unsettleWeight * -0.045;
  const dropTiltZ = unfurlProgress * unsettleWeight * -0.025;

  return {
    position,
    scale,
    dropPitchX,
    dropTiltZ,
    windStrength: clamp(0, 1, 1 - unfurlProgress),
  };
}

export function clampScroll(targetScroll, maxScroll) {
  return clamp(0, Math.max(0, maxScroll), targetScroll);
}
