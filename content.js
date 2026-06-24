// Runs in Chrome's isolated world — only job is to inject inject.js into the page context
if (!document.getElementById('tt-privacy-injected')) {
  const s = document.createElement('script');
  s.id = 'tt-privacy-injected';
  s.src = chrome.runtime.getURL('inject.js');
  document.head.appendChild(s);
}
