(function () {
  "use strict";

  var FIT_BORDER_RATIO = 0.03;
  var BORDER_CAPTION_SIDE_RATIO = 0.035;
  var BORDER_CAPTION_MIN_H_RATIO = 0.14;
  var BORDER_CAPTION_MIN_SHORT_RATIO = 0.16;

  var SIZE_SPECS = {
    "2x6": { label: '2\u00d76"', portrait: [300, 900], landscape: [900, 300], square: false },
    "4x6": { label: '4\u00d76"', portrait: [600, 900], landscape: [900, 600], square: false },
    "6x6": { label: '6\u00d76"', portrait: [720, 720], landscape: [720, 720], square: true },
    "6x8": { label: '6\u00d78"', portrait: [600, 800], landscape: [800, 600], square: false },
  };

  var PRINT_DIMS = {
    "2x6": { portrait: [600, 1800], landscape: [1800, 600], square: false },
    "4x6": { portrait: [1200, 1800], landscape: [1800, 1200], square: false },
    "6x6": { portrait: [1800, 1800], landscape: [1800, 1800], square: true },
    "6x8": { portrait: [1800, 2400], landscape: [2400, 1800], square: false },
  };

  var CAPTION_FONT_SCALES = {
    sm: 0.045,
    md: 0.062,
    lg: 0.082,
  };

  var body = document.body;
  var cooldownTotal = parseInt(body.dataset.cooldown || "10", 10);
  if (isNaN(cooldownTotal) || cooldownTotal < 0) {
    cooldownTotal = 10;
  }
  var defaultSize = body.dataset.defaultSize || "4x6";
  if (!SIZE_SPECS[defaultSize]) {
    defaultSize = "4x6";
  }
  var maxCopies = parseInt(body.dataset.maxCopies || "5", 10);
  if (isNaN(maxCopies) || maxCopies < 1) {
    maxCopies = 5;
  }

  var overlaysCatalog = [];
  var overlaysById = {};
  (function loadOverlaysCatalog() {
    var el = document.getElementById("overlays-data");
    if (!el) {
      return;
    }
    try {
      var parsed = JSON.parse(el.textContent || "[]");
      if (Array.isArray(parsed)) {
        overlaysCatalog = parsed;
        overlaysCatalog.forEach(function (item) {
          if (item && item.id) {
            overlaysById[item.id] = item;
          }
        });
      }
    } catch (_e) {
      overlaysCatalog = [];
    }
  })();

  var overlayImageCache = {};

  var guestHeader = document.getElementById("guest-header");
  var pickSection = document.getElementById("pick-section");
  var previewSection = document.getElementById("preview-section");
  var resultSection = document.getElementById("result-section");
  var errorBanner = document.getElementById("error-banner");

  var photoInput = document.getElementById("photo-input");
  var canvasHolder = document.getElementById("canvas-holder");
  var canvas = document.getElementById("preview-canvas");
  var ctx = canvas.getContext("2d");
  var resetBtn = document.getElementById("reset-btn");
  var changeBtn = document.getElementById("change-btn");

  var sizeButtons = Array.prototype.slice.call(document.querySelectorAll(".size-btn"));

  var mainControls = document.getElementById("main-controls");
  var zoomOutBtn = document.getElementById("zoom-out-btn");
  var zoomInBtn = document.getElementById("zoom-in-btn");
  var zoomSlider = document.getElementById("zoom-slider");
  var zoomReadout = document.getElementById("zoom-readout");
  var rotateBtn = document.getElementById("rotate-btn");
  var modeToggleBtn = document.getElementById("mode-toggle-btn");
  var overlayTrayBtn = document.getElementById("overlay-tray-btn");
  var overlayDot = document.getElementById("overlay-dot");
  var textTrayBtn = document.getElementById("text-tray-btn");
  var textDot = document.getElementById("text-dot");

  var overlayTray = document.getElementById("overlay-tray");
  var overlayNoneBtn = document.getElementById("overlay-none-btn");
  var overlayDoneBtn = document.getElementById("overlay-done-btn");
  var overlayCards = Array.prototype.slice.call(document.querySelectorAll(".overlay-card"));

  var textTray = document.getElementById("text-tray");
  var captionClearBtn = document.getElementById("caption-clear-btn");
  var textDoneBtn = document.getElementById("text-done-btn");
  var captionInput = document.getElementById("caption-input");
  var emojiButtons = Array.prototype.slice.call(document.querySelectorAll(".emoji-btn"));
  var placementButtons = Array.prototype.slice.call(
    document.querySelectorAll("#caption-placement-group .seg-btn")
  );
  var captionPosGroup = document.getElementById("caption-pos-group");
  var posButtons = Array.prototype.slice.call(
    document.querySelectorAll("#caption-pos-group .seg-btn")
  );
  var swatchButtons = Array.prototype.slice.call(document.querySelectorAll(".swatch-btn"));
  var captionSizeButtons = Array.prototype.slice.call(
    document.querySelectorAll("#caption-size-group .seg-btn")
  );
  var captionFontButtons = Array.prototype.slice.call(
    document.querySelectorAll("#caption-font-group .seg-btn")
  );

  var copiesDecBtn = document.getElementById("copies-dec-btn");
  var copiesIncBtn = document.getElementById("copies-inc-btn");
  var copiesValueEl = document.getElementById("copies-value");

  var progressBox = document.getElementById("progress-box");
  var progressLabel = document.getElementById("progress-label");
  var progressPct = document.getElementById("progress-pct");
  var progressFill = document.getElementById("progress-fill");
  var printBtn = document.getElementById("print-btn");

  var jobStatusText = document.getElementById("job-status-text");
  var reprintLastBtn = document.getElementById("reprint-last-btn");
  var anotherBtn = document.getElementById("another-btn");
  var pickLastBtn = document.getElementById("pick-last-btn");
  var pickLastThumb = document.getElementById("pick-last-thumb");
  var pickLastMeta = document.getElementById("pick-last-meta");

  var selectedFile = null;
  var loadedImg = null;
  var objectUrl = null;
  var lastPrinted = null;
  var lastServerJob = null;
  var isSubmitting = false;
  var isRestoringLast = false;
  var pollTimer = null;
  var cooldownTimer = null;
  var cooldownEndsAt = 0;

  var state = {
    size: defaultSize,
    mode: "fill",
    orientation: "portrait",
    zoom: 1.0,
    panX: 0.0,
    panY: 0.0,
    rotation: 0,
    copies: 1,
    isInteracting: false,
    overlay: "",
    captionText: "",
    captionPlacement: "border",
    captionColor: "#111827",
    captionSize: "md",
    captionFont: "sans",
    captionX: 0.5,
    captionY: 0.85,
    colorCustomized: false,
    activeTray: null,
  };

  var lastBox = { x: 0, y: 0, w: 600, h: 900 };
  var lastCaptionRect = null;
  var dragActive = false;
  var dragCaptionActive = false;
  var lastPointer = null;
  var pinchStartDist = 0;
  var pinchStartZoom = 1.0;
  var pinchLastMid = null;

  function clamp(val, minVal, maxVal) {
    return Math.max(minVal, Math.min(maxVal, val));
  }

  function showError(msg) {
    if (!msg) {
      errorBanner.hidden = true;
      errorBanner.textContent = "";
      return;
    }
    errorBanner.textContent = msg;
    errorBanner.hidden = false;
  }

  function revokeCurrentUrl() {
    if (objectUrl && (!lastPrinted || lastPrinted.objectUrl !== objectUrl)) {
      URL.revokeObjectURL(objectUrl);
    }
    objectUrl = null;
  }

  function formatLastPhotoMeta(settings) {
    var sizeSpec = SIZE_SPECS[settings.size] || SIZE_SPECS["4x6"];
    var parts = [sizeSpec.label];
    var zoomNum = Number(settings.zoom || 1);
    if (zoomNum > 1.05) {
      parts.push(zoomNum.toFixed(1) + "\u00d7 zoom");
    }
    if (settings.overlay && overlaysById[settings.overlay]) {
      parts.push(overlaysById[settings.overlay].label);
    }
    var txt = (settings.captionText || "").trim();
    if (txt) {
      parts.push('"' + (txt.length > 18 ? txt.slice(0, 17) + "\u2026" : txt) + '"');
    }
    return parts.join(" \u00b7 ");
  }

  function updateLastPhotoCard(thumbUrl, settings) {
    if (!pickLastBtn) {
      return;
    }
    if (!thumbUrl || !settings) {
      pickLastBtn.hidden = true;
      return;
    }
    if (pickLastThumb) {
      pickLastThumb.src = thumbUrl;
    }
    if (pickLastMeta) {
      pickLastMeta.textContent = formatLastPhotoMeta(settings);
    }
    pickLastBtn.hidden = false;
  }

  function snapshotCurrentSettings() {
    return {
      size: state.size,
      mode: state.mode,
      orientation: state.orientation,
      zoom: state.zoom,
      panX: state.panX,
      panY: state.panY,
      rotation: state.rotation,
      copies: state.copies,
      overlay: state.overlay,
      captionText: state.captionText,
      captionPlacement: state.captionPlacement,
      captionColor: state.captionColor,
      captionSize: state.captionSize,
      captionFont: state.captionFont,
      captionX: state.captionX,
      captionY: state.captionY,
      colorCustomized: state.colorCustomized,
    };
  }

  function applySettingsToEditor(img, file, url, settings) {
    revokeCurrentUrl();
    selectedFile = file;
    loadedImg = img;
    objectUrl = url;

    var natW = img.naturalWidth || img.width;
    var natH = img.naturalHeight || img.height;
    state.size = SIZE_SPECS[settings.size] ? settings.size : defaultSize;
    state.mode = settings.mode === "fit" ? "fit" : "fill";
    if (settings.orientation === "portrait" || settings.orientation === "landscape") {
      state.orientation = settings.orientation;
    } else {
      state.orientation = natW > natH ? "landscape" : "portrait";
    }
    state.zoom = clamp(Number(settings.zoom) || 1.0, 1.0, 4.0);
    state.panX = Number(settings.panX) || 0.0;
    state.panY = Number(settings.panY) || 0.0;
    state.rotation = ((parseInt(settings.rotation, 10) || 0) % 360 + 360) % 360;
    state.copies = clamp(parseInt(settings.copies, 10) || 1, 1, maxCopies);
    state.overlay = settings.overlay && overlaysById[settings.overlay] ? settings.overlay : "";
    state.captionText = String(settings.captionText || "").slice(0, 80);
    state.captionPlacement = settings.captionPlacement === "image" ? "image" : "border";
    state.captionColor = settings.captionColor || (state.captionPlacement === "border" ? "#111827" : "#ffffff");
    state.captionSize = settings.captionSize === "sm" || settings.captionSize === "lg" ? settings.captionSize : "md";
    state.captionFont = settings.captionFont === "serif" || settings.captionFont === "script" ? settings.captionFont : "sans";
    state.captionX = clamp(Number(settings.captionX !== undefined ? settings.captionX : 0.5), 0.05, 0.95);
    state.captionY = clamp(Number(settings.captionY !== undefined ? settings.captionY : 0.85), 0.05, 0.95);
    state.colorCustomized = Boolean(settings.colorCustomized);
    state.activeTray = null;

    stopPoll();
    showError("");
    document.body.classList.add("editing");
    if (guestHeader) {
      guestHeader.hidden = true;
    }
    pickSection.hidden = true;
    resultSection.hidden = true;
    previewSection.hidden = false;
    progressBox.hidden = true;
    syncControlsUi();
    renderPreview();
    refreshCooldownUi();
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(fitCanvasDisplaySize);
    }
  }

  function restoreLastPrintedPhoto() {
    if (isSubmitting || isRestoringLast) {
      return;
    }
    if (lastPrinted && lastPrinted.img && lastPrinted.file && lastPrinted.objectUrl) {
      applySettingsToEditor(lastPrinted.img, lastPrinted.file, lastPrinted.objectUrl, lastPrinted.settings);
      return;
    }
    if (!lastServerJob || !lastServerJob.image_url) {
      return;
    }

    isRestoringLast = true;
    if (pickLastBtn) {
      pickLastBtn.disabled = true;
    }
    if (reprintLastBtn) {
      reprintLastBtn.disabled = true;
    }
    showError("");

    fetch(lastServerJob.image_url, { cache: "no-store" })
      .then(function (resp) {
        if (!resp.ok) {
          throw new Error("Could not load last photo");
        }
        return resp.blob();
      })
      .then(function (blob) {
        var file = new File([blob], "last_photo.jpg", { type: blob.type || "image/jpeg" });
        var url = URL.createObjectURL(blob);
        var img = new Image();
        img.onload = function () {
          isRestoringLast = false;
          if (pickLastBtn) {
            pickLastBtn.disabled = false;
          }
          if (reprintLastBtn) {
            reprintLastBtn.disabled = false;
          }
          var restoredSettings = {
            size: lastServerJob.size,
            mode: lastServerJob.mode,
            orientation: lastServerJob.orientation,
            zoom: lastServerJob.zoom,
            panX: lastServerJob.pan_x,
            panY: lastServerJob.pan_y,
            rotation: lastServerJob.rotation,
            copies: lastServerJob.copies,
            overlay: lastServerJob.overlay,
            captionText: lastServerJob.caption_text,
            captionPlacement: lastServerJob.caption_placement,
            captionColor: lastServerJob.caption_color,
            captionSize: lastServerJob.caption_size,
            captionFont: lastServerJob.caption_font,
            captionX: lastServerJob.caption_x,
            captionY: lastServerJob.caption_y,
            colorCustomized: true,
          };
          lastPrinted = {
            file: file,
            img: img,
            objectUrl: url,
            thumbUrl: url,
            settings: restoredSettings,
          };
          applySettingsToEditor(img, file, url, restoredSettings);
        };
        img.onerror = function () {
          URL.revokeObjectURL(url);
          isRestoringLast = false;
          if (pickLastBtn) {
            pickLastBtn.disabled = false;
          }
          if (reprintLastBtn) {
            reprintLastBtn.disabled = false;
          }
          showError("Could not reopen the last printed photo.");
        };
        img.src = url;
      })
      .catch(function () {
        isRestoringLast = false;
        if (pickLastBtn) {
          pickLastBtn.disabled = false;
        }
        if (reprintLastBtn) {
          reprintLastBtn.disabled = false;
        }
        showError("Could not load the last printed photo from the booth.");
      });
  }

  function stopPoll() {
    if (pollTimer !== null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function getDimensionsForSpec(specMap, sizeKey, orientation) {
    var spec = specMap[sizeKey] || specMap["4x6"];
    if (spec.square) {
      return spec.portrait;
    }
    return orientation === "landscape" ? spec.landscape : spec.portrait;
  }

  function aspectKeyFor(sizeKey, width, height) {
    if (sizeKey === "2x6") {
      return width > height ? "strip-landscape" : "strip";
    }
    if (width === height) {
      return "square";
    }
    if (width > height) {
      return "landscape";
    }
    return "portrait";
  }

  function computeLayoutBoxes(targetW, targetH, mode, borderCaption) {
    if (borderCaption) {
      var side = Math.round(Math.min(targetW, targetH) * BORDER_CAPTION_SIDE_RATIO);
      var bottom = Math.max(
        Math.round(targetH * BORDER_CAPTION_MIN_H_RATIO),
        Math.round(Math.min(targetW, targetH) * BORDER_CAPTION_MIN_SHORT_RATIO)
      );
      return {
        x: side,
        y: side,
        w: Math.max(1, targetW - 2 * side),
        h: Math.max(1, targetH - side - bottom),
      };
    }
    if (mode === "fit") {
      var margin = Math.round(Math.min(targetW, targetH) * FIT_BORDER_RATIO);
      return {
        x: margin,
        y: margin,
        w: Math.max(1, targetW - 2 * margin),
        h: Math.max(1, targetH - 2 * margin),
      };
    }
    return { x: 0, y: 0, w: targetW, h: targetH };
  }

  function getOverlayImageFor(overlayId, sizeKey, destW, destH) {
    if (!overlayId || !overlaysById[overlayId]) {
      return null;
    }
    var item = overlaysById[overlayId];
    var aspect = aspectKeyFor(sizeKey, destW, destH);
    var url = (item.variants && item.variants[aspect]) || item.thumb_url;
    if (!url) {
      return null;
    }
    var cached = overlayImageCache[url];
    if (cached) {
      return cached.loaded ? cached.img : null;
    }
    var entry = { img: new Image(), loaded: false };
    overlayImageCache[url] = entry;
    entry.img.onload = function () {
      entry.loaded = true;
      renderPreview();
    };
    entry.img.onerror = function () {
      entry.loaded = false;
    };
    entry.img.src = url;
    return null;
  }

  function buildFontString(pxSize, fontKey) {
    var emojiStack = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';
    if (fontKey === "serif") {
      return "700 " + pxSize + 'px Georgia, "Times New Roman", ' + emojiStack + ", serif";
    }
    if (fontKey === "script") {
      return (
        "italic 700 " +
        pxSize +
        'px "Snell Roundhand", "Brush Script MT", "Segoe Script", cursive, ' +
        emojiStack +
        ", sans-serif"
      );
    }
    return (
      "700 " +
      pxSize +
      'px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, ' +
      emojiStack +
      ", sans-serif"
    );
  }

  function wrapLines(targetCtx, text, maxWidth) {
    var paragraphs = String(text || "").split(/\r?\n/);
    var lines = [];
    paragraphs.forEach(function (para) {
      var trimmed = para.trim();
      if (!trimmed) {
        return;
      }
      var words = trimmed.split(/\s+/);
      var cur = "";
      words.forEach(function (word) {
        var candidate = cur ? cur + " " + word : word;
        if (targetCtx.measureText(candidate).width <= maxWidth) {
          cur = candidate;
          return;
        }
        if (cur) {
          lines.push(cur);
          cur = "";
        }
        if (targetCtx.measureText(word).width <= maxWidth) {
          cur = word;
          return;
        }
        var chars = Array.from ? Array.from(word) : word.split("");
        var piece = "";
        chars.forEach(function (ch) {
          if (piece && targetCtx.measureText(piece + ch).width > maxWidth) {
            lines.push(piece);
            piece = ch;
          } else {
            piece += ch;
          }
        });
        cur = piece;
      });
      if (cur) {
        lines.push(cur);
      }
    });
    return lines;
  }

  function drawCaptionLayer(targetCtx, targetW, targetH, box, borderCaption, showGuide) {
    var text = (state.captionText || "").trim();
    if (!text) {
      return null;
    }

    var shortEdge = Math.min(targetW, targetH);
    var scaleRatio = CAPTION_FONT_SCALES[state.captionSize] || CAPTION_FONT_SCALES.md;
    var pxSize = Math.max(16, Math.round(shortEdge * scaleRatio));
    var stripTop = box.y + box.h;
    var stripH = Math.max(20, targetH - stripTop);
    if (borderCaption) {
      pxSize = Math.min(pxSize, Math.round(stripH * 0.48));
    }

    var maxTextW = borderCaption ? box.w * 0.92 : targetW * 0.88;
    var lines = [];
    var lineH = pxSize;
    for (var attempt = 0; attempt < 5; attempt++) {
      targetCtx.font = buildFontString(pxSize, state.captionFont);
      lines = wrapLines(targetCtx, text, maxTextW);
      if (!lines.length) {
        return null;
      }
      lineH = Math.round(pxSize * 1.18);
      if (!borderCaption || lines.length * lineH <= stripH * 0.86 || pxSize <= 14) {
        break;
      }
      pxSize = Math.max(14, Math.floor(pxSize * 0.82));
    }

    var maxLineW = 0;
    lines.forEach(function (line) {
      var w = targetCtx.measureText(line).width;
      if (w > maxLineW) {
        maxLineW = w;
      }
    });
    var totalH = lines.length * lineH;

    var cx;
    var cy;
    if (borderCaption) {
      cx = targetW / 2;
      cy = stripTop + stripH / 2;
    } else {
      cx = clamp(state.captionX, 0.08, 0.92) * targetW;
      cy = clamp(state.captionY, 0.08, 0.92) * targetH;
      var halfW = maxLineW / 2 + shortEdge * 0.02;
      var halfH = totalH / 2 + shortEdge * 0.01;
      cx = clamp(cx, Math.min(targetW / 2, halfW), Math.max(targetW / 2, targetW - halfW));
      cy = clamp(cy, Math.min(targetH / 2, halfH), Math.max(targetH / 2, targetH - halfH));
    }

    targetCtx.save();
    targetCtx.font = buildFontString(pxSize, state.captionFont);
    targetCtx.textAlign = "center";
    targetCtx.textBaseline = "middle";
    targetCtx.fillStyle = state.captionColor || (borderCaption ? "#111827" : "#ffffff");
    if (!borderCaption) {
      targetCtx.shadowColor = "rgba(0, 0, 0, 0.68)";
      targetCtx.shadowBlur = Math.max(4, pxSize * 0.16);
      targetCtx.shadowOffsetX = 0;
      targetCtx.shadowOffsetY = Math.max(2, pxSize * 0.06);
    }

    var firstY = cy - totalH / 2 + lineH / 2;
    lines.forEach(function (line, idx) {
      targetCtx.fillText(line, cx, firstY + idx * lineH);
    });
    targetCtx.restore();

    var pad = Math.max(8, shortEdge * 0.015);
    var rect = {
      x0: cx - maxLineW / 2 - pad,
      y0: cy - totalH / 2 - pad,
      x1: cx + maxLineW / 2 + pad,
      y1: cy + totalH / 2 + pad,
    };

    if (showGuide && !borderCaption) {
      targetCtx.save();
      targetCtx.strokeStyle = "rgba(37, 99, 235, 0.85)";
      targetCtx.lineWidth = Math.max(2, shortEdge * 0.004);
      targetCtx.setLineDash([8, 5]);
      targetCtx.strokeRect(rect.x0, rect.y0, rect.x1 - rect.x0, rect.y1 - rect.y0);
      targetCtx.restore();
    }

    return rect;
  }

  function renderTextLayerPngBlob(targetW, targetH) {
    return new Promise(function (resolve) {
      var text = (state.captionText || "").trim();
      if (!text) {
        resolve(null);
        return;
      }
      var outCanvas = document.createElement("canvas");
      outCanvas.width = targetW;
      outCanvas.height = targetH;
      var outCtx = outCanvas.getContext("2d");
      var borderCaption = state.captionPlacement === "border";
      var box = computeLayoutBoxes(targetW, targetH, state.mode, borderCaption);
      drawCaptionLayer(outCtx, targetW, targetH, box, borderCaption, false);
      outCanvas.toBlob(
        function (blob) {
          resolve(blob || null);
        },
        "image/png"
      );
    });
  }

  function updatePrintButtonLabel() {
    if (isSubmitting || cooldownEndsAt > Date.now()) {
      return;
    }
    var spec = SIZE_SPECS[state.size] || SIZE_SPECS["4x6"];
    printBtn.textContent = "Print " + spec.label + (state.copies > 1 ? " (\u00d7" + state.copies + ")" : "");
  }

  function openTray(trayName) {
    state.activeTray = trayName;
    syncControlsUi();
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(fitCanvasDisplaySize);
    }
    if (trayName === "text" && captionInput) {
      setTimeout(function () {
        captionInput.focus();
      }, 40);
    }
  }

  function syncControlsUi() {
    sizeButtons.forEach(function (btn) {
      var sizeId = btn.dataset.size;
      var active = sizeId === state.size;
      var specForBtn = SIZE_SPECS[sizeId] || SIZE_SPECS["4x6"];
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      btn.disabled = isSubmitting;

      var iconEl = btn.querySelector(".ori-icon");
      if (iconEl) {
        iconEl.classList.remove("ori-portrait", "ori-landscape", "ori-square");
        if (specForBtn.square) {
          iconEl.classList.add("ori-square");
        } else if (active && state.orientation === "landscape") {
          iconEl.classList.add("ori-landscape");
        } else {
          iconEl.classList.add("ori-portrait");
        }
      }
    });

    var isBorderMode = state.mode === "fit";
    modeToggleBtn.textContent = isBorderMode ? "Mode: Border" : "Mode: Fill";
    modeToggleBtn.classList.toggle("active", isBorderMode);
    modeToggleBtn.setAttribute("aria-pressed", isBorderMode ? "true" : "false");
    modeToggleBtn.disabled = isSubmitting;

    var hasOverlay = Boolean(state.overlay);
    var hasCaption = Boolean((state.captionText || "").trim());
    overlayTrayBtn.classList.toggle("active", hasOverlay || state.activeTray === "overlay");
    overlayTrayBtn.setAttribute("aria-expanded", state.activeTray === "overlay" ? "true" : "false");
    overlayTrayBtn.disabled = isSubmitting;
    if (overlayDot) {
      overlayDot.hidden = !hasOverlay;
    }

    textTrayBtn.classList.toggle("active", hasCaption || state.activeTray === "text");
    textTrayBtn.setAttribute("aria-expanded", state.activeTray === "text" ? "true" : "false");
    textTrayBtn.disabled = isSubmitting;
    if (textDot) {
      textDot.hidden = !hasCaption;
    }

    if (mainControls && overlayTray && textTray) {
      mainControls.hidden = state.activeTray !== null;
      overlayTray.hidden = state.activeTray !== "overlay";
      textTray.hidden = state.activeTray !== "text";
    }

    overlayCards.forEach(function (card) {
      var ovId = card.dataset.overlay || "";
      var active = ovId === state.overlay;
      card.classList.toggle("active", active);
      card.setAttribute("aria-selected", active ? "true" : "false");
    });

    if (captionInput && captionInput.value !== state.captionText) {
      captionInput.value = state.captionText;
    }

    placementButtons.forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.placement === state.captionPlacement);
    });
    if (captionPosGroup) {
      captionPosGroup.hidden = state.captionPlacement === "border";
    }
    posButtons.forEach(function (btn) {
      var targetY = parseFloat(btn.dataset.posY);
      btn.classList.toggle("active", Math.abs(state.captionY - targetY) < 0.08);
    });
    swatchButtons.forEach(function (btn) {
      btn.classList.toggle("active", (btn.dataset.color || "").toLowerCase() === state.captionColor.toLowerCase());
    });
    captionSizeButtons.forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.captionSize === state.captionSize);
    });
    captionFontButtons.forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.captionFont === state.captionFont);
    });

    rotateBtn.disabled = isSubmitting;
    resetBtn.disabled = isSubmitting;
    changeBtn.disabled = isSubmitting;

    zoomSlider.value = state.zoom.toFixed(2);
    zoomSlider.disabled = isSubmitting;
    zoomReadout.textContent = state.zoom.toFixed(1) + "\u00d7";
    zoomOutBtn.disabled = isSubmitting || state.zoom <= 1.001;
    zoomInBtn.disabled = isSubmitting || state.zoom >= 3.999;

    copiesValueEl.textContent = String(state.copies);
    copiesDecBtn.disabled = isSubmitting || state.copies <= 1;
    copiesIncBtn.disabled = isSubmitting || state.copies >= maxCopies;

    updatePrintButtonLabel();
  }

  function fitCanvasDisplaySize() {
    if (!canvasHolder || !canvas || previewSection.hidden) {
      return;
    }
    var availW = Math.max(60, canvasHolder.clientWidth - 16);
    var availH = Math.max(60, canvasHolder.clientHeight - 16);
    if (!canvas.width || !canvas.height) {
      return;
    }
    var ratio = canvas.width / canvas.height;
    var dispW = availW;
    var dispH = dispW / ratio;
    if (dispH > availH) {
      dispH = availH;
      dispW = dispH * ratio;
    }
    canvas.style.width = Math.floor(dispW) + "px";
    canvas.style.height = Math.floor(dispH) + "px";
  }

  function renderPreview() {
    if (!loadedImg || !ctx) {
      return;
    }
    var natW = loadedImg.naturalWidth || loadedImg.width;
    var natH = loadedImg.naturalHeight || loadedImg.height;
    if (!natW || !natH) {
      return;
    }

    var dims = getDimensionsForSpec(SIZE_SPECS, state.size, state.orientation);
    var targetW = dims[0];
    var targetH = dims[1];
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    fitCanvasDisplaySize();

    var rotSwapped = (state.rotation % 180) !== 0;
    var rotW = rotSwapped ? natH : natW;
    var rotH = rotSwapped ? natW : natH;

    var hasCaption = Boolean((state.captionText || "").trim());
    var borderCaption = state.captionPlacement === "border" && hasCaption;
    var box = computeLayoutBoxes(targetW, targetH, state.mode, borderCaption);
    lastBox = box;

    var baseScale = state.mode === "fill"
      ? Math.max(box.w / rotW, box.h / rotH)
      : Math.min(box.w / rotW, box.h / rotH);
    var scale = baseScale * state.zoom;
    var drawW = rotW * scale;
    var drawH = rotH * scale;

    var maxPanX = Math.abs(drawW - box.w) / (2 * box.w);
    var maxPanY = Math.abs(drawH - box.h) / (2 * box.h);
    state.panX = clamp(state.panX, -maxPanX, maxPanX);
    state.panY = clamp(state.panY, -maxPanY, maxPanY);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, targetH);

    var centerX = box.x + box.w / 2 + state.panX * box.w;
    var centerY = box.y + box.h / 2 + state.panY * box.h;

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();

    ctx.translate(centerX, centerY);
    ctx.rotate((state.rotation * Math.PI) / 180);
    ctx.drawImage(
      loadedImg,
      (-natW * scale) / 2,
      (-natH * scale) / 2,
      natW * scale,
      natH * scale
    );
    ctx.restore();

    if (state.mode === "fit" || borderCaption) {
      ctx.save();
      ctx.strokeStyle = "rgba(17, 24, 39, 0.10)";
      ctx.lineWidth = 2;
      ctx.strokeRect(box.x, box.y, box.w, box.h);
      ctx.restore();
    }

    var inPhotoFrame = borderCaption || state.mode === "fit";
    var ovDest = inPhotoFrame ? box : { x: 0, y: 0, w: targetW, h: targetH };
    var ovImg = getOverlayImageFor(state.overlay, state.size, ovDest.w, ovDest.h);
    if (ovImg) {
      ctx.drawImage(ovImg, ovDest.x, ovDest.y, ovDest.w, ovDest.h);
    }

    lastCaptionRect = drawCaptionLayer(
      ctx,
      targetW,
      targetH,
      box,
      borderCaption,
      dragCaptionActive || state.activeTray === "text"
    );

    if (state.isInteracting && !dragCaptionActive) {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(box.x + box.w / 3, box.y);
      ctx.lineTo(box.x + box.w / 3, box.y + box.h);
      ctx.moveTo(box.x + (2 * box.w) / 3, box.y);
      ctx.lineTo(box.x + (2 * box.w) / 3, box.y + box.h);
      ctx.moveTo(box.x, box.y + box.h / 3);
      ctx.lineTo(box.x + box.w, box.y + box.h / 3);
      ctx.moveTo(box.x, box.y + (2 * box.h) / 3);
      ctx.lineTo(box.x + box.w, box.y + (2 * box.h) / 3);
      ctx.stroke();
      ctx.restore();
    }
  }

  function applyPanDelta(dxCss, dyCss) {
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }
    var scaleX = canvas.width / rect.width;
    var scaleY = canvas.height / rect.height;
    state.panX += (dxCss * scaleX) / lastBox.w;
    state.panY += (dyCss * scaleY) / lastBox.h;
  }

  function applyCaptionDelta(dxCss, dyCss) {
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }
    state.captionX = clamp(state.captionX + dxCss / rect.width, 0.08, 0.92);
    state.captionY = clamp(state.captionY + dyCss / rect.height, 0.08, 0.92);
    posButtons.forEach(function (btn) {
      var targetY = parseFloat(btn.dataset.posY);
      btn.classList.toggle("active", Math.abs(state.captionY - targetY) < 0.08);
    });
  }

  function hitTestCaption(clientX, clientY) {
    if (
      state.captionPlacement === "border" ||
      !(state.captionText || "").trim() ||
      !lastCaptionRect
    ) {
      return false;
    }
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return false;
    }
    var px = ((clientX - rect.left) / rect.width) * canvas.width;
    var py = ((clientY - rect.top) / rect.height) * canvas.height;
    var slop = 36 * (canvas.width / rect.width);
    return (
      px >= lastCaptionRect.x0 - slop &&
      px <= lastCaptionRect.x1 + slop &&
      py >= lastCaptionRect.y0 - slop &&
      py <= lastCaptionRect.y1 + slop
    );
  }

  function refreshCooldownUi() {
    var remMs = cooldownEndsAt - Date.now();
    if (remMs <= 0) {
      if (cooldownTimer !== null) {
        clearInterval(cooldownTimer);
        cooldownTimer = null;
      }
      anotherBtn.disabled = false;
      anotherBtn.textContent = "Print Another Photo";
      if (reprintLastBtn) {
        reprintLastBtn.disabled = false;
      }
      if (!isSubmitting) {
        printBtn.disabled = false;
        updatePrintButtonLabel();
      }
      return;
    }

    var remSec = Math.ceil(remMs / 1000);
    anotherBtn.disabled = false;
    anotherBtn.textContent = "Print Another Photo";
    if (reprintLastBtn) {
      reprintLastBtn.disabled = false;
    }
    if (!isSubmitting) {
      printBtn.disabled = true;
      printBtn.textContent = "Please wait " + remSec + "s...";
    }
  }

  function startCooldown(seconds) {
    if (!seconds || seconds <= 0) {
      return;
    }
    var targetEnd = Date.now() + seconds * 1000;
    if (targetEnd > cooldownEndsAt) {
      cooldownEndsAt = targetEnd;
    }
    if (cooldownTimer === null) {
      cooldownTimer = setInterval(refreshCooldownUi, 250);
    }
    refreshCooldownUi();
  }

  function resetCaptionDefaults() {
    state.captionText = "";
    state.captionPlacement = "border";
    state.captionColor = "#111827";
    state.captionSize = "md";
    state.captionFont = "sans";
    state.captionX = 0.5;
    state.captionY = 0.85;
    state.colorCustomized = false;
    lastCaptionRect = null;
  }

  function resetFramingDefaults() {
    if (!loadedImg) {
      return;
    }
    var natW = loadedImg.naturalWidth || loadedImg.width;
    var natH = loadedImg.naturalHeight || loadedImg.height;
    state.orientation = natW > natH ? "landscape" : "portrait";
    state.zoom = 1.0;
    state.panX = 0.0;
    state.panY = 0.0;
    state.rotation = 0;
  }

  function resetToPicker() {
    stopPoll();
    revokeCurrentUrl();
    selectedFile = null;
    loadedImg = null;
    isSubmitting = false;
    state.copies = 1;
    state.isInteracting = false;
    state.overlay = "";
    state.activeTray = null;
    resetCaptionDefaults();
    photoInput.value = "";
    progressBox.hidden = true;
    progressFill.style.width = "0%";
    progressPct.textContent = "0%";
    printBtn.disabled = cooldownEndsAt > Date.now();
    updatePrintButtonLabel();
    showError("");
    document.body.classList.remove("editing");
    if (guestHeader) {
      guestHeader.hidden = false;
    }
    previewSection.hidden = true;
    resultSection.hidden = true;
    pickSection.hidden = false;
  }

  function isHeicFile(file) {
    var name = (file.name || "").toLowerCase();
    var type = (file.type || "").toLowerCase();
    return (
      type === "image/heic" ||
      type === "image/heif" ||
      name.endsWith(".heic") ||
      name.endsWith(".heif")
    );
  }

  function prepareUploadBlob(file, img) {
    return new Promise(function (resolve) {
      if (!isHeicFile(file)) {
        resolve({ blob: file, filename: file.name || "photo.jpg" });
        return;
      }
      var natW = img.naturalWidth || img.width;
      var natH = img.naturalHeight || img.height;
      var maxEdge = 2400;
      var scale = Math.min(1, maxEdge / Math.max(natW, natH));
      var outCanvas = document.createElement("canvas");
      outCanvas.width = Math.max(1, Math.round(natW * scale));
      outCanvas.height = Math.max(1, Math.round(natH * scale));
      var outCtx = outCanvas.getContext("2d");
      outCtx.fillStyle = "#ffffff";
      outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      outCtx.drawImage(img, 0, 0, outCanvas.width, outCanvas.height);
      outCanvas.toBlob(
        function (blob) {
          if (blob) {
            resolve({ blob: blob, filename: "photo.jpg" });
          } else {
            resolve({ blob: file, filename: file.name || "photo.jpg" });
          }
        },
        "image/jpeg",
        0.92
      );
    });
  }

  function pollJobStatus(jobId) {
    stopPoll();
    pollTimer = setInterval(function () {
      fetch("/api/job/" + encodeURIComponent(jobId))
        .then(function (resp) {
          if (!resp.ok) {
            throw new Error("Status unavailable");
          }
          return resp.json();
        })
        .then(function (data) {
          if (data.status === "printed") {
            jobStatusText.textContent = "Printed! Pick up your photo at the booth.";
            stopPoll();
          } else if (data.status === "printing") {
            jobStatusText.textContent = "Printing right now...";
          } else if (data.status === "queued") {
            if (data.paused) {
              jobStatusText.textContent = "Queued (printing paused temporarily by host).";
            } else {
              var pos = data.queue_position || 1;
              jobStatusText.textContent = "In print queue (position #" + pos + ")...";
            }
          } else if (data.status === "failed") {
            jobStatusText.textContent = "Print issue: " + (data.error || "Check printer at the booth.");
            stopPoll();
          }
        })
        .catch(function () {});
    }, 1500);
  }

  /* Touch & Mouse Framing + Text Drag Gestures */
  function touchDist(t0, t1) {
    return Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
  }

  function touchMid(t0, t1) {
    return { x: (t0.clientX + t1.clientX) / 2, y: (t0.clientY + t1.clientY) / 2 };
  }

  canvas.addEventListener(
    "touchstart",
    function (e) {
      if (isSubmitting || !loadedImg) {
        return;
      }
      e.preventDefault();
      state.isInteracting = true;
      if (e.touches.length === 1) {
        var t0 = e.touches[0];
        if (hitTestCaption(t0.clientX, t0.clientY)) {
          dragCaptionActive = true;
          dragActive = false;
        } else {
          dragCaptionActive = false;
          dragActive = true;
        }
        lastPointer = { x: t0.clientX, y: t0.clientY };
      } else if (e.touches.length >= 2) {
        dragActive = false;
        dragCaptionActive = false;
        pinchStartDist = Math.max(10, touchDist(e.touches[0], e.touches[1]));
        pinchStartZoom = state.zoom;
        pinchLastMid = touchMid(e.touches[0], e.touches[1]);
      }
      renderPreview();
    },
    { passive: false }
  );

  canvas.addEventListener(
    "touchmove",
    function (e) {
      if (isSubmitting || !loadedImg) {
        return;
      }
      e.preventDefault();
      if (e.touches.length === 1 && dragCaptionActive && lastPointer) {
        var tc = e.touches[0];
        applyCaptionDelta(tc.clientX - lastPointer.x, tc.clientY - lastPointer.y);
        lastPointer = { x: tc.clientX, y: tc.clientY };
        renderPreview();
      } else if (e.touches.length === 1 && dragActive && lastPointer) {
        var t = e.touches[0];
        applyPanDelta(t.clientX - lastPointer.x, t.clientY - lastPointer.y);
        lastPointer = { x: t.clientX, y: t.clientY };
        renderPreview();
      } else if (e.touches.length >= 2) {
        var dist = touchDist(e.touches[0], e.touches[1]);
        var mid = touchMid(e.touches[0], e.touches[1]);
        state.zoom = clamp(pinchStartZoom * (dist / pinchStartDist), 1.0, 4.0);
        if (pinchLastMid) {
          applyPanDelta(mid.x - pinchLastMid.x, mid.y - pinchLastMid.y);
        }
        pinchLastMid = mid;
        syncControlsUi();
        renderPreview();
      }
    },
    { passive: false }
  );

  function handleTouchEnd(e) {
    if (e.touches.length === 1) {
      dragCaptionActive = false;
      dragActive = true;
      lastPointer = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      pinchLastMid = null;
    } else if (e.touches.length === 0) {
      dragActive = false;
      dragCaptionActive = false;
      lastPointer = null;
      pinchLastMid = null;
      state.isInteracting = false;
    }
    renderPreview();
  }

  canvas.addEventListener("touchend", handleTouchEnd);
  canvas.addEventListener("touchcancel", handleTouchEnd);

  canvas.addEventListener("mousedown", function (e) {
    if (isSubmitting || !loadedImg || e.button !== 0) {
      return;
    }
    e.preventDefault();
    if (hitTestCaption(e.clientX, e.clientY)) {
      dragCaptionActive = true;
      dragActive = false;
    } else {
      dragCaptionActive = false;
      dragActive = true;
    }
    state.isInteracting = true;
    lastPointer = { x: e.clientX, y: e.clientY };
    renderPreview();
  });

  window.addEventListener("mousemove", function (e) {
    if ((!dragActive && !dragCaptionActive) || !lastPointer) {
      return;
    }
    if (dragCaptionActive) {
      applyCaptionDelta(e.clientX - lastPointer.x, e.clientY - lastPointer.y);
    } else {
      applyPanDelta(e.clientX - lastPointer.x, e.clientY - lastPointer.y);
    }
    lastPointer = { x: e.clientX, y: e.clientY };
    renderPreview();
  });

  window.addEventListener("mouseup", function () {
    if (!dragActive && !dragCaptionActive) {
      return;
    }
    dragActive = false;
    dragCaptionActive = false;
    lastPointer = null;
    state.isInteracting = false;
    renderPreview();
  });

  canvas.addEventListener(
    "wheel",
    function (e) {
      if (isSubmitting || !loadedImg) {
        return;
      }
      e.preventDefault();
      var delta = e.deltaY < 0 ? 0.12 : -0.12;
      state.zoom = clamp(state.zoom + delta, 1.0, 4.0);
      syncControlsUi();
      renderPreview();
    },
    { passive: false }
  );

  /* Photo Pick & Control Listeners */
  photoInput.addEventListener("change", function () {
    var files = photoInput.files;
    if (!files || !files.length) {
      return;
    }
    var file = files[0];
    showError("");
    revokeCurrentUrl();

    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      selectedFile = file;
      loadedImg = img;
      objectUrl = url;
      state.size = defaultSize;
      state.mode = "fill";
      state.copies = 1;
      state.overlay = "";
      state.activeTray = null;
      resetCaptionDefaults();
      resetFramingDefaults();
      document.body.classList.add("editing");
      if (guestHeader) {
        guestHeader.hidden = true;
      }
      pickSection.hidden = true;
      resultSection.hidden = true;
      previewSection.hidden = false;
      progressBox.hidden = true;
      syncControlsUi();
      renderPreview();
      refreshCooldownUi();
      if (window.requestAnimationFrame) {
        window.requestAnimationFrame(fitCanvasDisplaySize);
      }
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      photoInput.value = "";
      showError("Could not read that image format. Please choose a JPEG or PNG photo.");
    };
    img.src = url;
  });

  sizeButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (isSubmitting) {
        return;
      }
      var next = btn.dataset.size;
      var spec = SIZE_SPECS[next];
      if (!spec) {
        return;
      }
      if (state.size === next && !spec.square) {
        state.orientation = state.orientation === "landscape" ? "portrait" : "landscape";
      } else {
        state.size = next;
      }
      syncControlsUi();
      renderPreview();
    });
  });

  modeToggleBtn.addEventListener("click", function () {
    if (isSubmitting) {
      return;
    }
    state.mode = state.mode === "fit" ? "fill" : "fit";
    syncControlsUi();
    renderPreview();
  });

  overlayTrayBtn.addEventListener("click", function () {
    if (isSubmitting) {
      return;
    }
    openTray(state.activeTray === "overlay" ? null : "overlay");
  });

  overlayDoneBtn.addEventListener("click", function () {
    openTray(null);
  });

  overlayNoneBtn.addEventListener("click", function () {
    if (isSubmitting) {
      return;
    }
    state.overlay = "";
    syncControlsUi();
    renderPreview();
  });

  overlayCards.forEach(function (card) {
    card.addEventListener("click", function () {
      if (isSubmitting) {
        return;
      }
      state.overlay = card.dataset.overlay || "";
      syncControlsUi();
      renderPreview();
    });
  });

  textTrayBtn.addEventListener("click", function () {
    if (isSubmitting) {
      return;
    }
    openTray(state.activeTray === "text" ? null : "text");
  });

  textDoneBtn.addEventListener("click", function () {
    openTray(null);
    renderPreview();
  });

  captionClearBtn.addEventListener("click", function () {
    if (isSubmitting) {
      return;
    }
    resetCaptionDefaults();
    syncControlsUi();
    renderPreview();
  });

  captionInput.addEventListener("input", function () {
    state.captionText = captionInput.value.slice(0, 80);
    syncControlsUi();
    renderPreview();
  });

  emojiButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (isSubmitting) {
        return;
      }
      var emoji = btn.dataset.emoji || "";
      if (!emoji) {
        return;
      }
      var cur = captionInput.value || "";
      var start = typeof captionInput.selectionStart === "number" ? captionInput.selectionStart : cur.length;
      var end = typeof captionInput.selectionEnd === "number" ? captionInput.selectionEnd : cur.length;
      var nextVal = (cur.slice(0, start) + emoji + cur.slice(end)).slice(0, 80);
      state.captionText = nextVal;
      captionInput.value = nextVal;
      syncControlsUi();
      renderPreview();
    });
  });

  placementButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (isSubmitting) {
        return;
      }
      var nextPlace = btn.dataset.placement === "image" ? "image" : "border";
      if (nextPlace === state.captionPlacement) {
        return;
      }
      state.captionPlacement = nextPlace;
      if (nextPlace === "border" && (!state.colorCustomized || state.captionColor.toLowerCase() === "#ffffff")) {
        state.captionColor = "#111827";
      } else if (nextPlace === "image" && (!state.colorCustomized || state.captionColor.toLowerCase() === "#111827")) {
        state.captionColor = "#ffffff";
      }
      syncControlsUi();
      renderPreview();
    });
  });

  posButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (isSubmitting) {
        return;
      }
      var targetY = parseFloat(btn.dataset.posY);
      if (!isNaN(targetY)) {
        state.captionX = 0.5;
        state.captionY = clamp(targetY, 0.08, 0.92);
        syncControlsUi();
        renderPreview();
      }
    });
  });

  swatchButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (isSubmitting) {
        return;
      }
      var color = btn.dataset.color || "";
      if (!color) {
        return;
      }
      state.captionColor = color;
      state.colorCustomized = true;
      syncControlsUi();
      renderPreview();
    });
  });

  captionSizeButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (isSubmitting) {
        return;
      }
      state.captionSize = btn.dataset.captionSize || "md";
      syncControlsUi();
      renderPreview();
    });
  });

  captionFontButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (isSubmitting) {
        return;
      }
      state.captionFont = btn.dataset.captionFont || "sans";
      syncControlsUi();
      renderPreview();
    });
  });

  window.addEventListener("resize", fitCanvasDisplaySize);
  if (window.ResizeObserver && canvasHolder) {
    new ResizeObserver(fitCanvasDisplaySize).observe(canvasHolder);
  }

  zoomSlider.addEventListener("input", function () {
    if (isSubmitting) {
      return;
    }
    state.zoom = clamp(parseFloat(zoomSlider.value) || 1.0, 1.0, 4.0);
    syncControlsUi();
    renderPreview();
  });

  zoomOutBtn.addEventListener("click", function () {
    if (isSubmitting) {
      return;
    }
    state.zoom = clamp(state.zoom - 0.2, 1.0, 4.0);
    syncControlsUi();
    renderPreview();
  });

  zoomInBtn.addEventListener("click", function () {
    if (isSubmitting) {
      return;
    }
    state.zoom = clamp(state.zoom + 0.2, 1.0, 4.0);
    syncControlsUi();
    renderPreview();
  });

  rotateBtn.addEventListener("click", function () {
    if (isSubmitting || !loadedImg) {
      return;
    }
    state.rotation = (state.rotation + 90) % 360;
    syncControlsUi();
    renderPreview();
  });

  resetBtn.addEventListener("click", function () {
    if (isSubmitting || !loadedImg) {
      return;
    }
    state.overlay = "";
    state.activeTray = null;
    resetCaptionDefaults();
    resetFramingDefaults();
    syncControlsUi();
    renderPreview();
  });

  copiesDecBtn.addEventListener("click", function () {
    if (isSubmitting) {
      return;
    }
    state.copies = Math.max(1, state.copies - 1);
    syncControlsUi();
  });

  copiesIncBtn.addEventListener("click", function () {
    if (isSubmitting) {
      return;
    }
    state.copies = Math.min(maxCopies, state.copies + 1);
    syncControlsUi();
  });

  changeBtn.addEventListener("click", function () {
    if (isSubmitting) {
      return;
    }
    photoInput.value = "";
    photoInput.click();
  });

  anotherBtn.addEventListener("click", function () {
    resetToPicker();
  });

  if (reprintLastBtn) {
    reprintLastBtn.addEventListener("click", function () {
      restoreLastPrintedPhoto();
    });
  }

  if (pickLastBtn) {
    pickLastBtn.addEventListener("click", function () {
      restoreLastPrintedPhoto();
    });
  }

  (function loadInitialLastPhoto() {
    fetch("/api/last-photo", { cache: "no-store" })
      .then(function (resp) {
        return resp.ok ? resp.json() : null;
      })
      .then(function (data) {
        if (!data || !data.available || !data.job) {
          return;
        }
        lastServerJob = data.job;
        updateLastPhotoCard(data.job.thumb_url || data.job.image_url, {
          size: data.job.size,
          zoom: data.job.zoom,
          overlay: data.job.overlay,
          captionText: data.job.caption_text,
        });
      })
      .catch(function () {});
  })();

  printBtn.addEventListener("click", function () {
    if (isSubmitting || !selectedFile || !loadedImg) {
      return;
    }
    if (cooldownEndsAt > Date.now()) {
      refreshCooldownUi();
      return;
    }

    isSubmitting = true;
    state.activeTray = null;
    printBtn.disabled = true;
    printBtn.textContent = "Sending...";
    syncControlsUi();
    showError("");
    progressBox.hidden = false;
    progressLabel.textContent = "Uploading photo...";
    progressPct.textContent = "0%";
    progressFill.style.width = "0%";

    var outDims = getDimensionsForSpec(PRINT_DIMS, state.size, state.orientation);
    Promise.all([
      prepareUploadBlob(selectedFile, loadedImg),
      renderTextLayerPngBlob(outDims[0], outDims[1]),
    ]).then(function (results) {
      var uploadPayload = results[0];
      var textBlob = results[1];
      var formData = new FormData();
      formData.append("photo", uploadPayload.blob, uploadPayload.filename);
      formData.append("size", state.size);
      formData.append("mode", state.mode);
      formData.append("orientation", (SIZE_SPECS[state.size] && SIZE_SPECS[state.size].square) ? "auto" : state.orientation);
      formData.append("zoom", state.zoom.toFixed(4));
      formData.append("pan_x", state.panX.toFixed(5));
      formData.append("pan_y", state.panY.toFixed(5));
      formData.append("rotation", String(state.rotation));
      formData.append("copies", String(state.copies));
      formData.append("overlay", state.overlay || "");
      formData.append("caption_text", (state.captionText || "").trim());
      formData.append("caption_placement", state.captionPlacement);
      formData.append("caption_color", state.captionColor);
      formData.append("caption_size", state.captionSize);
      formData.append("caption_font", state.captionFont);
      formData.append("caption_x", state.captionX.toFixed(4));
      formData.append("caption_y", state.captionY.toFixed(4));
      if (textBlob) {
        formData.append("text_layer", textBlob, "text_layer.png");
      }

      var xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/print", true);

      xhr.upload.onprogress = function (evt) {
        if (evt.lengthComputable) {
          var pct = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
          progressFill.style.width = pct + "%";
          progressPct.textContent = pct + "%";
          if (pct >= 100) {
            progressLabel.textContent = "Adding to print queue...";
          }
        }
      };

      xhr.onload = function () {
        isSubmitting = false;
        syncControlsUi();
        var data = {};
        try {
          data = JSON.parse(xhr.responseText || "{}");
        } catch (_e) {
          data = {};
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          var savedSettings = snapshotCurrentSettings();
          if (lastPrinted && lastPrinted.objectUrl && lastPrinted.objectUrl !== objectUrl) {
            URL.revokeObjectURL(lastPrinted.objectUrl);
          }
          lastPrinted = {
            file: selectedFile,
            img: loadedImg,
            objectUrl: objectUrl,
            thumbUrl: objectUrl,
            settings: savedSettings,
          };
          lastServerJob = null;
          updateLastPhotoCard(objectUrl, savedSettings);
          if (reprintLastBtn) {
            reprintLastBtn.hidden = false;
          }

          document.body.classList.remove("editing");
          if (guestHeader) {
            guestHeader.hidden = false;
          }
          previewSection.hidden = true;
          resultSection.hidden = false;
          if (data.paused) {
            jobStatusText.textContent = "Queued (printing paused temporarily by host).";
          } else {
            var pos = data.queue_position || 1;
            jobStatusText.textContent = "In print queue (position #" + pos + ")...";
          }
          startCooldown(
            typeof data.cooldown_seconds === "number" ? data.cooldown_seconds : cooldownTotal
          );
          if (data.job_id) {
            pollJobStatus(data.job_id);
          }
          return;
        }

        progressBox.hidden = true;
        if (xhr.status === 429) {
          var waitSec = parseInt(data.retry_after || cooldownTotal, 10) || cooldownTotal;
          startCooldown(waitSec);
          showError(data.error || "Please wait a few seconds before printing again.");
          return;
        }

        printBtn.disabled = false;
        updatePrintButtonLabel();
        showError(data.error || "Upload failed (" + xhr.status + "). Please try again.");
      };

      xhr.onerror = function () {
        isSubmitting = false;
        progressBox.hidden = true;
        printBtn.disabled = false;
        syncControlsUi();
        showError("Connection lost. Make sure you are still connected to the Photo Booth Wi-Fi.");
      };

      xhr.send(formData);
    });
  });
})();
