/*! Last Contact | (c) 2026 Mikhail Kravchenko | https://michael0xf.github.io/lastcontact/ | MIT License */
(function (global) {
  "use strict";

  const COLOR_COUNT = 7;
  const VIEWER_VERSION = 48;
  let started = false;

  const styleText = `
    .doc-page { padding-top: 0; margin: 0 0 8px; }
    .doc-page + .doc-page { border-top: 1px solid rgba(232, 232, 232, 0.12); padding-top: 4px; }
    .page-label { text-align: center; font-size: 0.78em; line-height: inherit; color: cyan !important; margin: 0 0 2px; opacity: 0.62; }
    pre { margin: 0; font: inherit; tab-size: 4; }
    .text-block { --line-gutter-width: 6ch; --line-gutter-gap: 0.5ch; white-space: pre-wrap; overflow-wrap: break-word; }
    .text-block.line-numbered { white-space: normal; overflow-wrap: normal; }
    .line-row { display: grid; grid-template-columns: var(--line-gutter-width) minmax(0, 1fr); column-gap: var(--line-gutter-gap); align-items: start; }
    .line-row-even .line-content { color: lightgreen; }
    .line-row-color-0 .line-content { color: #AFE0FF; }
    .line-row-color-1 .line-content { color: #ffee99; }
    .line-row-color-2 .line-content { color: lightgreen; }
    .line-row-color-3 .line-content { color: lightyellow; }
    .line-row-color-4 .line-content { color: cyan; }
    .line-row-color-5 .line-content { color: #ffddee; }
    .line-row-color-6 .line-content { color: #ffcc99; }
    .line-number { position: relative; min-height: 1em; padding-right: 0.25ch; text-align: right; color: cyan; font-size: 0.78em; line-height: inherit; opacity: 0.42; user-select: none; }
    .line-number-value { position: relative; z-index: 1; }
    .line-content { min-width: 0; white-space: pre-wrap; overflow-wrap: break-word; }
    .line-content-no-wrap { display: block; max-width: 100%; white-space: pre; overflow-wrap: normal; word-break: normal; overflow-x: visible; }
    .line-content.align-center { text-align: center; }
    .line-content.align-right { text-align: right; }
    .line-content:empty::before { content: " "; }
    .align-center .line-content { text-align: center; }
    .align-center { text-align: center; }
    body[data-hide-page-dividers] .doc-page { margin-bottom: 0; }
    body[data-hide-page-dividers] .doc-page + .doc-page { border-top: 0; padding-top: 0; }
    body[data-hide-page-dividers] .page-label { display: none; }
    .toolbar-row {
      position: -webkit-sticky;
      position: sticky;
      top: 0;
      z-index: 20;
    }
    .viewer-version { color: cyan; font-size: 0.78em; line-height: inherit; opacity: 0.42; text-align: right; padding-right: 0.25ch; user-select: none; }
    .document-modified { display: block; max-width: 1180px; margin: 8px auto 0; box-sizing: border-box; color: cyan; font-size: 0.78em; line-height: inherit; opacity: 0.42; padding-right: 0.25ch; text-align: right; user-select: none; }
    .loading, .error, .file-load { color: cyan; }
    .file-load { margin-top: 8px; }
    .file-load input { display: block; max-width: 100%; margin-top: 4px; font: inherit; color: cyan; }
    .search-notice { position: absolute; top: calc(100% + 6px); left: auto; right: 8px; z-index: 21; max-width: calc(100vw - 16px); padding: 5px 9px; box-sizing: border-box; color: #02091d; background: cyan; border: 1px solid cyan; border-radius: 4px; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4); overflow-wrap: anywhere; pointer-events: none; }
    .search-notice[hidden] { display: none; }
    .image-block,
    .image-block img,
    .doc-page:has(> .image-block),
    .doc-page:has(> .image-block) * {
      user-select: none;
      -webkit-user-select: none;
    }
    .image-block img {
      -webkit-user-drag: none;
      user-drag: none;
    }
    [data-pages-root],
    .document-scroll {
      caret-color: transparent;
    }
    input,
    textarea,
    [contenteditable="true"] {
      caret-color: auto;
    }
    .site-footer a:focus,
    .site-footer a:focus-visible,
    a.story-continue:focus,
    a.story-continue:focus-visible {
      outline: none;
    }
    @media (max-width: 700px) { .search-notice { left: 6px; right: 6px; max-width: none; text-align: center; } }
  `;

  const ensureStyles = () => {
    if (document.querySelector("style[data-text-viewer-styles]")) return;
    const style = document.createElement("style");
    style.dataset.textViewerStyles = "";
    style.textContent = styleText;
    document.head.append(style);
  };

  const startFractal = () => {
    const canvas = document.querySelector("[data-fractal-background]");
    if (!canvas || document.querySelector("[data-starfield]")) return;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      preserveDrawingBuffer: false
    });
    if (!gl) return;

    const createShader = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
      return shader;
    };

    const vertexShader = createShader(gl.VERTEX_SHADER, `
      attribute vec2 position;
      void main() {
        gl_Position = vec4(position, 0.0, 1.0);
      }
    `);
    const fragmentShader = createShader(gl.FRAGMENT_SHADER, `
      precision highp float;
      uniform vec2 resolution;
      uniform vec2 center;
      uniform vec2 span;

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution;
        vec2 c = center + (uv - 0.5) * span;
        vec2 z = vec2(0.0);
        float iterations = 0.0;
        const float limit = 240.0;

        for (int i = 0; i < 240; i++) {
          if (dot(z, z) > 256.0) break;
          z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
          iterations += 1.0;
        }

        if (iterations >= limit) {
          gl_FragColor = vec4(0.003, 0.009, 0.035, 1.0);
          return;
        }

        float shade = pow(iterations / limit, 0.42);
        vec3 color = vec3(
          0.005 + shade * 0.018,
          0.018 + shade * 0.090,
          0.070 + shade * 0.300
        );
        gl_FragColor = vec4(color, 1.0);
      }
    `);
    if (!vertexShader || !fragmentShader) return;

    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const positionLocation = gl.getAttribLocation(program, "position");
    const resolutionLocation = gl.getUniformLocation(program, "resolution");
    const centerLocation = gl.getUniformLocation(program, "center");
    const spanLocation = gl.getUniformLocation(program, "span");
    let frame = 0;
    let scrollIdleTimer = 0;

    const draw = () => {
      frame = 0;
      const cssWidth = Math.max(1, global.innerWidth || 1);
      const cssHeight = Math.max(1, global.innerHeight || 1);
      const scale = Math.min(global.devicePixelRatio || 1, 1.5);
      const width = Math.max(1, Math.round(cssWidth * scale));
      const height = Math.max(1, Math.round(cssHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      const maximumScroll = Math.max(1, document.documentElement.scrollHeight - cssHeight);
      const scrollPosition = Math.min(1, Math.max(0, global.scrollY / maximumScroll));
      const journey = scrollPosition * scrollPosition * (3.0 - 2.0 * scrollPosition);
      const zoom = Math.pow(2.0, -journey * 16.0);
      const startCenter = { real: -0.62, imaginary: 0.0 };
      const targetCenter = { real: -0.743643887037151, imaginary: 0.13182590420533 };
      const centerReal = targetCenter.real + (startCenter.real - targetCenter.real) * zoom;
      const centerImaginary = targetCenter.imaginary
        + (startCenter.imaginary - targetCenter.imaginary) * zoom;
      const spanX = 3.15 * zoom;
      const spanY = spanX * height / width;

      gl.viewport(0, 0, width, height);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(positionLocation);
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(resolutionLocation, width, height);
      gl.uniform2f(centerLocation, centerReal, centerImaginary);
      gl.uniform2f(spanLocation, spanX, spanY);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const schedule = () => {
      if (!frame) frame = global.requestAnimationFrame(draw);
    };
    global.addEventListener("scroll", () => {
      global.clearTimeout(scrollIdleTimer);
      scrollIdleTimer = global.setTimeout(schedule, 300);
    }, { passive: true });
    global.addEventListener("resize", schedule);
    schedule();
  };

  const normalize = (value) => String(value).toLocaleLowerCase();

  const start = (options = {}) => {
    startFractal();
    if (started) return;

    const form = document.querySelector("[data-find-form]");
    const input = document.querySelector("[data-find-input]");
    const prevPageButton = document.querySelector("[data-prev-page]");
    const halfPageUpButton = document.querySelector("[data-half-page-up]");
    const findUpButton = document.querySelector("[data-find-up]");
    const halfPageDownButton = document.querySelector("[data-half-page-down]");
    const nextPageButton = document.querySelector("[data-next-page]");
    const root = document.querySelector("[data-pages-root]");
    if (!form || !input || !root) return;

    started = true;
    ensureStyles();
    const searchNotice = document.createElement("div");
    searchNotice.className = "search-notice";
    searchNotice.setAttribute("role", "status");
    searchNotice.setAttribute("aria-live", "polite");
    searchNotice.hidden = true;
    form.after(searchNotice);

    const url = new URL(global.location.href);
    if (url.search) {
      url.search = "";
      history.replaceState(history.state, "", url.href);
    }

    const textUrl = options.textUrl || document.body.dataset.textUrl || "";
    let pages = [];
    let lastQuery = "";
    let lastMatch = null;
    let scrollHashTimer = 0;
    let imageFitFrame = 0;
    let searchNoticeTimer = 0;
    let versionElement = document.querySelector("[data-viewer-version]");
    if (!versionElement) {
      versionElement = document.createElement("div");
      versionElement.dataset.viewerVersion = "";
      root.parentElement.insertBefore(versionElement, root);
    }
    versionElement.classList.add("viewer-version");
    versionElement.textContent = `v${VIEWER_VERSION}`;

    let modifiedElement = document.querySelector("[data-document-modified]");
    if (!modifiedElement) {
      modifiedElement = document.createElement("div");
      modifiedElement.dataset.documentModified = "";
      modifiedElement.setAttribute("aria-label", "Дата и время изменения текста");
      root.insertAdjacentElement("afterend", modifiedElement);
    }
    modifiedElement.classList.add("document-modified");

    const toolbarOffset = () => Math.ceil(
      document.querySelector(".toolbar-row")?.getBoundingClientRect().height || 0
    ) + 4;
    const viewportHeight = () => Math.floor(
      global.visualViewport?.height || document.documentElement.clientHeight || global.innerHeight
    );
    const screenPageHeight = () => Math.max(1, viewportHeight());
    const screenPageNumber = () => Math.floor(global.scrollY / screenPageHeight()) + 1;
    const screenPageTop = (pageNumber) => Math.max(0, (pageNumber - 1) * screenPageHeight());
    const pageLabelText = (pageNumber) => `page ${pageNumber}`;
    const imageLinePattern = /^\s*<img\s+([^>]*?)\/?>\s*$/iu;
    const attributePattern = /([^\s=\/<>{}]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gu;

    const parseImageLine = (line) => {
      const match = imageLinePattern.exec(line);
      if (!match) return null;
      const attributes = {};
      match[1].replace(attributePattern, (_, name, doubleQuoted, singleQuoted, bare) => {
        attributes[name.toLocaleLowerCase()] = doubleQuoted ?? singleQuoted ?? bare ?? "";
        return "";
      });
      const src = (attributes.src || "").trim();
      return src ? { src, alt: attributes.alt || "" } : null;
    };

    const appendText = (element, text) => {
      // Inline color tags: {c:#RRGGBB}…{/c} (recursive for nesting).
      const colorTagPattern = /\{c:#([0-9a-fA-F]{6})\}([\s\S]*?)\{\/c\}/g;
      let lastIndex = 0;
      let match;
      while ((match = colorTagPattern.exec(text)) !== null) {
        if (match.index > lastIndex) {
          element.append(document.createTextNode(text.slice(lastIndex, match.index)));
        }
        const colored = document.createElement("span");
        colored.className = "txt-c";
        colored.style.color = `#${match[1]}`;
        appendText(colored, match[2]);
        element.append(colored);
        lastIndex = match.index + match[0].length;
      }
      if (lastIndex === 0) {
        element.append(document.createTextNode(text));
        return;
      }
      if (lastIndex < text.length) {
        element.append(document.createTextNode(text.slice(lastIndex)));
      }
    };

    const parseTextLine = (line) => {
      const centerMatch = /^\s*<center>([\s\S]*?)<\/center>\s*$/iu.exec(line);
      if (centerMatch) return { text: centerMatch[1], alignment: "center" };

      const rightMatch = /^\s*<p\s+align\s*=\s*["']right["']\s*>([\s\S]*?)<\/p>\s*$/iu.exec(line);
      if (rightMatch) return { text: rightMatch[1], alignment: "right" };

      return { text: line, alignment: "" };
    };

    const lineNumberedBlock = (block, firstLineNumber) => {
      if (block.classList.contains("line-numbered")) return firstLineNumber;
      const lines = block.textContent.split("\n");
      let nextLineNumber = firstLineNumber;
      block.textContent = "";
      block.classList.add("line-numbered");

      lines.forEach((line) => {
        const parsedLine = parseTextLine(line);
        const displayLine = parsedLine.text;
        const row = document.createElement("span");
        row.className = "line-row";

        const number = document.createElement("span");
        number.className = "line-number";
        number.setAttribute("aria-hidden", "true");

        const value = document.createElement("span");
        value.className = "line-number-value";
        if (displayLine.trim()) {
          const lineNumber = nextLineNumber;
          value.textContent = lineNumber;
          row.id = `line-${lineNumber}`;
          row.dataset.line = String(lineNumber);
          row.classList.add(`line-row-color-${lineNumber % COLOR_COUNT}`);
          if (lineNumber % 2 === 0) row.classList.add("line-row-even");
          nextLineNumber += 1;
        }
        number.append(value);

        const content = document.createElement("span");
        content.className = "line-content";
        if (parsedLine.alignment) content.classList.add(`align-${parsedLine.alignment}`);
        if (displayLine.replace(/\{c:#[0-9a-fA-F]{6}\}/g, "").replace(/\{\/c\}/g, "").trimStart().startsWith("|")) {
          content.classList.add("line-content-no-wrap");
        }
        appendText(content, displayLine);

        row.append(number, content);
        block.append(row);
      });

      return nextLineNumber;
    };

    const applyPageLabels = () => {
      root.querySelectorAll(".doc-page").forEach((page) => {
        const label = page.querySelector(".page-label");
        if (label && page.dataset.page) label.textContent = pageLabelText(page.dataset.page);
      });
    };

    const applyLineNumbers = () => {
      let lineNumber = 1;
      root.querySelectorAll(".text-block").forEach((block) => {
        if (!block.classList.contains("loading") && !block.classList.contains("error")) {
          lineNumber = lineNumberedBlock(block, lineNumber);
        }
      });
    };

    const availableImageHeight = () => Math.max(180, viewportHeight() - toolbarOffset() - 24);

    const fitImageBlock = (block) => {
      const image = block.querySelector("img");
      if (!image || !image.naturalWidth || !image.naturalHeight) return;
      const availableWidth = block.getBoundingClientRect().width;
      const heightByWidth = availableWidth * image.naturalHeight / image.naturalWidth;
      const maxHeight = availableImageHeight();
      if (heightByWidth > maxHeight) {
        block.classList.add("fit-height");
        image.style.width = "auto";
        image.style.height = `${maxHeight}px`;
      } else {
        block.classList.remove("fit-height");
        image.style.width = "";
        image.style.height = "";
      }
    };

    const fitAllImages = () => root.querySelectorAll(".image-block").forEach(fitImageBlock);

    const fitWideTables = () => {
      const tableRows = [];
      root.querySelectorAll(".line-content-no-wrap").forEach((content) => {
        content.style.fontSize = "";
      });

      const flushTable = () => {
        if (!tableRows.length) return;
        const scale = Math.min(...tableRows.map((row) => {
          const content = row.querySelector(".line-content-no-wrap");
          return content && content.scrollWidth > content.clientWidth
            ? content.clientWidth / content.scrollWidth
            : 1;
        }));
        if (scale < 1) {
          tableRows.forEach((row) => {
            const content = row.querySelector(".line-content-no-wrap");
            if (!content) return;
            const baseSize = parseFloat(global.getComputedStyle(content).fontSize);
            content.style.fontSize = `${Math.max(1, baseSize * scale)}px`;
          });
        }
        tableRows.length = 0;
      };

      root.querySelectorAll(".line-row").forEach((row) => {
        if (row.querySelector(".line-content-no-wrap")) tableRows.push(row);
        else flushTable();
      });
      flushTable();
    };

    const scheduleImageFits = () => {
      global.cancelAnimationFrame(imageFitFrame);
      imageFitFrame = global.requestAnimationFrame(() => {
        fitAllImages();
        fitWideTables();
      });
    };

    const scrollToTop = (top, behavior = "smooth") => {
      try {
        global.scrollTo({ top, behavior });
      } catch (_) {
        global.scrollTo(0, top);
      }
    };

    const pageTop = (page) => Math.max(
      0,
      global.scrollY + page.getBoundingClientRect().top - toolbarOffset()
    );

    const pageForNode = (node) => {
      const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
      return element?.closest(".doc-page") || null;
    };

    const lineRowForNode = (node) => {
      const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
      return element?.closest(".line-row[data-line]") || null;
    };

    const lineRowsForPage = (page) => page
      ? Array.from(page.querySelectorAll(".line-row[data-line]"))
      : [];

    const closestLineRow = (page, requestedLine) => {
      const rows = lineRowsForPage(page);
      if (!rows.length) return null;
      if (!Number.isInteger(requestedLine) || requestedLine < 1) return rows[0];
      return rows.reduce((closest, row) => {
        const distance = Math.abs(Number(row.dataset.line) - requestedLine);
        const closestDistance = Math.abs(Number(closest.dataset.line) - requestedLine);
        return distance < closestDistance ? row : closest;
      });
    };

    const lineNumberForNode = (node) => {
      const row = lineRowForNode(node);
      return row ? Number(row.dataset.line) : null;
    };

    const locationFromHash = () => {
      const query = global.location.hash.slice(1);
      const pageMatch = /(?:^|-)page-(\d+)(?=-|$)/.exec(query);
      const lineMatch = /(?:^|-)line-(\d+)(?=-|$)/.exec(query);
      if (!pageMatch && !lineMatch) return null;
      return {
        pageNumber: pageMatch ? Number(pageMatch[1]) : null,
        lineNumber: lineMatch ? Number(lineMatch[1]) : null
      };
    };

    const replacePageHash = (page, lineNumber = null) => {
      const pageNumber = screenPageNumber();
      const volumeMatch = /(?:^|-)volume-(\d+)(?=-|$)/.exec(global.location.hash.slice(1));
      const parts = [`page-${pageNumber}`];
      if (Number.isInteger(lineNumber) && lineNumber > 0) parts.push(`line-${lineNumber}`);
      if (volumeMatch) parts.push(`volume-${volumeMatch[1]}`);
      const url = new URL(global.location.href);
      url.hash = parts.join("-");
      if (url.href !== global.location.href) history.replaceState(history.state, "", url.href);
    };

    const pageIndexFromHash = () => {
      const target = locationFromHash();
      if (!target) return -1;
      if (target.lineNumber) {
        const lineRow = root.querySelector(`.line-row[data-line="${target.lineNumber}"]`);
        const linePage = lineRow?.closest(".doc-page");
        if (linePage) return pages.indexOf(linePage);
      }
      return -1;
    };

    const textNodes = () => {
      const nodes = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) if (node.nodeValue) nodes.push(node);
      return nodes;
    };

    const makeRange = (node, start, length) => {
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, start + length);
      return range;
    };

    const centerTarget = (target, behavior = "auto") => {
      const rect = target.getBoundingClientRect();
      const toolbarHeight = toolbarOffset();
      const usableHeight = Math.max(1, viewportHeight() - toolbarHeight);
      const targetViewportCenter = toolbarHeight + usableHeight / 2;
      const targetCenter = rect.top + rect.height / 2;
      const top = Math.max(0, global.scrollY + targetCenter - targetViewportCenter);
      scrollToTop(top, behavior);
    };

    const selectRange = (range, target = range) => {
      const selection = global.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      centerTarget(target);
      global.requestAnimationFrame(() => centerTarget(target));
    };

    const hideSearchNotice = () => {
      global.clearTimeout(searchNoticeTimer);
      searchNotice.hidden = true;
    };

    const showSearchNotice = (query) => {
      global.clearTimeout(searchNoticeTimer);
      searchNotice.textContent = `"${query}" not found`;
      searchNotice.hidden = false;
      searchNoticeTimer = global.setTimeout(hideSearchNotice, 3000);
    };

    const selectMatch = (query, node, start) => {
      const range = makeRange(node, start, query.length);
      lastMatch = { query: normalize(query), node, start, end: start + query.length };
      replacePageHash(pageForNode(node), lineNumberForNode(node));
      selectRange(range, lineRowForNode(node) || range);
    };

    const findFirst = (query) => {
      const needle = normalize(query);
      for (const node of textNodes()) {
        const start = normalize(node.nodeValue).indexOf(needle);
        if (start !== -1) return { node, start };
      }
      return false;
    };

    const findLast = (query) => {
      const needle = normalize(query);
      let last = null;
      for (const node of textNodes()) {
        const haystack = normalize(node.nodeValue);
        let start = 0;
        while ((start = haystack.indexOf(needle, start)) !== -1) {
          last = { node, start };
          start += Math.max(query.length, 1);
        }
      }
      return last;
    };

    const findFromViewport = (query, direction) => {
      const needle = normalize(query);
      const viewportTop = toolbarOffset() + 2;
      let first = null;
      let previous = null;
      let last = null;
      for (const node of textNodes()) {
        const haystack = normalize(node.nodeValue);
        let start = 0;
        while ((start = haystack.indexOf(needle, start)) !== -1) {
          const match = { node, start };
          const top = makeRange(node, start, query.length).getBoundingClientRect().top;
          if (!first) first = match;
          last = match;
          if (direction === "down" && top >= viewportTop) return match;
          if (direction === "up") {
            if (top < viewportTop) previous = match;
            else if (previous) return previous;
          }
          start += Math.max(query.length, 1);
        }
      }
      return direction === "down" ? first : (previous || last);
    };

    const findAfterLast = (query) => {
      const needle = normalize(query);
      let afterLast = false;
      for (const node of textNodes()) {
        let start = 0;
        if (!afterLast) {
          if (!lastMatch || node !== lastMatch.node) continue;
          afterLast = true;
          start = lastMatch.end;
        }
        const haystack = normalize(node.nodeValue);
        const next = haystack.indexOf(needle, start);
        if (next !== -1) return { node, start: next };
      }
      return afterLast ? findFirst(query) : findFromViewport(query, "down");
    };

    const findBeforeLast = (query) => {
      const needle = normalize(query);
      let previous = null;
      for (const node of textNodes()) {
        const haystack = normalize(node.nodeValue);
        let start = 0;
        while ((start = haystack.indexOf(needle, start)) !== -1) {
          if (lastMatch && node === lastMatch.node && start >= lastMatch.start) {
            return previous || findLast(query);
          }
          previous = { node, start };
          start += Math.max(query.length, 1);
        }
      }
      return lastMatch ? previous : findFromViewport(query, "up");
    };

    const runFind = (direction) => {
      const query = input.value.trim();
      if (!query) return;
      const normalizedQuery = normalize(query);
      const sameQuery = normalizedQuery === lastQuery && lastMatch?.query === normalizedQuery;
      const match = sameQuery
        ? (direction === "down" ? findAfterLast(query) : findBeforeLast(query))
        : findFromViewport(query, direction);
      input.blur();
      lastQuery = normalizedQuery;
      if (match) {
        hideSearchNotice();
        selectMatch(query, match.node, match.start);
      } else {
        lastMatch = null;
        showSearchNotice(query);
      }
    };

    const resetSearch = () => {
      lastQuery = "";
      lastMatch = null;
      hideSearchNotice();
    };

    const currentPageIndex = () => {
      if (!pages.length) return 0;
      const marker = global.scrollY + toolbarOffset() + 6;
      let currentIndex = 0;
      pages.forEach((page, index) => {
        if (global.scrollY + page.getBoundingClientRect().top <= marker) currentIndex = index;
      });
      return currentIndex;
    };

    const navigationPageIndex = () => {
      const hashIndex = pageIndexFromHash();
      return hashIndex >= 0 ? hashIndex : currentPageIndex();
    };

    const currentLineNumber = (page) => {
      const rows = lineRowsForPage(page);
      if (!rows.length) return null;
      const marker = global.scrollY + toolbarOffset() + 6;
      let current = rows[0];
      rows.forEach((row) => {
        if (global.scrollY + row.getBoundingClientRect().top <= marker) current = row;
      });
      return Number(current.dataset.line);
    };

    const syncHashToCurrentPage = () => {
      if (!pages.length) return;
      const page = pages[currentPageIndex()];
      replacePageHash(page, currentLineNumber(page));
    };

    const scrollToPageIndex = (index, behavior = "smooth", shouldResetSearch = true, requestedLine = null) => {
      if (!pages.length) return;
      const safeIndex = Math.min(Math.max(index, 0), pages.length - 1);
      const page = pages[safeIndex];
      const lineRow = Number.isInteger(requestedLine) ? closestLineRow(page, requestedLine) : null;
      const destination = lineRow || page;
      const actualLine = lineRow ? Number(lineRow.dataset.line) : Number(closestLineRow(page, null)?.dataset.line) || null;
      scrollToTop(pageTop(destination), behavior);
      replacePageHash(page, actualLine);
      if (shouldResetSearch) resetSearch();
    };

    const maxScrollTop = () => Math.max(
      0,
      Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) - viewportHeight()
    );
    const pageStep = () => Math.max(1, viewportHeight() - toolbarOffset());
    const screenStep = () => pageStep() * 2 / 3;
    const scrollByScreenStep = (direction) => {
      scrollToTop(Math.min(Math.max(global.scrollY + direction * screenStep(), 0), maxScrollTop()));
      resetSearch();
    };
    const scrollByPageStep = (direction) => {
      scrollToTop(Math.min(Math.max(global.scrollY + direction * pageStep(), 0), maxScrollTop()));
      resetSearch();
    };

    const createPage = (pageNumber) => {
      const section = document.createElement("section");
      section.className = "doc-page";
      section.id = `page-${pageNumber}`;
      section.dataset.page = String(pageNumber);
      const label = document.createElement("div");
      label.className = "page-label";
      label.textContent = pageLabelText(pageNumber);
      section.append(label);
      return section;
    };

    const appendTextPage = (pageNumber, lines) => {
      const section = createPage(pageNumber);
      const pre = document.createElement("pre");
      pre.className = "text-block";
      pre.textContent = lines.join("\n").replace(/\s+$/u, "");
      section.append(pre);
      root.append(section);
    };

    const appendImagePage = (pageNumber, image) => {
      const section = createPage(pageNumber);
      const block = document.createElement("div");
      block.className = "image-block";
      const element = document.createElement("img");
      element.src = image.src;
      element.alt = image.alt;
      element.draggable = false;
      element.setAttribute("draggable", "false");
      element.loading = "lazy";
      element.decoding = "async";
      element.addEventListener("load", scheduleImageFits);
      block.append(element);
      section.append(block);
      root.append(section);
    };

    const selectionTouchesImage = (selection) => {
      if (!selection || !selection.rangeCount) return false;
      for (let index = 0; index < selection.rangeCount; index += 1) {
        const range = selection.getRangeAt(index);
        const nodes = [range.commonAncestorContainer, range.startContainer, range.endContainer];
        for (const node of nodes) {
          const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
          if (element?.closest?.(".image-block, .doc-page:has(> .image-block)")) return true;
        }
      }
      return false;
    };

    const viewportScrollAmount = (fraction) => {
      const view = global.innerHeight || document.documentElement.clientHeight || 800;
      return Math.max(24, view * fraction);
    };

    const blurReaderChrome = () => {
      const active = document.activeElement;
      if (!active || active === document.body || active === document.documentElement) return;
      if (active.closest?.("input, textarea, [contenteditable='true']")) return;
      if (typeof active.blur === "function") active.blur();
    };

    const bindReaderFocusGuard = () => {
      const bindMouseOnlyLink = (anchor) => {
        if (!(anchor instanceof HTMLElement) || anchor.dataset.readerFocusBound) return;
        anchor.dataset.readerFocusBound = "1";
        anchor.setAttribute("tabindex", "-1");
        anchor.addEventListener("mousedown", (event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          anchor.focus({ preventScroll: true });
        });
      };

      const bindAll = () => {
        document.querySelectorAll(".site-footer a, a.story-continue").forEach(bindMouseOnlyLink);
      };
      bindAll();

      document.addEventListener("mousedown", (event) => {
        if (event.target.closest("input, textarea, button, [contenteditable='true']")) return;
        if (event.target.closest(".site-footer a, a.story-continue")) return;
        blurReaderChrome();
      }, true);

      document.addEventListener("focusin", (event) => {
        const anchor = event.target.closest?.(".site-footer a, a.story-continue");
        if (!anchor) return;
        const x = global.scrollX;
        const y = global.scrollY;
        global.requestAnimationFrame(() => {
          if (global.scrollX !== x || global.scrollY !== y) global.scrollTo(x, y);
        });
      });
    };

    const renderPages = (text) => {
      root.innerHTML = "";
      const lines = text.replace(/\r\n?/gu, "\n").split("\n");
      let pageNumber = 1;
      let textLines = [];
      const flushTextPage = () => {
        if (!textLines.length) return;
        appendTextPage(pageNumber, textLines);
        pageNumber += 1;
        textLines = [];
      };
      for (const line of lines) {
        const image = parseImageLine(line);
        if (image) {
          flushTextPage();
          appendImagePage(pageNumber, image);
          pageNumber += 1;
        } else {
          textLines.push(line);
        }
      }
      flushTextPage();
      pages = Array.from(root.querySelectorAll(".doc-page"));
      applyPageLabels();
      applyLineNumbers();
      applyPageLabels();
      scheduleImageFits();
      resetSearch();
    };

    const renderError = (error) => {
      root.innerHTML = "";
      const section = createPage(1);
      const message = document.createElement("pre");
      message.className = "text-block error";
      message.textContent = `Не удалось автоматически загрузить текст: ${error.message}`;
      const fallback = document.createElement("div");
      fallback.className = "file-load";
      fallback.textContent = "Загрузить текст вручную:";
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = ".txt,text/plain";
      fileInput.addEventListener("change", async () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        renderPages(await file.text());
        scrollToPageIndex(0, "auto", false);
      });
      fallback.append(fileInput);
      section.append(message, fallback);
      root.append(section);
      pages = [section];
    };

    const scrollToHashTarget = () => {
      const target = locationFromHash();
      if (!target) return;
      if (target.lineNumber) {
        const lineRow = root.querySelector(`.line-row[data-line="${target.lineNumber}"]`);
        const linePage = lineRow?.closest(".doc-page");
        const linePageIndex = linePage ? pages.indexOf(linePage) : -1;
        if (linePageIndex >= 0) {
          scrollToPageIndex(linePageIndex, "auto", false, target.lineNumber);
          return;
        }
      }
      if (target.pageNumber) scrollToTop(screenPageTop(Number(target.pageNumber)), "auto");
    };

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      runFind("down");
    });
    input.addEventListener("input", resetSearch);
    findUpButton?.addEventListener("click", () => {
      runFind("up");
      findUpButton.blur();
    });
    prevPageButton?.addEventListener("click", () => {
      scrollByPageStep(-1);
      prevPageButton.blur();
    });
    nextPageButton?.addEventListener("click", () => {
      scrollByPageStep(1);
      nextPageButton.blur();
    });
    halfPageUpButton?.addEventListener("click", () => {
      scrollByScreenStep(-1);
      halfPageUpButton.blur();
    });
    halfPageDownButton?.addEventListener("click", () => {
      scrollByScreenStep(1);
      halfPageDownButton.blur();
    });
    document.addEventListener("selectionchange", () => {
      const selection = global.getSelection();
      if (selectionTouchesImage(selection)) selection.removeAllRanges();
    });
    bindReaderFocusGuard();
    global.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target.closest("input, textarea, select, button, [contenteditable='true']")) return;
      const key = event.key;
      let delta = 0;
      if (key === "ArrowDown" && !event.shiftKey) delta = viewportScrollAmount(0.1);
      else if (key === "ArrowUp" && !event.shiftKey) delta = -viewportScrollAmount(0.1);
      else if (key === "PageDown" && !event.shiftKey) delta = viewportScrollAmount(0.9);
      else if (key === "PageUp" && !event.shiftKey) delta = -viewportScrollAmount(0.9);
      else if ((key === " " || key === "Spacebar") && !event.shiftKey) delta = viewportScrollAmount(0.9);
      else if ((key === " " || key === "Spacebar") && event.shiftKey) delta = -viewportScrollAmount(0.9);
      else return;
      if ((key === "ArrowUp" || key === "ArrowDown") && event.shiftKey) return;
      const selection = global.getSelection();
      if ((key === "ArrowUp" || key === "ArrowDown") && selection && !selection.isCollapsed) return;
      event.preventDefault();
      blurReaderChrome();
      global.scrollBy(0, delta);
    });
    global.addEventListener("scroll", () => {
      global.clearTimeout(scrollHashTimer);
      scrollHashTimer = global.setTimeout(syncHashToCurrentPage, 120);
    });
    global.addEventListener("resize", scheduleImageFits);
    global.addEventListener("hashchange", scrollToHashTarget);

    const load = async (url = textUrl) => {
      const response = await fetch(url, { cache: "no-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
      renderPages(await response.text());
      scrollToHashTarget();
      global.requestAnimationFrame(() => global.requestAnimationFrame(scrollToHashTarget));
    };

    load().catch(renderError);
  };

  global.TextViewerLibrary = Object.freeze({ start });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => start(), { once: true });
  } else {
    start();
  }
})(window);
