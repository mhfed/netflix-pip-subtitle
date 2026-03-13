// Netflix PiP with Subtitles — Content Script
// Uses the Document Picture-in-Picture API (Chrome 116+)

let pipWindow = null;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "toggle_pip") {
    togglePiP();
  }
});

async function togglePiP() {
  // If PiP is already open, close it
  if (documentPictureInPicture.window) {
    documentPictureInPicture.window.close();
    return;
  }

  const video = document.querySelector("video");
  if (!video) {
    alert("Không tìm thấy video Netflix nào!");
    return;
  }

  if (!("documentPictureInPicture" in window)) {
    alert(
      "Trình duyệt không hỗ trợ Document Picture-in-Picture API. Cần Chrome 116+ hoặc Edge 116+."
    );
    return;
  }

  // Find the player container that holds both video and subtitles
  const playerContainer = video.closest(".watch-video");
  if (!playerContainer) {
    alert("Không tìm thấy container Netflix player!");
    return;
  }

  // Remember the original parent so we can restore later
  const originalParent = playerContainer.parentElement;
  const originalNextSibling = playerContainer.nextElementSibling;

  try {
    pipWindow = await documentPictureInPicture.requestWindow({
      width: Math.round(video.clientWidth / 1.5),
      height: Math.round(video.clientHeight / 1.5),
    });

    // Clone stylesheets from the main page to the PiP window
    cloneStyles(document, pipWindow.document);

    // Add custom styles for proper PiP layout
    const pipStyle = pipWindow.document.createElement("style");
    pipStyle.textContent = `
      * {
        margin: 0;
        padding: 0;
      }
      body {
        overflow: hidden;
        background: #000;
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
      /* Ensure subtitle layer stays visible and positioned correctly */
      .player-timedtext {
        position: absolute !important;
        bottom: 0 !important;
        left: 0 !important;
        right: 0 !important;
        z-index: 10 !important;
        pointer-events: none !important;
      }
    `;
    pipWindow.document.head.appendChild(pipStyle);

    // Move the player container into the PiP window
    pipWindow.document.body.appendChild(playerContainer);

    // When PiP window is closed, restore everything
    pipWindow.addEventListener("pagehide", () => {
      if (originalParent) {
        if (originalNextSibling) {
          originalParent.insertBefore(playerContainer, originalNextSibling);
        } else {
          originalParent.appendChild(playerContainer);
        }
      }
      pipWindow = null;
    });
  } catch (err) {
    console.error("Lỗi khi mở PiP:", err);
    alert("Lỗi khi mở PiP: " + err.message);
  }
}

/**
 * Clone all stylesheets from the source document to the target document.
 * Handles both same-origin (inline copy) and cross-origin (link element) sheets.
 */
function cloneStyles(sourceDoc, targetDoc) {
  [...sourceDoc.styleSheets].forEach((styleSheet) => {
    try {
      const cssRules = [...styleSheet.cssRules]
        .map((rule) => rule.cssText)
        .join("\n");
      const style = targetDoc.createElement("style");
      style.textContent = cssRules;
      targetDoc.head.appendChild(style);
    } catch (e) {
      // Cross-origin stylesheet — link it instead
      if (styleSheet.href) {
        const link = targetDoc.createElement("link");
        link.rel = "stylesheet";
        link.href = styleSheet.href;
        targetDoc.head.appendChild(link);
      }
    }
  });
}
