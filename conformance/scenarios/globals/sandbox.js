// What the sandbox has, and the web and Node APIs it doesn't.
function scenario() {
  var names = [
    "atob", "btoa", "console", "setTimeout", "setInterval", "clearTimeout", "clearInterval", "queueMicrotask", "performance",
    "fetch", "XMLHttpRequest", "URL", "URLSearchParams", "TextEncoder", "TextDecoder", "crypto", "structuredClone",
    "AbortController", "Headers", "Request", "Response", "Blob", "FormData", "WebSocket", "setImmediate",
    "Buffer", "process", "require", "module", "global", "window", "self", "document", "navigator", "Intl", "WebAssembly"
  ];
  var has = {};
  names.forEach(function (name) {
    has[name] = typeof globalThis[name];
  });
  return has;
}
