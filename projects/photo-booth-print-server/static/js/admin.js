(function () {
  "use strict";

  var statQueue = document.getElementById("stat-queue");
  var statPrinted = document.getElementById("stat-printed");
  var statPrinter = document.getElementById("stat-printer");
  var statPrinterStatus = document.getElementById("stat-printer-status");
  var statIps = document.getElementById("stat-ips");
  var pausedBanner = document.getElementById("paused-banner");
  var adminAlert = document.getElementById("admin-alert");
  var queueStateTitle = document.getElementById("queue-state-title");
  var pauseBtn = document.getElementById("pause-btn");
  var jobsGrid = document.getElementById("jobs-grid");
  var jobsEmpty = document.getElementById("jobs-empty");

  var currentPaused = false;
  var lastJobsSignature = "";

  function showAlert(msg) {
    if (!msg) {
      adminAlert.hidden = true;
      adminAlert.textContent = "";
      return;
    }
    adminAlert.textContent = msg;
    adminAlert.hidden = false;
  }

  function formatTime(isoStr) {
    if (!isoStr) {
      return "";
    }
    var parts = isoStr.split("T");
    return parts.length > 1 ? parts[1].slice(0, 8) : isoStr;
  }

  function updatePauseUi(paused) {
    currentPaused = !!paused;
    pausedBanner.hidden = !currentPaused;
    if (currentPaused) {
      queueStateTitle.textContent = "Printing Paused";
      pauseBtn.textContent = "Resume Printing";
      pauseBtn.classList.remove("btn-warning");
      pauseBtn.classList.add("btn-success");
    } else {
      queueStateTitle.textContent = "Printing Active";
      pauseBtn.textContent = "Pause Printing";
      pauseBtn.classList.remove("btn-success");
      pauseBtn.classList.add("btn-warning");
    }
  }

  function createJobCard(job) {
    var card = document.createElement("article");
    card.className = "job-card";

    var thumbWrap = document.createElement("div");
    thumbWrap.className = "job-thumb-wrap";
    var img = document.createElement("img");
    img.loading = "lazy";
    img.alt = "Photo " + job.id;
    img.src = "/admin/thumb/" + encodeURIComponent(job.thumb_filename);
    thumbWrap.appendChild(img);
    card.appendChild(thumbWrap);

    var body = document.createElement("div");
    body.className = "job-body";

    var row1 = document.createElement("div");
    row1.className = "job-row";

    var badge = document.createElement("span");
    badge.className = "status-pill status-" + job.status;
    badge.textContent = job.status;
    row1.appendChild(badge);

    var timeEl = document.createElement("span");
    timeEl.className = "job-time";
    timeEl.textContent = formatTime(job.created_at);
    row1.appendChild(timeEl);
    body.appendChild(row1);

    var row2 = document.createElement("div");
    row2.className = "job-row";
    var modeLabel = document.createElement("span");
    modeLabel.className = "pill-badge";
    var sizeText = String(job.size || "4x6").replace("x", "\u00d7") + '"';
    var modeText = job.mode === "fit" ? "Border" : "Fill";
    var copiesText = job.copies && job.copies > 1 ? " \u00b7 \u00d7" + job.copies : "";
    var reprintText = job.is_reprint ? " \u00b7 Reprint" : "";
    modeLabel.textContent = sizeText + " \u00b7 " + modeText + copiesText + reprintText;
    row2.appendChild(modeLabel);
    body.appendChild(row2);

    if (job.error) {
      var errEl = document.createElement("div");
      errEl.className = "job-error";
      errEl.textContent = job.error;
      body.appendChild(errEl);
    }

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-secondary btn-sm";
    btn.textContent = "Reprint";
    btn.addEventListener("click", function () {
      triggerReprint(job.id, btn);
    });
    body.appendChild(btn);

    card.appendChild(body);
    return card;
  }

  function renderJobs(jobs) {
    if (!jobs || !jobs.length) {
      if (lastJobsSignature !== "empty") {
        jobsGrid.innerHTML = "";
        lastJobsSignature = "empty";
      }
      jobsEmpty.hidden = false;
      return;
    }

    jobsEmpty.hidden = true;
    var sig = jobs
      .map(function (j) {
        return j.id + ":" + j.status + ":" + (j.size || "") + ":" + (j.copies || 1) + ":" + (j.error || "");
      })
      .join("|");
    if (sig === lastJobsSignature) {
      return;
    }
    lastJobsSignature = sig;

    var frag = document.createDocumentFragment();
    jobs.forEach(function (job) {
      frag.appendChild(createJobCard(job));
    });
    jobsGrid.innerHTML = "";
    jobsGrid.appendChild(frag);
  }

  function triggerReprint(jobId, btn) {
    btn.disabled = true;
    btn.textContent = "Queuing...";
    showAlert("");
    fetch("/api/admin/reprint/" + encodeURIComponent(jobId), {
      method: "POST",
    })
      .then(function (resp) {
        if (!resp.ok) {
          return resp.json().then(function (d) {
            throw new Error(d.error || "Reprint failed");
          });
        }
        return resp.json();
      })
      .then(function () {
        btn.textContent = "Queued!";
        fetchStatus();
      })
      .catch(function (err) {
        btn.disabled = false;
        btn.textContent = "Reprint";
        showAlert(err.message);
      });
  }

  function fetchStatus() {
    fetch("/api/admin/status")
      .then(function (resp) {
        if (resp.status === 401) {
          window.location.reload();
          return null;
        }
        if (!resp.ok) {
          throw new Error("Failed to load status");
        }
        return resp.json();
      })
      .then(function (data) {
        if (!data) {
          return;
        }
        statQueue.textContent = String(data.pending_count || 0);
        statPrinted.textContent =
          (data.total_printed || 0) + " completed" +
          (data.printing_count ? " \u00b7 1 printing now" : "");

        var printer = data.printer || {};
        statPrinter.textContent = printer.name || "Unknown";
        var statusLine = printer.status || "-";
        if (printer.is_fallback) {
          statusLine += " (using Windows default fallback)";
        }
        if (printer.spooler_jobs) {
          statusLine += " \u00b7 " + printer.spooler_jobs + " in Windows spooler";
        }
        statPrinterStatus.textContent = statusLine;

        var server = data.server || {};
        if (server.detected_ips && server.detected_ips.length) {
          statIps.textContent = "IP: " + server.detected_ips.join(", ") + " (port " + server.port + ")";
        }

        updatePauseUi(data.paused);
        renderJobs(data.jobs || []);
      })
      .catch(function (err) {
        showAlert(err.message);
      });
  }

  pauseBtn.addEventListener("click", function () {
    pauseBtn.disabled = true;
    showAlert("");
    fetch("/api/admin/pause", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paused: !currentPaused }),
    })
      .then(function (resp) {
        if (!resp.ok) {
          throw new Error("Could not update pause state");
        }
        return resp.json();
      })
      .then(function (data) {
        updatePauseUi(data.paused);
        fetchStatus();
      })
      .catch(function (err) {
        showAlert(err.message);
      })
      .finally(function () {
        pauseBtn.disabled = false;
      });
  });

  fetchStatus();
  setInterval(function () {
    if (!document.hidden) {
      fetchStatus();
    }
  }, 3000);
})();
