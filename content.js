// Netflix PiP with Subtitles — Content Script
// Uses the Document Picture-in-Picture API (Chrome 116+)
// Includes event bridging so Netflix controls work inside the PiP window.

let pipWindow = null;
let originalParent = null;
let nextSibling = null;

chrome.runtime.onMessage.addListener((request) => {
  if (request.action === "toggle_pip") {
    if (pipWindow) {
      pipWindow.close();
    } else {
      startPiP();
    }
  }
});

async function startPiP() {
  if (!("documentPictureInPicture" in window)) {
    alert(
      "Trình duyệt không hỗ trợ Document Picture-in-Picture API.\nCần Chrome 116+ hoặc Edge 116+."
    );
    return;
  }

  const playerContainer = document.querySelector(".watch-video");
  const video = document.querySelector("video");

  if (!playerContainer || !video) {
    alert("Hãy mở một bộ phim trước khi bật PiP nhé!");
    return;
  }

  // Save original position for restoration on PiP close
  originalParent = playerContainer.parentElement;
  nextSibling = playerContainer.nextSibling;

  try {
    pipWindow = await window.documentPictureInPicture.requestWindow({
      width: Math.round(video.clientWidth / 1.5),
      height: Math.round(video.clientHeight / 1.5),
    });

    // Copy all stylesheets so the UI renders correctly in PiP
    copyStyles(pipWindow);

    // Move the player (video + subtitles + controls) into the PiP window
    pipWindow.document.body.append(playerContainer);

    // --- EVENT BRIDGE ---
    // Netflix attaches event listeners on the main window/document via delegation.
    // Events inside the PiP window never reach those listeners, so we proxy them back.
    const bridgedEvents = ["click", "mousedown", "mouseup", "keydown", "keyup"];
    bridgedEvents.forEach((eventType) => {
      pipWindow.addEventListener(
        eventType,
        (event) => {
          // Re-dispatch a cloned event on the main window
          const proxiedEvent = new event.constructor(event.type, event);
          window.dispatchEvent(proxiedEvent);

          // For keyboard events, also dispatch directly on the video element
          // so Space (pause), arrow keys (seek), etc. work
          if (eventType === "keydown" || eventType === "keyup") {
            video.dispatchEvent(
              new KeyboardEvent(event.type, {
                key: event.key,
                code: event.code,
                keyCode: event.keyCode,
                which: event.which,
                bubbles: true,
              })
            );
          }
        },
        { capture: true }
      );
    });

    // PiP-specific layout styles
    const style = pipWindow.document.createElement("style");
    style.textContent = `
      body {
        margin: 0;
        background: #000;
        overflow: hidden;
      }
      .watch-video {
        width: 100vw !important;
        height: 100vh !important;
        position: relative !important;
      }
      video {
        width: 100% !important;
        height: 100% !important;
        object-fit: contain !important;
      }
      /* Keep Netflix player controls interactive */
      .back-container,
      .nf-player-controls-template {
        pointer-events: auto !important;
      }
      /* Subtitles: always visible, positioned at bottom */
      .player-timedtext {
        position: absolute !important;
        bottom: 0 !important;
        left: 0 !important;
        right: 0 !important;
        z-index: 10 !important;
        pointer-events: none !important;
      }
    `;
    pipWindow.document.head.append(style);

    // Restore player to original position when PiP window closes
    pipWindow.addEventListener("pagehide", () => {
      if (originalParent) {
        if (nextSibling) {
          originalParent.insertBefore(playerContainer, nextSibling);
        } else {
          originalParent.append(playerContainer);
        }
      }
      pipWindow = null;
    });
  } catch (err) {
    console.error("PiP Error:", err);
    alert("Lỗi khi mở PiP: " + err.message);
  }
}

/**
 * Clone all stylesheets from the main page into the PiP window.
 * Same-origin sheets are inlined; cross-origin sheets are linked.
 */
function copyStyles(targetWindow) {
  Array.from(document.styleSheets).forEach((styleSheet) => {
    try {
      const cssRules = Array.from(styleSheet.cssRules)
        .map((rule) => rule.cssText)
        .join("\n");
      const styleEl = targetWindow.document.createElement("style");
      styleEl.textContent = cssRules;
      targetWindow.document.head.appendChild(styleEl);
    } catch (e) {
      // Cross-origin stylesheet — link it instead
      if (styleSheet.href) {
        const linkEl = targetWindow.document.createElement("link");
        linkEl.rel = "stylesheet";
        linkEl.href = styleSheet.href;
        targetWindow.document.head.appendChild(linkEl);
      }
    }
  });
}
