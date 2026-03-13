// Service worker: listen for extension icon click and forward to content script
chrome.action.onClicked.addListener((tab) => {
  chrome.tabs.sendMessage(tab.id, { action: "toggle_pip" });
});
