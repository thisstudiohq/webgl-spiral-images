export const SCENE_CONFIG = {
  cameraFov: 45,
  cameraZ: 5,
  defaultImageAspect: 1456 / 816,
  planeWidthSegments: 32,
  planeHeightSegments: 24,

  // Spiral phase geometry (fractions of viewport world dimensions)
  spiralCardWidthRatio: 0.12,
  spiralCardMaxWidthRatio: 0.24,
  spiralRadiusMultiplier: 0.66,
  spiralTurns: 1,
  spiralGroupTiltX: 0.44,
  spiralGroupTiltZ: -0.18,
  spiralSpinSpeed: 1.55,
  spiralDragSensitivity: 0.006,

  // Vertical gallery layout (fractions of viewport world dimensions)
  galleryCardWidthDesktop: 0.42,
  galleryCardWidthMobile: 0.82,
  galleryTopOffsetRatio: 0.04,
  galleryGapRatio: 0.11,
  mobileBreakpointPx: 768,

  // Multi-stage drop & unfurl transition timings
  introHoldSeconds: 3.4,
  dropDuration: 1.35,
  dropStagger: 0.055,
  unfurlOffset: 0.42,
  unfurlDuration: 1.5,
  unfurlStagger: 0.06,
  settleOffset: 1.05,
  settleDuration: 1.35,
  settleStagger: 0.045,

  // Drop arrival & physics
  dropArrivalOffsetRatio: 0.24,
  dropArrivalGapTighten: 0.35,
  dropArrivalDepthOffset: 0.2,
  dropVelocityClamp: 1.8,

  // Gallery scroll physics
  wheelSpeedMultiplier: 0.0024,
  touchSpeedMultiplier: 0.0055,
  keyboardScrollStepRatio: 0.65,
  velocityClamp: 1.6,
};
