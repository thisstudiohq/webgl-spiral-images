import imagesLoaded from "imagesloaded";
import { SpiralScene } from "./webgl/spiral-scene.js";

function updateControlsForMode({ toggleButton, hintElement, mode }) {
  const isGallery = mode === "gallery";

  if (toggleButton) {
    toggleButton.textContent = isGallery ? "Spiral view" : "Gallery view";
    toggleButton.setAttribute("aria-pressed", String(isGallery));
  }

  if (hintElement) {
    hintElement.textContent = isGallery ? "Scroll to explore" : "Drag to spin";
  }
}

function showStatusMessage(statusElement, message) {
  if (!statusElement) return;
  statusElement.textContent = message;
  statusElement.hidden = false;
}

function enableFallbackView({ statusElement, toggleButton, message }) {
  document.body.classList.remove("has-webgl");
  if (toggleButton) {
    toggleButton.hidden = true;
  }
  if (message) {
    showStatusMessage(statusElement, message);
  }
}

function init() {
  const stage = document.getElementById("webgl-stage");
  const fallbackContainer = document.querySelector("[data-gallery-fallback]");
  const toggleButton = document.querySelector("[data-view-toggle]");
  const hintElement = document.querySelector("[data-interaction-hint]");
  const statusElement = document.querySelector("[data-stage-status]");

  if (!stage || !fallbackContainer) {
    return;
  }

  const imageElements = Array.from(fallbackContainer.querySelectorAll("img"));
  const loadedImages = imageElements.filter((img) => img.complete && img.naturalWidth > 0);

  if (loadedImages.length === 0) {
    enableFallbackView({
      statusElement,
      toggleButton,
      message: "Unable to load gallery images.",
    });
    return;
  }

  let scene = null;

  try {
    scene = new SpiralScene({
      container: stage,
      images: loadedImages,
      onModeChange: (mode) => updateControlsForMode({ toggleButton, hintElement, mode }),
      onError: () =>
        enableFallbackView({
          statusElement,
          toggleButton,
          message: "WebGL context lost — showing standard gallery.",
        }),
    });

    document.body.classList.add("has-webgl");
  } catch {
    console.error("WebGL initialization failed; falling back to static gallery.");
    enableFallbackView({
      statusElement,
      toggleButton,
      message: "WebGL unavailable — showing standard gallery.",
    });
    return;
  }

  if (toggleButton) {
    toggleButton.addEventListener("click", () => {
      scene.toggleMode();
    });
  }

  window.addEventListener("beforeunload", () => {
    scene.destroy();
  });
}

imagesLoaded(document.body, () => {
  document.body.classList.remove("loading");
  init();
});
