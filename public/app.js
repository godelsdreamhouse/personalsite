(function () {
  var links = Array.prototype.slice.call(document.querySelectorAll("[data-view]"));
  var panels = Array.prototype.slice.call(document.querySelectorAll("[data-view-panel]"));
  var command = document.getElementById("command");
  var terminal = document.querySelector(".terminal");
  var visitOverlays = ["grain", "ants"];

  function getVisitCount() {
    try {
      return Number(window.localStorage.getItem("visit-count") || "0");
    } catch {
      return 0;
    }
  }

  function setVisitCount(count) {
    try {
      window.localStorage.setItem("visit-count", String(count));
    } catch {
      // Browsers can disable localStorage; fall back to visit 0 for that session.
    }
  }

  function setVisitOverlay() {
    var visitCount = getVisitCount();
    var overlay = visitOverlays[visitCount % visitOverlays.length];
    document.documentElement.setAttribute("data-visit-overlay", overlay);
    setVisitCount(visitCount + 1);

    if (overlay === "ants") {
      antsCursor({
        color: "#db4437",
        followRange: 70,
        numberOfAnts: 24,
        speed: 1.15,
      });
    }
  }

  function getViewFromHash() {
    var hash = window.location.hash.replace("#", "");
    if (hash === "childcare-education") {
      return "childcare";
    }
    if (hash === "technical-projects") {
      return "technical";
    }
    if (hash === "artistic") {
      return "creative";
    }
    return hash || "home";
  }

  function setView(view) {
    var knownView = panels.some(function (panel) {
      return panel.getAttribute("data-view-panel") === view;
    });
    var nextView = knownView ? view : "home";

    links.forEach(function (link) {
      link.classList.toggle("is-active", link.getAttribute("data-view") === nextView);
    });

    panels.forEach(function (panel) {
      panel.classList.toggle("is-visible", panel.getAttribute("data-view-panel") === nextView);
    });

    if (command) {
      if (nextView === "childcare") {
        command.textContent = "childcare-education";
      } else {
        command.textContent = nextView;
      }
    }

    if (terminal) {
      terminal.focus({ preventScroll: true });
    }
  }

  links.forEach(function (link) {
    link.addEventListener("click", function (event) {
      event.preventDefault();
      var view = link.getAttribute("data-view");
      var hash = view;
      if (view === "childcare") {
        hash = "childcare-education";
      }
      window.history.pushState(null, "", "#" + hash);
      setView(view);
    });
  });

  window.addEventListener("popstate", function () {
    setView(getViewFromHash());
  });

  setView(getViewFromHash());
  setVisitOverlay();

  function antsCursor(options) {
    var element = options && options.element ? options.element : document.body;
    var hasWrapperEl = Boolean(options && options.element);
    var width = window.innerWidth;
    var height = window.innerHeight;
    var cursor = { x: width / 2, y: height / 2 };
    var ants = [];
    var canvas;
    var context;
    var animationFrame;

    var numberOfAnts = options && options.numberOfAnts ? options.numberOfAnts : 20;
    var followRange = options && options.followRange ? options.followRange : 60;
    var antColor = options && options.color ? options.color : "#db4437";
    var antSpeed = options && options.speed ? options.speed : 1.2;

    var prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    prefersReducedMotion.addEventListener("change", function () {
      if (prefersReducedMotion.matches) {
        destroy();
      } else {
        init();
      }
    });

    function init() {
      if (prefersReducedMotion.matches || canvas) {
        return;
      }

      canvas = document.createElement("canvas");
      context = canvas.getContext("2d");
      canvas.setAttribute("aria-hidden", "true");
      canvas.style.top = "0";
      canvas.style.left = "0";
      canvas.style.pointerEvents = "none";
      canvas.style.zIndex = options && options.zIndex ? options.zIndex : "9999999999";

      if (hasWrapperEl) {
        canvas.style.position = "absolute";
        element.appendChild(canvas);
        canvas.width = element.clientWidth;
        canvas.height = element.clientHeight;
      } else {
        canvas.style.position = "fixed";
        document.body.appendChild(canvas);
        canvas.width = width;
        canvas.height = height;
      }

      ants = [];
      for (var i = 0; i < numberOfAnts; i += 1) {
        ants.push(new Ant(Math.random() * canvas.width, Math.random() * canvas.height, i));
      }

      bindEvents();
      loop();
    }

    function bindEvents() {
      element.addEventListener("mousemove", onMouseMove);
      element.addEventListener("touchmove", onTouchMove, { passive: true });
      element.addEventListener("touchstart", onTouchMove, { passive: true });
      window.addEventListener("resize", onWindowResize);
    }

    function onWindowResize() {
      width = window.innerWidth;
      height = window.innerHeight;

      if (hasWrapperEl) {
        canvas.width = element.clientWidth;
        canvas.height = element.clientHeight;
      } else {
        canvas.width = width;
        canvas.height = height;
      }
    }

    function onTouchMove(event) {
      if (event.touches.length === 0) {
        return;
      }

      if (hasWrapperEl) {
        var boundingRect = element.getBoundingClientRect();
        cursor.x = event.touches[0].clientX - boundingRect.left;
        cursor.y = event.touches[0].clientY - boundingRect.top;
      } else {
        cursor.x = event.touches[0].clientX;
        cursor.y = event.touches[0].clientY;
      }
    }

    function onMouseMove(event) {
      if (hasWrapperEl) {
        var boundingRect = element.getBoundingClientRect();
        cursor.x = event.clientX - boundingRect.left;
        cursor.y = event.clientY - boundingRect.top;
      } else {
        cursor.x = event.clientX;
        cursor.y = event.clientY;
      }
    }

    function updateAnts() {
      context.clearRect(0, 0, canvas.width, canvas.height);

      ants.forEach(function (ant) {
        ant.following = false;
        ant.target = null;
      });

      var followingAnts = [];
      var closestToCursor = null;
      var closestDist = Infinity;

      ants.forEach(function (ant) {
        var dist = Math.hypot(ant.position.x - cursor.x, ant.position.y - cursor.y);
        if (dist < followRange && dist < closestDist) {
          closestDist = dist;
          closestToCursor = ant;
        }
      });

      if (closestToCursor) {
        closestToCursor.following = true;
        closestToCursor.target = cursor;
        followingAnts.push(closestToCursor);
      }

      var addedNew = true;
      while (addedNew) {
        addedNew = false;
        ants.forEach(function (ant) {
          if (ant.following) {
            return;
          }

          var nearestDist = Infinity;
          var nearestAnt = null;

          followingAnts.forEach(function (followingAnt) {
            var dist = Math.hypot(
              ant.position.x - followingAnt.position.x,
              ant.position.y - followingAnt.position.y,
            );
            if (dist < nearestDist) {
              nearestDist = dist;
              nearestAnt = followingAnt;
            }
          });

          if (nearestDist < followRange && nearestAnt) {
            ant.following = true;
            ant.target = nearestAnt.position;
            followingAnts.push(ant);
            addedNew = true;
          }
        });
      }

      ants.forEach(function (ant) {
        if (ant.following && ant.target) {
          ant.moveToward(ant.target);
        } else {
          ant.wander();
        }
        ant.update();
        ant.draw(context);
      });
    }

    function loop() {
      updateAnts();
      animationFrame = window.requestAnimationFrame(loop);
    }

    function destroy() {
      if (canvas) {
        canvas.remove();
        canvas = null;
      }
      window.cancelAnimationFrame(animationFrame);
      element.removeEventListener("mousemove", onMouseMove);
      element.removeEventListener("touchmove", onTouchMove);
      element.removeEventListener("touchstart", onTouchMove);
      window.removeEventListener("resize", onWindowResize);
    }

    function Ant(x, y, index) {
      this.position = { x: x, y: y };
      this.velocity = { x: 0, y: 0 };
      this.angle = Math.random() * Math.PI * 2;
      this.wanderAngle = this.angle;
      this.index = index;
      this.following = false;
      this.target = null;
      this.legPhase = Math.random() * Math.PI * 2;
      this.size = 1.5 + Math.random();

      this.wander = function () {
        this.wanderAngle += (Math.random() - 0.5) * 0.3;

        var targetVx = Math.cos(this.wanderAngle) * antSpeed * 0.5;
        var targetVy = Math.sin(this.wanderAngle) * antSpeed * 0.5;

        this.velocity.x += (targetVx - this.velocity.x) * 0.05;
        this.velocity.y += (targetVy - this.velocity.y) * 0.05;

        if (this.position.x < 20) this.wanderAngle = 0;
        if (this.position.x > canvas.width - 20) this.wanderAngle = Math.PI;
        if (this.position.y < 20) this.wanderAngle = Math.PI / 2;
        if (this.position.y > canvas.height - 20) this.wanderAngle = -Math.PI / 2;
      };

      this.moveToward = function (target) {
        var dx = target.x - this.position.x;
        var dy = target.y - this.position.y;
        var dist = Math.hypot(dx, dy);

        if (dist > 8) {
          var targetAngle = Math.atan2(dy, dx);
          var angleDiff = targetAngle - this.angle;
          while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
          while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
          this.angle += angleDiff * 0.3;

          var speed = Math.min(antSpeed * 1.8, dist * 0.15);
          var targetVx = Math.cos(this.angle) * speed;
          var targetVy = Math.sin(this.angle) * speed;

          this.velocity.x += (targetVx - this.velocity.x) * 0.2;
          this.velocity.y += (targetVy - this.velocity.y) * 0.2;
        } else {
          this.velocity.x *= 0.8;
          this.velocity.y *= 0.8;
        }
      };

      this.update = function () {
        this.position.x += this.velocity.x;
        this.position.y += this.velocity.y;

        if (Math.hypot(this.velocity.x, this.velocity.y) > 0.1) {
          this.angle = Math.atan2(this.velocity.y, this.velocity.x);
        }

        this.position.x = Math.max(5, Math.min(canvas.width - 5, this.position.x));
        this.position.y = Math.max(5, Math.min(canvas.height - 5, this.position.y));
        this.legPhase += Math.hypot(this.velocity.x, this.velocity.y) * 0.3;
      };

      this.draw = function (ctx) {
        var s = this.size;
        var phase = this.legPhase;
        var legPositions = [
          { x: s * 0.4, side: -1, group: 0 },
          { x: s * 0.4, side: 1, group: 1 },
          { x: 0, side: -1, group: 1 },
          { x: 0, side: 1, group: 0 },
          { x: -s * 0.5, side: -1, group: 0 },
          { x: -s * 0.5, side: 1, group: 1 },
        ];

        ctx.save();
        ctx.translate(this.position.x, this.position.y);
        ctx.rotate(this.angle);
        ctx.strokeStyle = antColor;
        ctx.lineWidth = 0.5;

        legPositions.forEach(function (leg) {
          var wiggle = Math.sin(phase + leg.group * Math.PI) * 0.4;
          var extendY = s * 0.9 * leg.side;
          var extendX = leg.x - s * 0.3 + wiggle * s * 0.3;

          ctx.beginPath();
          ctx.moveTo(leg.x, 0);
          ctx.lineTo(extendX, extendY);
          ctx.stroke();
        });

        ctx.fillStyle = antColor;
        ctx.beginPath();
        ctx.ellipse(s * 0.9, 0, s * 0.5, s * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.ellipse(0, 0, s * 0.5, s * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.ellipse(-s * 1.1, 0, s * 0.7, s * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = antColor;
        ctx.lineWidth = 0.4;
        ctx.beginPath();
        ctx.moveTo(s * 1.2, -s * 0.2);
        ctx.quadraticCurveTo(s * 1.6, -s * 0.6, s * 1.8, -s * 0.3);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(s * 1.2, s * 0.2);
        ctx.quadraticCurveTo(s * 1.6, s * 0.6, s * 1.8, s * 0.3);
        ctx.stroke();
        ctx.restore();
      };
    }

    init();

    return {
      destroy: destroy,
    };
  }
})();
