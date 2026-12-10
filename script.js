// ============================================================
// HARSHITH PADAKANTI - PORTFOLIO INTERACTION ENGINE
// Blueprint & Minimalist Architecture
// Zero em/en dashes. Only standard hyphens.
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  // Preferences storage with error resilience
  const preferences = {
    get(key) {
      try { return localStorage.getItem(key); }
      catch (err) { console.debug('[Prefs] read blocked:', err.message); return null; }
    },
    set(key, value) {
      try { localStorage.setItem(key, value); }
      catch (err) { console.debug('[Prefs] write blocked:', err.message); }
    }
  };

  // ----------------------------------------------------------
  // 1. HERO BANNER VIDEO AUTOPLAY ASSURANCE
  // ----------------------------------------------------------
  const heroVideo = document.getElementById('hero-banner-video');
  if (heroVideo) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) heroVideo.pause();
    else heroVideo.play().catch((err) => { console.debug('[HeroVideo] autoplay deferred:', err.message); });
  }

  // ----------------------------------------------------------
  // 2. LIVE DOTO DIGITAL CLOCK (IF PRESENT)
  // ----------------------------------------------------------
  const clockEl = document.getElementById('live-clock');
  if (clockEl) {
    function updateDigitalClock() {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      clockEl.textContent = `${pad(now.getHours())}.${pad(now.getMinutes())}.${pad(now.getSeconds())}`;
    }
    setInterval(updateDigitalClock, 1000);
    updateDigitalClock();
  }

  // ----------------------------------------------------------
  // 3. THEME TOGGLER (LIGHT DEFAULT / DARK TOGGLE)
  // ----------------------------------------------------------
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const html = document.documentElement;

  function setTheme(theme) {
    if (theme === 'dark') {
      html.classList.remove('light');
      html.classList.add('dark');
      html.style.colorScheme = 'dark';
      preferences.set('theme', 'dark');
    } else {
      html.classList.remove('dark');
      html.classList.add('light');
      html.style.colorScheme = 'light';
      preferences.set('theme', 'light');
    }
  }

  function toggleTheme(e) {
    const isDark = html.classList.contains('dark');
    const targetTheme = isDark ? 'light' : 'dark';

    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      html.classList.add('theme-transition');
      setTheme(targetTheme);
      window.setTimeout(() => html.classList.remove('theme-transition'), 350);
      return;
    }

    let x = window.innerWidth / 2;
    let y = 40;
    if (e && typeof e.clientX === 'number' && e.clientX > 0) {
      x = e.clientX;
      y = e.clientY;
    } else if (themeToggleBtn) {
      const rect = themeToggleBtn.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }

    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = document.startViewTransition(() => {
      setTheme(targetTheme);
    });

    transition.ready.then(() => {
      const clipPath = [
        `circle(0px at ${x}px ${y}px)`,
        `circle(${endRadius}px at ${x}px ${y}px)`
      ];
      document.documentElement.animate(
        {
          clipPath: clipPath
        },
        {
          duration: 400,
          easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
          pseudoElement: '::view-transition-new(root)'
        }
      );
    }).catch(() => {
      setTheme(targetTheme);
    });
  }

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleTheme(e);
    });
  }

  // ----------------------------------------------------------
  // 4.1. INTERACTIVE THING COMPANION (WEDNESDAY ADDAMS HAND CRAWLER)
  // Crawls toward mouse cursor, fingertip scuttle, idle tapping, and click interaction.
  // ----------------------------------------------------------
  const thingCompanion = document.getElementById('thing-companion');
  const thingSprite = document.getElementById('thing-sprite');
  const thingShadow = document.getElementById('thing-shadow');
  const thingBubble = document.getElementById('thing-bubble');
  const thingToggleBtn = document.getElementById('thing-toggle-btn');

  // Articulated finger segments from img/thing.png
  const palmPart = document.getElementById('palm-part');
  const leftFingers = document.getElementById('left-part');
  const midFinger = document.getElementById('middle-part');
  const rightFinger = document.getElementById('right-part');

  let thingEnabled = preferences.get('thing_enabled') !== 'false';

  function updateThingVisibility() {
    if (!thingCompanion) return;
    if (thingEnabled) {
      thingCompanion.style.display = 'block';
      if (thingToggleBtn) thingToggleBtn.classList.add('thing-toggle-active');
    } else {
      thingCompanion.style.display = 'none';
      if (thingToggleBtn) thingToggleBtn.classList.remove('thing-toggle-active');
    }
  }

  let bubbleTimer = null;
  function showThingBubble(text, duration = 1600) {
    if (!thingBubble) return;
    thingBubble.textContent = text;
    thingBubble.classList.add('visible');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => {
      thingBubble.classList.remove('visible');
    }, duration);
  }

  function toggleThingCompanion() {
    thingEnabled = !thingEnabled;
    preferences.set('thing_enabled', thingEnabled.toString());
    updateThingVisibility();
    if (thingBubble && thingEnabled) {
      showThingBubble('*crawling back* 🖐', 1600);
    }
  }

  if (thingToggleBtn) {
    thingToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleThingCompanion();
    });
  }

  if (thingCompanion) {
    updateThingVisibility();

    // Crawl motion state for authentic Thing hand
    let currentX = window.innerWidth * 0.8;
    let currentY = window.innerHeight * 0.7;
    let mouseX = currentX;
    let mouseY = currentY;
    let targetX = currentX;
    let targetY = currentY;
    let facing = 1;
    let facingScale = 1;
    let walkCycle = 0;
    let idleTicks = 0;
    let hopOffset = 0;
    let hopScale = 1;

    // Standoff gap configuration:
    // Companion tracks cursor but stays at a generous buffer (~65px)
    // so it NEVER blocks clicking buttons, links, or inputs.
    const STANDOFF_GAP = 65;

    function updateTargetFromMouse(mx, my) {
      mouseX = mx;
      mouseY = my;
      idleTicks = 0;

      // Keep companion to the side of the cursor and slightly below
      const side = (mouseX >= currentX) ? -1 : 1;
      targetX = mouseX + side * STANDOFF_GAP;
      targetY = mouseY + 24;

      // Clamp within viewport
      targetX = Math.max(25, Math.min(window.innerWidth - 45, targetX));
      targetY = Math.max(35, Math.min(window.innerHeight - 45, targetY));
    }

    // Track mouse
    window.addEventListener('mousemove', (e) => {
      updateTargetFromMouse(e.clientX, e.clientY);
    }, { passive: true });

    // Touch support for mobile/tablet
    window.addEventListener('touchmove', (e) => {
      if (e.touches.length > 0) {
        updateTargetFromMouse(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    // Click reaction: surprised hop, articulated fingers, speech bubble
    thingCompanion.addEventListener('click', (e) => {
      e.stopPropagation();
      hopOffset = -18;
      hopScale = 1.15;
      if (leftFingers) leftFingers.style.transform = 'translateY(-3px) rotate(-22deg) scaleY(1.06)';
      if (midFinger) midFinger.style.transform = 'translateY(-5px) rotate(20deg) scaleY(1.08)';
      if (rightFinger) rightFinger.style.transform = 'translateY(-3px) rotate(-18deg) scaleY(1.06)';
      if (palmPart) palmPart.style.transform = 'translateY(-4px) rotate(0deg)';
      const phrases = ['*tap tap tap*', '*scuttles*', '*handshake?*', '*scampering*', '🖐', 'Thing approves.'];
      const randomPhrase = phrases[Math.floor(Math.random() * phrases.length)];
      showThingBubble(randomPhrase, 1400);
    });

    // Companion animation loop
    function animateCompanion() {
      if (!thingEnabled || !thingCompanion) {
        requestAnimationFrame(animateCompanion);
        return;
      }

      // Smooth damp hop offset and scale back to normal
      hopOffset += (0 - hopOffset) * 0.16;
      hopScale += (1 - hopScale) * 0.14;

      // Distance to actual mouse cursor
      const dxMouse = mouseX - currentX;
      const dyMouse = mouseY - currentY;
      const distToMouse = Math.hypot(dxMouse, dyMouse);

      // Distance to escort target
      const dxTarget = targetX - currentX;
      const dyTarget = targetY - currentY;
      const distTarget = Math.hypot(dxTarget, dyTarget);

      let vx = 0;
      let vy = 0;

      // 1. Escort tracking: smoothly move towards target position if beyond deadzone
      if (distTarget > 12) {
        const escortSpeed = Math.min(Math.max(distTarget * 0.032, 0.6), 3.2);
        vx += (dxTarget / distTarget) * escortSpeed;
        vy += (dyTarget / distTarget) * escortSpeed;
      }

      // 2. Active Cursor Evasion:
      // When mouse moves against Thing (< 68px), Thing actively scurries away on its fingers.
      // Evasion velocity pushes Thing away from the encroaching cursor.
      const SAFE_RADIUS = 68;
      if (distToMouse < SAFE_RADIUS) {
        const evadeStrength = ((SAFE_RADIUS - distToMouse) / SAFE_RADIUS) * 3.8 + 0.9;
        const evX = distToMouse > 0.1 ? -(dxMouse / distToMouse) : (facing * -1);
        const evY = distToMouse > 0.1 ? -(dyMouse / distToMouse) : 0;
        vx += evX * evadeStrength;
        vy += evY * evadeStrength;
      }

      // Apply movement
      currentX += vx;
      currentY += vy;

      // Viewport bounds clamping
      currentX = Math.max(22, Math.min(window.innerWidth - 45, currentX));
      currentY = Math.max(32, Math.min(window.innerHeight - 45, currentY));

      const moveSpeed = Math.hypot(vx, vy);

      // 3. Dynamic Walking vs Resting Kinematics:
      // Whenever Thing has movement velocity (seeking or evading), it physically crawls on its fingers.
      if (moveSpeed > 0.22) {
        idleTicks = 0;

        // Facing direction aligns with horizontal movement velocity:
        // When fleeing from mouse on right, vx is negative -> faces left and runs away!
        if (vx < -0.25) facing = -1;
        else if (vx > 0.25) facing = 1;
        facingScale += (facing - facingScale) * 0.22;

        // Advance walk cadence proportionally to moveSpeed
        const cadence = Math.min(Math.max(moveSpeed, 0.9), 3.8) * 0.24;
        walkCycle += cadence;
        const phi = walkCycle;
        const sinP = Math.sin(phi);
        const cosP = Math.cos(phi);

        // Articulated finger step kinematics
        let leftAngle, leftScaleY, leftTy;
        let midAngle, midScaleY, midTy;
        let rightAngle, rightScaleY, rightTy;

        if (sinP >= 0) {
          midAngle = -sinP * 18;
          midScaleY = 0.94 + 0.06 * cosP;
          midTy = 0;

          leftAngle = sinP * 22;
          leftScaleY = 0.88 + 0.12 * (1 - sinP);
          leftTy = -5.0 * sinP;

          rightAngle = Math.sin(phi + 0.25) * 18;
          rightScaleY = 0.88 + 0.12 * (1 - sinP);
          rightTy = -4.2 * sinP;
        } else {
          leftAngle = sinP * 18;
          leftScaleY = 0.94 + 0.06 * cosP;
          leftTy = 0;

          rightAngle = Math.sin(phi + 0.25) * 16;
          rightScaleY = 0.94 + 0.06 * cosP;
          rightTy = 0;

          midAngle = -sinP * 24;
          midScaleY = 0.85 + 0.15 * (1 + sinP);
          midTy = -6.0 * (-sinP);
        }

        if (leftFingers) leftFingers.style.transform = 'translateY(' + leftTy + 'px) rotate(' + leftAngle + 'deg) scaleY(' + leftScaleY + ')';
        if (midFinger) midFinger.style.transform = 'translateY(' + midTy + 'px) rotate(' + midAngle + 'deg) scaleY(' + midScaleY + ')';
        if (rightFinger) rightFinger.style.transform = 'translateY(' + rightTy + 'px) rotate(' + rightAngle + 'deg) scaleY(' + rightScaleY + ')';

        const palmBob = Math.sin(phi * 2) * 2.0;
        const palmRoll = Math.sin(phi) * 4.2;
        const wristDrag = -facing * Math.min(moveSpeed, 3.0) * 2.0;
        const palmTilt = palmRoll + wristDrag;

        if (palmPart) palmPart.style.transform = 'translateY(' + palmBob + 'px) rotate(' + palmTilt + 'deg)';

        if (thingSprite) {
          const bodyLean = facing * 3.4;
          thingSprite.style.transform = 'scaleX(' + (facingScale * hopScale) + ') scaleY(' + hopScale + ') rotate(' + bodyLean + 'deg)';
        }

        thingCompanion.style.transform = 'translate3d(' + (currentX - 18) + 'px, ' + (currentY - 36 + hopOffset) + 'px, 0)';

        if (thingShadow) {
          thingShadow.style.transform = 'scale(1.0)';
          thingShadow.style.opacity = '0.58';
        }
      } else {
        // Stationary resting state (when Thing has reached standoff spot and cursor is not encroaching)
        idleTicks++;

        // Face toward mouse cursor while resting
        if (dxMouse > 8) facing = 1;
        else if (dxMouse < -8) facing = -1;
        facingScale += (facing - facingScale) * 0.22;

        // Thing desk finger drumming
        const drumCycle = idleTicks % 190;
        if (idleTicks > 60 && drumCycle < 55) {
          const drumPhase = drumCycle * 0.35;
          const drumRight = Math.max(0, Math.sin(drumPhase - 2.4)) * -16;
          const drumMid = Math.max(0, Math.sin(drumPhase - 1.2)) * -18;
          const drumLeft = Math.max(0, Math.sin(drumPhase)) * -20;

          if (leftFingers) leftFingers.style.transform = 'translateY(' + (drumLeft * 0.15) + 'px) rotate(' + drumLeft + 'deg) scaleY(1)';
          if (midFinger) midFinger.style.transform = 'translateY(' + (drumMid * 0.15) + 'px) rotate(' + drumMid + 'deg) scaleY(1)';
          if (rightFinger) rightFinger.style.transform = 'translateY(' + (drumRight * 0.15) + 'px) rotate(' + drumRight + 'deg) scaleY(1)';

          if (palmPart) {
            palmPart.style.transform = 'translateY(' + (Math.sin(drumPhase) * 0.6) + 'px) rotate(' + (Math.sin(drumPhase) * 1.2) + 'deg)';
          }
        } else {
          const breath = Math.sin(idleTicks * 0.04) * 0.6;
          if (leftFingers) leftFingers.style.transform = 'translateY(0) rotate(0deg) scaleY(1)';
          if (midFinger) midFinger.style.transform = 'translateY(0) rotate(0deg) scaleY(1)';
          if (rightFinger) rightFinger.style.transform = 'translateY(0) rotate(0deg) scaleY(1)';
          if (palmPart) palmPart.style.transform = 'translateY(' + breath + 'px) rotate(0deg)';
        }

        if (thingSprite) {
          thingSprite.style.transform = 'scaleX(' + (facingScale * hopScale) + ') scaleY(' + hopScale + ') rotate(0deg)';
        }

        thingCompanion.style.transform = 'translate3d(' + (currentX - 18) + 'px, ' + (currentY - 36 + hopOffset) + 'px, 0)';
        if (thingShadow) {
          thingShadow.style.transform = 'scale(1)';
          thingShadow.style.opacity = '0.52';
        }
      }

      requestAnimationFrame(animateCompanion);
    }

    animateCompanion();
  }

  // ----------------------------------------------------------
  // 5. AVATAR & PROOF ZOOM LIGHTBOX
  // ----------------------------------------------------------
  const avatarZoomModal = document.getElementById('avatar-zoom-modal');
  const avatarZoomImg = document.getElementById('avatar-zoom-img');
  const avatarZoomVideo = document.getElementById('avatar-zoom-video');
  const profileAvatarVideo = document.getElementById('profile-avatar-video');

  function openImageZoom(src, alt) {
    if (avatarZoomModal && avatarZoomImg) {
      if (avatarZoomVideo) {
        avatarZoomVideo.pause();
        avatarZoomVideo.classList.add('hidden');
      }
      avatarZoomImg.classList.remove('hidden');
      avatarZoomImg.src = src;
      avatarZoomImg.alt = alt || 'Expanded proof';
      avatarZoomModal.classList.add('open');
      avatarZoomModal.setAttribute('aria-hidden', 'false');
    }
  }

  function openAvatarZoom() {
    if (avatarZoomModal && avatarZoomVideo) {
      if (avatarZoomImg) {
        avatarZoomImg.classList.add('hidden');
      }
      if (!avatarZoomVideo.getAttribute('src') && avatarZoomVideo.dataset.src) {
        avatarZoomVideo.src = avatarZoomVideo.dataset.src;
      }
      avatarZoomVideo.classList.remove('hidden');
      avatarZoomVideo.currentTime = 0;
      avatarZoomVideo.play().catch((err) => { console.debug('[AvatarVideo] play skipped:', err.message); });
      avatarZoomModal.classList.add('open');
      avatarZoomModal.setAttribute('aria-hidden', 'false');
    }
  }

  function closeAvatarZoom() {
    if (avatarZoomModal) {
      avatarZoomModal.classList.remove('open');
      avatarZoomModal.setAttribute('aria-hidden', 'true');
      if (avatarZoomVideo) {
        avatarZoomVideo.pause();
        avatarZoomVideo.classList.add('hidden');
      }
      if (avatarZoomImg) {
        avatarZoomImg.classList.remove('hidden');
      }
    }
  }

  if (profileAvatarVideo) {
    profileAvatarVideo.addEventListener('click', openAvatarZoom);
    profileAvatarVideo.tabIndex = 0;
    profileAvatarVideo.setAttribute('role', 'button');
    profileAvatarVideo.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openAvatarZoom();
      }
    });
  }

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-zoom-src]');
    if (trigger) {
      const src = trigger.getAttribute('data-zoom-src');
      const alt = trigger.getAttribute('data-zoom-alt') || 'Screenshot evidence';
      if (src) {
        e.preventDefault();
        openImageZoom(src, alt);
      }
    }
  });

  if (avatarZoomModal) {
    avatarZoomModal.addEventListener('click', closeAvatarZoom);
  }

  // ----------------------------------------------------------
  // 6. COMMAND PALETTE (CMD+K)
  // ----------------------------------------------------------
  const cmdkBtn = document.getElementById('cmdk-btn');
  const cmdkModal = document.getElementById('cmdk-modal');
  const cmdkInput = document.getElementById('cmdk-input');
  const cmdkList = document.getElementById('cmdk-list');

  function openCmdk() {
    if (cmdkModal) {
      cmdkModal.classList.add('open');
      if (cmdkInput) {
        cmdkInput.value = '';
        cmdkInput.focus();
        filterCmdk('');
      }
    }
  }

  function closeCmdk() {
    if (cmdkModal) {
      cmdkModal.classList.remove('open');
    }
  }

  if (cmdkBtn) {
    cmdkBtn.addEventListener('click', openCmdk);
  }

  if (cmdkModal) {
    cmdkModal.addEventListener('click', (e) => {
      if (e.target === cmdkModal) {
        closeCmdk();
      }
    });
  }

  function visibleCmdkItems() {
    return cmdkList ? Array.from(cmdkList.querySelectorAll('.cmdk-item')).filter(item => item.style.display !== 'none') : [];
  }

  function selectCmdkItem(index) {
    if (!cmdkList) return;
    const items = visibleCmdkItems();
    cmdkList.querySelectorAll('.cmdk-item').forEach(item => item.setAttribute('aria-selected', 'false'));
    if (!items.length) return;
    const next = items[(index + items.length) % items.length];
    next.setAttribute('aria-selected', 'true');
    next.scrollIntoView({ block: 'nearest' });
  }

  function filterCmdk(query) {
    if (!cmdkList) return;
    const q = query.toLowerCase().trim();
    cmdkList.querySelectorAll('.cmdk-item').forEach(item => {
      item.setAttribute('role', 'option');
      item.style.display = (!q || item.textContent.toLowerCase().includes(q)) ? 'flex' : 'none';
    });
    let empty = cmdkList.querySelector('.cmdk-empty');
    const none = visibleCmdkItems().length === 0;
    if (none && !empty) {
      empty = document.createElement('div');
      empty.className = 'cmdk-empty';
      empty.textContent = 'No matching commands';
      cmdkList.appendChild(empty);
    } else if (!none && empty) {
      empty.remove();
    }
    selectCmdkItem(0);
  }

  if (cmdkInput) {
    cmdkInput.addEventListener('input', (e) => {
      filterCmdk(e.target.value);
    });
    cmdkInput.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
      e.preventDefault();
      const items = visibleCmdkItems();
      const current = items.findIndex(item => item.getAttribute('aria-selected') === 'true');
      if (e.key === 'Enter') {
        if (items[current]) items[current].click();
        return;
      }
      selectCmdkItem(current + (e.key === 'ArrowDown' ? 1 : -1));
    });
  }

  if (cmdkList) {
    cmdkList.addEventListener('click', (e) => {
      const item = e.target.closest('.cmdk-item');
      if (!item) return;
      const action = item.getAttribute('data-action');
      if (action === 'nav-home') {
        const homeEl = document.getElementById('about');
        if (homeEl) {
          homeEl.scrollIntoView({ behavior: 'smooth' });
        } else {
          const inSubdir = /\/(projects|experience|opensource)\//.test(window.location.pathname);
          window.location.href = (inSubdir ? '../index.html' : 'index.html') + '#about';
        }
        closeCmdk();
      } else if (action === 'nav-projects') {
        const projEl = document.getElementById('projects');
        if (projEl) {
          projEl.scrollIntoView({ behavior: 'smooth' });
        } else {
          const inSubdir = /\/(projects|experience|opensource)\//.test(window.location.pathname);
          window.location.href = (inSubdir ? '../index.html' : 'index.html') + '#projects';
        }
        closeCmdk();
      } else if (action === 'nav-blog') {
        const blogEl = document.getElementById('blog');
        if (blogEl) {
          blogEl.scrollIntoView({ behavior: 'smooth' });
        } else {
          const inSubdir = /\/(projects|experience|opensource|blog|owner)\//.test(window.location.pathname);
          window.location.href = inSubdir ? '../blog/index.html' : 'blog/index.html';
        }
        closeCmdk();
      } else if (action === 'email') {
        const address = 'harshith.dev.work@gmail.com';
        (navigator.clipboard ? navigator.clipboard.writeText(address) : Promise.reject()).catch(() => { window.location.href = 'mailto:' + address; });
        const span = item.querySelector('span');
        if (span) span.textContent = 'Email copied to clipboard!';
        setTimeout(() => {
          closeCmdk();
          if (span) span.textContent = 'Copy Email Address (harshith.dev.work@gmail.com)';
        }, 800);
      } else if (action === 'theme') {
        toggleTheme();
        closeCmdk();
      } else if (action === 'llms') {
        window.open('llms.txt', '_blank');
        closeCmdk();
      } else if (action === 'thing') {
        toggleThingCompanion();
        closeCmdk();
      } else if (action === 'github') {
        window.open('https://github.com/Harshith1702', '_blank', 'noopener,noreferrer');
        closeCmdk();
      } else if (action === 'twitter') {
        window.open('https://x.com/harshith_irl', '_blank', 'noopener,noreferrer');
        closeCmdk();
      } else if (action === 'leetcode') {
        window.open('https://leetcode.com/u/Harshith-2007/', '_blank', 'noopener,noreferrer');
        closeCmdk();
      } else if (action === 'grindlens') {
        window.open('https://grindlens.dev', '_blank', 'noopener,noreferrer');
        closeCmdk();
      }
    });
  }

  // Keyboard Navigation: Escape and CMD+K
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdkModal && cmdkModal.classList.contains('open')) {
        closeCmdk();
      } else {
        openCmdk();
      }
    } else if (e.key === 'Escape') {
      closeCmdk();
      closeAvatarZoom();
    }
  });

  // ----------------------------------------------------------
  // 7. VISITOR COUNTER
  // ----------------------------------------------------------
  const discordBtn = document.getElementById('discord-btn');
  if (discordBtn) {
    // A listener, not an inline onclick: the CSP (script-src 'self') blocks inline handlers
    discordBtn.addEventListener('click', () => {
      const label = discordBtn.querySelector('span');
      const handle = 'harshith_padakanti';
      (navigator.clipboard ? navigator.clipboard.writeText(handle) : Promise.reject()).then(
        () => { if (label) label.textContent = 'Copied!'; },
        () => { if (label) label.textContent = handle; }
      );
      setTimeout(() => { if (label) label.textContent = 'Discord'; }, 1400);
    });
  }

  const visitorCountEl = document.getElementById('visitor-count');
  const counterHost = !/(?:github\.io|vercel\.app)$/.test(location.hostname);
  if (visitorCountEl && counterHost) {
    fetch('/api/visit', { method: 'POST', credentials: 'same-origin', signal: AbortSignal.timeout(8000) })
      .then(response => {
        if (!response.ok) throw new Error('Counter unavailable');
        return response.json();
      })
      .then(data => {
        if (!data.success || !Number.isSafeInteger(data.count) || data.count < 0) throw new Error('Invalid count');
        visitorCountEl.textContent = data.count.toLocaleString();
        const visitorWrap = document.getElementById('visitor-counter');
        if (visitorWrap) visitorWrap.hidden = false;
      })
      .catch((err) => { console.debug('[Visitor] counter skipped:', err.message); });
  }

  // ----------------------------------------------------------
  // 8. EXPERIENCE ACCORDION INTERACTION (Default All Collapsed)
  // ----------------------------------------------------------
  function bindExperienceAccordion(item) {
    if (!item || item.dataset.accordionBound === '1') return;
    item.dataset.accordionBound = '1';
    const header = item.querySelector('.exp-item-header');
    const body = item.querySelector('.exp-item-body');
    const chevron = item.querySelector('.exp-chevron');
    if (header && body) {
      body.inert = true;
      header.addEventListener('click', () => {
        const isOpen = header.getAttribute('aria-expanded') === 'true';
        header.setAttribute('aria-expanded', String(!isOpen));
        body.inert = isOpen;
        if (!isOpen) {
          body.classList.remove('grid-rows-[0fr]');
          body.classList.add('grid-rows-[1fr]');
          if (chevron) chevron.style.transform = 'rotate(180deg)';
        } else {
          body.classList.remove('grid-rows-[1fr]');
          body.classList.add('grid-rows-[0fr]');
          if (chevron) chevron.style.transform = 'rotate(0deg)';
        }
      });
      header.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          header.click();
        }
      });
    }
  }

  document.querySelectorAll('.exp-accordion-item').forEach(bindExperienceAccordion);

  // ----------------------------------------------------------
  // 9. GITHUB 53-WEEK CONTRIBUTION CALENDAR (Crimson-Red + Sparkle Wave)
  // ----------------------------------------------------------
  const calendarGrid = document.getElementById('gh-calendar-grid');
  const calendarTooltip = document.getElementById('gh-calendar-tooltip');
  const ghTotalCount = document.getElementById('gh-total-count');
  const ghDateRange = document.getElementById('gh-date-range');
  const ghMonthsHeader = document.getElementById('gh-months-header');
  const calendarWrap = calendarGrid ? calendarGrid.closest('.gh-calendar-wrap') : null;

  if (calendarGrid) {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    // Harshith Padakanti (@Harshith1702) authentic contribution snapshot: 366 days, Nov 30, 2025 - Nov 30, 2026 (1,984 contributions).
    const fallbackCounts = [
      0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,15,0,0,0,13,17,19,0,0,0,0,8,2,7,0,10,6,0,15,44,23,30,18,13,11,5,0,0,0,0,0,0,0,1,0,0,0,0,0,0,13,7,6,7,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,16,0,26,12,9,4,12,8,4,10,4,2,3,8,9,6,8,37,24,9,7,20,8,14,46,9,10,4,9,11,12,23,19,4,1,2,2,15,13,3,3,1,4,1,3,3,2,2,3,2,5,18,8,3,2,1,5,3,9,9,7,3,8,6,7,9,8,4,4,0,3,2,6,20,19,19,13,4,18,7,13,7,5,1,5,13,12,8,2,9,13,9,21,3,7,5,3,4,16,9,14,10,3,5,0,3,4,3,11,2,2,1,1,1,4,3,2,3,4,3,2,2,9,1,2,0,1,2,2,6,2,2,2,2,2,2,3,0,1,2,1,0,12,0,3,2,2,2,2,0,3,3,1,1,0,2,0,3,3,1,1,2,0,1,5,1,0,2,0,0,0,9,10,3,16,0,4,1,0,8,5,5,0,10,3,1,4,3,5,4,17,2,3,2,0,3,5,3,6,11,3,1,11,2,0,0,0,4,0,3,0,2,1,6,7,6,4,15,3,3,4,3,3,0,0,2,0,3,2,0,4,2,0,16,0,0,0,0,26,19,6,53,9,0,0,0,0,0,18,0,0,0,0,0,4,0,0,14,0,0,2,35,77,7,2,22,19,21,1,40,0,0,0,0,0,0,1,6,0,0,0,3,12,4,0
    ];
    const fallbackStart = new Date(2025, 10, 30);

    function getLevel(cnt) {
      if (cnt <= 0) return 0;
      if (cnt <= 3) return 1;
      if (cnt <= 6) return 2;
      if (cnt <= 9) return 3;
      return 4;
    }

    // --------------------------------------------------------
    // SPRING-PHYSICS TOOLTIP (stiffness: 520, damping: 38, mass: 0.6)
    // --------------------------------------------------------
    const TIP_SPRING = { stiffness: 520, damping: 38, mass: 0.6 };
    let tipSpring = null;

    function initTipSpring() {
      if (tipSpring || !calendarTooltip) return;
      let x = 0, y = 0, vx = 0, vy = 0, tx = 0, ty = 0;
      let frame = 0, last = 0;

      const rest = () =>
        Math.abs(tx - x) < 0.2 && Math.abs(ty - y) < 0.2 &&
        Math.abs(vx) < 0.2 && Math.abs(vy) < 0.2;

      const apply = (nx, ny) => {
        calendarTooltip.style.transform = `translate3d(${nx}px, ${ny}px, 0) translate(-50%, -100%) translateY(-7px)`;
      };

      const step = (now) => {
        frame = 0;
        let remain = Math.min(0.048, Math.max(0.001, (now - last) / 1000));
        last = now;
        const { stiffness: k, damping: d, mass: m } = TIP_SPRING;
        const sub = 1 / 120;
        while (remain > 0) {
          const dt = Math.min(sub, remain);
          remain -= dt;
          vx += ((k * (tx - x) - d * vx) / m) * dt;
          vy += ((k * (ty - y) - d * vy) / m) * dt;
          x += vx * dt;
          y += vy * dt;
        }
        if (rest()) {
          x = tx; y = ty; vx = 0; vy = 0;
          apply(x, y);
          return;
        }
        apply(x, y);
        frame = window.requestAnimationFrame(step);
      };

      const pause = () => {
        if (frame) {
          window.cancelAnimationFrame(frame);
          frame = 0;
        }
      };

      tipSpring = {
        jump(nx, ny) {
          pause();
          x = tx = nx; y = ty = ny; vx = 0; vy = 0;
          apply(x, y);
        },
        set(nx, ny) {
          tx = nx; ty = ny;
          if (!frame) {
            last = performance.now();
            frame = window.requestAnimationFrame(step);
          }
        },
        pause
      };
    }

    function setupCalendarTooltips() {
      if (!calendarTooltip) return;
      initTipSpring();
      const cells = calendarGrid.querySelectorAll('.gh-cell');
      cells.forEach(cell => {
        function showTooltip() {
          if (cell.getAttribute('data-future') === 'true') {
            calendarTooltip.classList.remove('visible');
            return;
          }
          const count = parseInt(cell.getAttribute('data-count') || '0', 10);
          const dateStr = cell.getAttribute('data-date') || '';
          if (!dateStr) return;
          const parts = dateStr.split('-');
          const month = monthNames[parseInt(parts[1], 10) - 1];
          const day = parseInt(parts[2], 10);
          const year = parts[0];
          const dateFormatted = `${month} ${day}, ${year}`;
          let message = `${count} contribution${count === 1 ? '' : 's'} on ${dateFormatted}`;
          if (count === 0) message = `No contributions on ${dateFormatted}`;
          calendarTooltip.textContent = message;

          const rect = cell.getBoundingClientRect();
          const targetX = rect.left + rect.width / 2;
          const targetY = rect.top;

          if (!calendarTooltip.classList.contains('visible')) {
            tipSpring.jump(targetX, targetY);
            calendarTooltip.classList.add('visible');
          } else {
            tipSpring.set(targetX, targetY);
          }
        }
        function hideTooltip() {
          calendarTooltip.classList.remove('visible');
        }
        cell.addEventListener('mouseenter', showTooltip);
        cell.addEventListener('mouseleave', hideTooltip);
        cell.addEventListener('focus', showTooltip);
        cell.addEventListener('blur', hideTooltip);
      });

      if (calendarWrap) {
        calendarWrap.addEventListener('mouseleave', () => {
          calendarTooltip.classList.remove('visible');
        });
      }
    }

    // --------------------------------------------------------
    // ORGANIC CENTER-OUT SPARKLE WAVE ENTRANCE
    // --------------------------------------------------------
    function sparkleNoise(col, row) {
      const n = Math.sin(12.9898 * col + 78.233 * row) * 43758.5453;
      return (n - Math.floor(n) - 0.5) * 2.5;
    }

    function contributionSparkleFrame(progress, level) {
      const a = Math.min(1, Math.max(0, progress));
      let scale = 1;
      let alpha = 1;
      if (a < 0.13) {
        const t = a / 0.13;
        scale = 0.82 - 0.09 * t;
        alpha = 0.25 + 0.75 * t;
      } else if (a < 0.35) {
        const peak = level === 0 ? 1.06 : 1.18;
        scale = 0.73 + (peak - 0.73) * ((a - 0.13) / 0.22);
      } else if (a < 0.74) {
        const peak = level === 0 ? 1.06 : 1.18;
        scale = peak + ((a - 0.35) / 0.39) * (0.97 - peak);
      } else {
        scale = 0.97 + ((a - 0.74) / 0.26) * 0.03;
      }
      let strokeAlpha = 0;
      if (a >= 0.12 && a <= 0.68) {
        strokeAlpha = Math.sin(((a - 0.12) / 0.56) * Math.PI) * (level === 0 ? 0.16 : 0.53);
      }
      return { scale, alpha, sparkleFill: a < 0.42, strokeAlpha };
    }

    let sparkleTriggered = false;
    function triggerSparkleEntrance() {
      if (sparkleTriggered) return;
      const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduceMotion) {
        calendarGrid.classList.add('is-settled');
        return;
      }

      function startWave() {
        if (sparkleTriggered) return;
        sparkleTriggered = true;
        const cells = Array.from(calendarGrid.querySelectorAll('.gh-cell:not([data-future="true"])'));
        if (!cells.length) {
          calendarGrid.classList.add('is-settled');
          return;
        }

        const gridBox = calendarGrid.getBoundingClientRect();
        const cx = gridBox.width / 2;
        const cy = gridBox.height / 2;
        const isDark = document.documentElement.classList.contains('dark');

        const targets = cells.map(cell => {
          const box = cell.getBoundingClientRect();
          const x = box.left - gridBox.left + box.width / 2;
          const y = box.top - gridBox.top + box.height / 2;
          const level = parseInt(cell.getAttribute('data-level') || '0', 10);
          const col = Math.round(x / 14);
          const row = Math.round(y / 14);
          const dx = (x - cx) / 14;
          const dy = ((y - cy) / 14) * 1.85;
          const angle = Math.atan2(dy, dx);
          const wobble = 1.2 * Math.sin(3 * angle) + 0.65 * Math.cos(5 * angle);
          const distance = Math.max(0, Math.hypot(dx, dy) + wobble + sparkleNoise(col, row));
          return { cell, level, distance, done: false };
        });

        const maxDist = Math.max(1, ...targets.map(t => t.distance));
        targets.forEach(t => {
          t.delay = Math.round(1170 * Math.pow(t.distance / maxDist, 0.86));
        });

        const startedAt = performance.now();

        function tick(now) {
          const elapsed = Math.max(0, now - startedAt);
          for (let i = 0; i < targets.length; i++) {
            const t = targets[i];
            if (t.done) continue;
            const local = elapsed - t.delay;
            if (local < 0) continue;
            if (local >= 600) {
              t.done = true;
              t.cell.style.removeProperty('opacity');
              t.cell.style.removeProperty('transform');
              t.cell.style.removeProperty('background-color');
              t.cell.style.removeProperty('box-shadow');
              t.cell.style.removeProperty('z-index');
              t.cell.classList.add('is-sparkle-done');
              continue;
            }
            const frame = contributionSparkleFrame(local / 600, t.level);
            const style = t.cell.style;
            style.opacity = String(frame.alpha);
            style.transform = `scale(${frame.scale})`;
            if (frame.sparkleFill) {
              style.backgroundColor = isDark
                ? (t.level === 0 ? '#4c0519' : '#fecdd3')
                : (t.level === 0 ? '#fecdd3' : '#fb7185');
            } else {
              style.removeProperty('background-color');
            }
            if (frame.strokeAlpha > 0) {
              const stroke = isDark
                ? (t.level === 0 ? 'rgba(136, 19, 55, ' : 'rgba(254, 205, 211, ')
                : (t.level === 0 ? 'rgba(254, 205, 211, ' : 'rgba(251, 113, 133, ');
              style.boxShadow = `0 0 0 1.2px ${stroke}${frame.strokeAlpha.toFixed(2)})`;
            } else {
              style.removeProperty('box-shadow');
            }
            if (frame.scale > 1) {
              style.zIndex = '5';
            } else {
              style.removeProperty('z-index');
            }
          }

          if (elapsed >= 1770) {
            calendarGrid.classList.add('is-settled');
            targets.forEach(t => {
              t.cell.style.removeProperty('opacity');
              t.cell.style.removeProperty('transform');
              t.cell.style.removeProperty('background-color');
              t.cell.style.removeProperty('box-shadow');
              t.cell.style.removeProperty('z-index');
              t.cell.classList.add('is-sparkle-done');
            });
          } else {
            window.requestAnimationFrame(tick);
          }
        }

        window.requestAnimationFrame(tick);
      }

      if (typeof IntersectionObserver === 'function') {
        const observer = new IntersectionObserver((entries) => {
          if (entries[0] && entries[0].isIntersecting) {
            startWave();
            observer.disconnect();
          }
        }, { threshold: 0.1 });
        observer.observe(calendarGrid);
      } else {
        startWave();
      }
    }

    function renderCalendar(startDate, counts) {
      const totalDays = counts.length;
      const lastDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + totalDays - 1);
      const dateOpts = { month: 'short', day: 'numeric', year: 'numeric' };
      const formattedStart = startDate.toLocaleDateString('en-US', dateOpts);
      const formattedEnd = lastDate.toLocaleDateString('en-US', dateOpts);
      if (ghDateRange) ghDateRange.textContent = `${formattedStart} - ${formattedEnd}`;

      if (ghMonthsHeader) {
        ghMonthsHeader.style.position = 'relative';
        ghMonthsHeader.style.height = '14px';
        const labelsFrag = document.createDocumentFragment();
        let lastMonth = -1;
        const weeks = Math.ceil(totalDays / 7);
        for (let c = 0; c < weeks; c++) {
          const monday = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + c * 7);
          if (monday.getMonth() !== lastMonth) {
            lastMonth = monday.getMonth();
            const span = document.createElement('span');
            span.style.position = 'absolute';
            span.style.left = `${(c / weeks * 100).toFixed(2)}%`;
            span.textContent = monthNames[lastMonth];
            labelsFrag.appendChild(span);
          }
        }
        ghMonthsHeader.replaceChildren(labelsFrag);
      }

      const gridFrag = document.createDocumentFragment();
      let totalContributions = 0;
      const weeks = Math.ceil(totalDays / 7);
      for (let c = 0; c < weeks; c++) {
        const col = document.createElement('div');
        col.className = 'gh-col';
        for (let r = 0; r < 7; r++) {
          const idx = c * 7 + r;
          const cellDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + idx);
          const isFuture = idx >= totalDays;
          let cnt = 0;
          if (!isFuture && idx < counts.length) {
            cnt = counts[idx] || 0;
            totalContributions += cnt;
          }
          const y = cellDate.getFullYear();
          const m = String(cellDate.getMonth() + 1).padStart(2, '0');
          const d = String(cellDate.getDate()).padStart(2, '0');
          const dateStr = `${y}-${m}-${d}`;
          const lvl = isFuture ? 0 : getLevel(cnt);
          const cell = document.createElement('div');
          cell.className = 'gh-cell';
          cell.dataset.level = String(lvl);
          cell.dataset.count = String(cnt);
          cell.dataset.date = dateStr;
          if (isFuture) {
            cell.dataset.future = 'true';
          }
          col.appendChild(cell);
        }
        gridFrag.appendChild(col);
      }
      calendarGrid.replaceChildren(gridFrag);
      calendarGrid.setAttribute('aria-label', `GitHub contribution activity: ${formattedStart} through ${formattedEnd}`);
      if (ghTotalCount) ghTotalCount.textContent = totalContributions.toLocaleString();
      setupCalendarTooltips();
      triggerSparkleEntrance();

      if (calendarWrap) {
        calendarWrap.scrollLeft = calendarWrap.scrollWidth;
      }
    }

    // Initial render with authentic fallback snapshot.
    renderCalendar(fallbackStart, fallbackCounts);

    // Attempt to upgrade to live data. Try the local proxy first, then the
    // public contributions API so static hosts (GitHub Pages) also work.
    (async () => {
      const liveStatus = document.getElementById('gh-live-status');
      const markStatus = (text) => { if (liveStatus) liveStatus.textContent = text; };
      let payload = null;
      try {
        const response = await fetch('/api/github/contributions', { cache: 'no-store' });
        if (response.ok) payload = await response.json();
      } catch { /* proxy unavailable */ }
      if (!payload) {
        try {
          const response = await fetch('https://github-contributions-api.jogruber.de/v4/Harshith1702?y=last', { cache: 'no-store' });
          if (response.ok) payload = await response.json();
        } catch { /* public API unavailable */ }
      }
      if (!payload || !Array.isArray(payload.contributions) || payload.contributions.length === 0) {
        markStatus('snapshot');
        return;
      }
      const counts = payload.contributions.map(c => (c && typeof c.count === 'number') ? c.count : 0);
      const isIdentical = counts.length === fallbackCounts.length && counts.every((v, i) => v === fallbackCounts[i]);
      if (!isIdentical) {
        const startDate = new Date(payload.contributions[0].date + 'T00:00:00');
        renderCalendar(startDate, counts);
      }
      const total = typeof payload.total === 'number'
        ? payload.total
        : (payload.total && typeof payload.total.lastYear === 'number' ? payload.total.lastYear : null);
      if (ghTotalCount && typeof total === 'number') {
        ghTotalCount.textContent = total.toLocaleString();
      }
      markStatus('live');
    })();
  }

  // 10. OPEN SOURCE CONTRIBUTIONS
  // ----------------------------------------------------------
  // ----------------------------------------------------------
  // 11. FLOATING RIGHT INDEX SCROLL SPY & NAVIGATION
  // ----------------------------------------------------------
  const indexLinks = document.querySelectorAll('.nav-index-link');
  const floatingIndexTrackedSections = [
    'about', 'growth', 'experience', 'projects', 'activity',
    'competitive', 'education', 'opensource', 'skills', 'playlist', 'blog'
  ];

  function setActiveIndex(id) {
    indexLinks.forEach(link => {
      if (link.getAttribute('data-section') === id) {
        link.classList.add('active-index');
      } else {
        link.classList.remove('active-index');
      }
    });
  }

  indexLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = link.getAttribute('data-section') || link.getAttribute('href').replace('#', '');
      if (targetId === 'about') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        history.pushState(null, '', '#about');
        setActiveIndex('about');
        return;
      }
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        const rect = targetEl.getBoundingClientRect();
        const headerOffset = 70;
        const targetPos = window.scrollY + rect.top - headerOffset;
        window.scrollTo({
          top: Math.max(0, targetPos),
          behavior: 'smooth'
        });
        history.pushState(null, '', '#' + targetId);
        setActiveIndex(targetId);
      }
    });
  });

  function updateIndexActive() {
    const atBottom = (window.innerHeight + window.scrollY) >= (document.documentElement.scrollHeight - 60);
    if (atBottom) {
      setActiveIndex('blog');
      return;
    }

    const scrollPos = window.scrollY + 120;
    let currentId = 'about';

    for (const id of floatingIndexTrackedSections) {
      const el = document.getElementById(id);
      if (el) {
        const top = el.getBoundingClientRect().top + window.scrollY;
        if (scrollPos >= top) {
          currentId = id;
        }
      }
    }
    setActiveIndex(currentId);
  }

  window.addEventListener('scroll', updateIndexActive, { passive: true });
  window.addEventListener('resize', updateIndexActive, { passive: true });
  updateIndexActive();

  // ----------------------------------------------------------
  // 11. LIVE CONTENT HYDRATION FROM site-content.json
  // ----------------------------------------------------------
  function safeUrl(raw) {
    const val = String(raw || '').trim();
    if (!val) return '';
    if (/^(https?:\/\/|mailto:|\/|img\/|projects\/|blog\/|video\/)/i.test(val)) return val;
    return '';
  }

  function makeExternalLink(label, url, className) {
    const a = document.createElement('a');
    a.className = className;
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = label + ' ↗';
    return a;
  }

  function swapMediaToImage(videoId, newImgSrc, altText, isAvatar) {
    const videoEl = document.getElementById(videoId);
    const safeSrc = safeUrl(newImgSrc);
    if (!videoEl || !safeSrc || !videoEl.parentNode) return;
    const img = document.createElement('img');
    img.src = safeSrc;
    img.alt = altText;
    img.loading = 'eager';
    img.decoding = 'async';
    if (isAvatar) {
      img.className = 'h-full w-full object-cover cursor-zoom-in';
      img.id = 'profile-avatar-img';
    } else {
      img.className = 'w-full h-full object-cover object-[center_38%] pointer-events-none';
      img.id = 'hero-banner-img';
    }
    videoEl.parentNode.replaceChild(img, videoEl);
  }

  function applyProfileContent(profile) {
    if (!profile) return;
    const nameEl = document.getElementById('profile-name');
    const subEl = document.getElementById('profile-subtitle');
    const bioEl = document.getElementById('profile-bio');
    const emailEl = document.getElementById('home-email-link');
    const quoteEl = document.getElementById('home-quote-text');
    const quoteAuthorEl = document.getElementById('home-quote-author');

    if (nameEl && profile.name) nameEl.textContent = profile.name;
    if (subEl && profile.subtitle) subEl.textContent = profile.subtitle;
    if (bioEl && profile.bio) bioEl.textContent = profile.bio;
    if (emailEl && profile.email) emailEl.href = 'mailto:' + profile.email.trim();
    if (quoteEl && profile.quote) quoteEl.textContent = profile.quote;
    if (quoteAuthorEl && profile.quoteAuthor) quoteAuthorEl.textContent = profile.quoteAuthor;
    if (profile.avatarImage) {
      swapMediaToImage('profile-avatar-video', profile.avatarImage, profile.name || 'Profile avatar', true);
    }
    if (profile.bannerImage) {
      swapMediaToImage('hero-banner-video', profile.bannerImage, 'Portfolio banner', false);
    }
  }

  function applySkillsContent(skills) {
    const dl = document.getElementById('skills-domains-list');
    if (!dl || !Array.isArray(skills) || !skills.length) return;
    const rows = skills
      .filter((row) => row && row.domain && row.items)
      .map((row) => {
        const div = document.createElement('div');
        const dt = document.createElement('dt');
        dt.textContent = row.domain;
        const dd = document.createElement('dd');
        dd.textContent = row.items;
        div.append(dt, dd);
        return div;
      });
    if (rows.length) dl.replaceChildren(...rows);
  }

  function buildExperienceNode(item) {
    const wrap = document.createElement('div');
    wrap.className = 'exp-accordion-item group';
    const border = document.createElement('div');
    border.className = 'exp-item-border';
    const header = document.createElement('div');
    header.className = 'exp-item-header flex items-start gap-3.5 py-4 px-2 hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors rounded-lg cursor-pointer';
    header.tabIndex = 0;
    header.setAttribute('role', 'button');
    header.setAttribute('aria-expanded', 'false');

    const logoFrame = document.createElement('div');
    logoFrame.className = 'size-10 shrink-0 rounded-[8px] border border-black/10 bg-zinc-50 p-[2px] shadow-sm dark:border-zinc-800 dark:bg-[#111111] flex items-center justify-center font-mono text-xs font-bold text-zinc-700 dark:text-zinc-200';
    const logoUrl = safeUrl(item.logo);
    if (logoUrl) {
      const img = document.createElement('img');
      img.src = logoUrl;
      img.alt = item.org || 'Organization';
      img.className = 'object-contain w-full h-full rounded-[6px]';
      img.loading = 'lazy';
      logoFrame.appendChild(img);
    } else {
      logoFrame.textContent = (item.org || '?').slice(0, 2).toUpperCase();
    }

    const meta = document.createElement('div');
    meta.className = 'flex flex-col min-w-0 flex-1';
    const orgSpan = document.createElement('span');
    orgSpan.className = 'text-[15px] font-bold leading-tight text-zinc-900 dark:text-zinc-100 sm:text-[16px]';
    orgSpan.textContent = item.org || '';
    const roleSpan = document.createElement('span');
    roleSpan.className = 'text-[13px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5';
    roleSpan.textContent = item.role || '';
    const periodSpan = document.createElement('span');
    periodSpan.className = 'text-[12px] font-medium text-zinc-700 dark:text-zinc-300 mt-1';
    periodSpan.textContent = item.period || '';
    const locSpan = document.createElement('span');
    locSpan.className = 'text-[12px] text-zinc-400 dark:text-zinc-500 mt-0.5';
    locSpan.textContent = item.location || '';
    meta.append(orgSpan, roleSpan, periodSpan, locSpan);
    header.append(logoFrame, meta);

    const body = document.createElement('div');
    body.className = 'exp-item-body -mx-4 grid grid-rows-[0fr]';
    const overflow = document.createElement('div');
    overflow.className = 'overflow-hidden';
    const inner = document.createElement('div');
    inner.className = 'exp-inner-content pb-4 pt-1 px-4 text-[13.5px] text-zinc-600 dark:text-zinc-400';

    if (item.summary) {
      const summaryP = document.createElement('p');
      summaryP.className = 'leading-relaxed';
      summaryP.textContent = item.summary;
      inner.appendChild(summaryP);
    }
    if (Array.isArray(item.links) && item.links.length) {
      const linksRow = document.createElement('div');
      linksRow.className = 'flex flex-wrap items-center gap-3 mt-3 text-[12px] font-mono';
      item.links.forEach((lnk) => {
        const href = safeUrl(lnk && lnk.url);
        if (href && lnk.label) {
          linksRow.appendChild(makeExternalLink(lnk.label, href, 'text-zinc-900 dark:text-zinc-100 underline underline-offset-4'));
        }
      });
      if (linksRow.childNodes.length) inner.appendChild(linksRow);
    }
    overflow.appendChild(inner);
    body.appendChild(overflow);
    wrap.append(border, header, body);
    return wrap;
  }

  function applyExperienceContent(list) {
    const container = document.getElementById('experience-list');
    if (!container || !Array.isArray(list) || !list.length) return;
    const existingByOrg = new Map();
    Array.from(container.querySelectorAll('.exp-accordion-item')).forEach((el) => {
      const orgEl = el.querySelector('.exp-item-header .font-bold');
      if (orgEl) existingByOrg.set((orgEl.textContent || '').trim().toLowerCase(), el);
    });

    const keepSet = new Set();
    list.forEach((item) => {
      if (!item || !item.org) return;
      const key = item.org.trim().toLowerCase();
      const existing = existingByOrg.get(key);
      if (existing) {
        keepSet.add(existing);
        const spans = existing.querySelectorAll('.exp-item-header .flex-1 > span, .exp-item-header .flex-1 > div > span');
        if (spans[0]) spans[0].textContent = item.org;
        if (spans[1] && item.role) spans[1].textContent = item.role;
        if (spans[2] && item.period) spans[2].textContent = item.period;
        if (spans[3] && item.location !== undefined) spans[3].textContent = item.location;
        const summaryP = existing.querySelector('.exp-inner-content > p.leading-relaxed');
        if (summaryP && item.summary) summaryP.textContent = item.summary;
      } else {
        const node = buildExperienceNode(item);
        keepSet.add(node);
        container.appendChild(node);
        bindExperienceAccordion(node);
      }
    });

    existingByOrg.forEach((el) => {
      if (!keepSet.has(el)) el.remove();
    });
  }

  function buildFeaturedProjectCard(proj, indexNum) {
    const card = document.createElement('div');
    card.className = 'ash-project-card group';
    const primaryHref = safeUrl(proj.liveUrl) || safeUrl(proj.githubUrl) || safeUrl(proj.detailUrl) || '#projects';

    const screen = document.createElement('a');
    screen.className = 'ash-project-screen block';
    screen.href = primaryHref;
    if (/^https?:\/\//i.test(primaryHref)) {
      screen.target = '_blank';
      screen.rel = 'noopener noreferrer';
    }
    const topRow = document.createElement('div');
    topRow.className = 'flex items-center justify-between z-10';
    const numSpan = document.createElement('span');
    numSpan.className = 'text-[11px] font-mono font-medium text-zinc-400';
    numSpan.textContent = String(indexNum).padStart(2, '0');
    const badgeSpan = document.createElement('span');
    badgeSpan.className = 'font-mono text-[10px] px-2 py-0.5 rounded-[3px] border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-400';
    badgeSpan.textContent = proj.badge || 'Project';
    topRow.append(numSpan, badgeSpan);
    screen.appendChild(topRow);

    const imgUrl = safeUrl(proj.image);
    if (imgUrl) {
      const innerWin = document.createElement('div');
      innerWin.className = 'ash-inner-window';
      const img = document.createElement('img');
      img.src = imgUrl;
      img.alt = (proj.title || 'Project') + ' preview';
      img.loading = 'lazy';
      img.decoding = 'async';
      innerWin.appendChild(img);
      screen.appendChild(innerWin);
    }

    const body = document.createElement('div');
    body.className = 'mt-3.5 flex flex-col flex-1';
    const headRow = document.createElement('div');
    headRow.className = 'flex items-start justify-between gap-2';
    const h3 = document.createElement('h3');
    h3.className = 'text-[15px] font-bold text-zinc-900 dark:text-zinc-100 leading-snug';
    h3.textContent = proj.title || 'Untitled';
    headRow.appendChild(h3);

    const desc = document.createElement('p');
    desc.className = 'mt-1.5 text-[13px] text-zinc-500 dark:text-zinc-400 leading-relaxed';
    desc.textContent = proj.description || '';

    const stackRow = document.createElement('p');
    stackRow.className = 'mt-2 text-[11px] font-mono text-zinc-400 dark:text-zinc-500';
    stackRow.textContent = Array.isArray(proj.stack) ? proj.stack.join(' / ') : '';

    body.append(headRow, desc);
    if (stackRow.textContent) body.appendChild(stackRow);

    const linksRow = document.createElement('div');
    linksRow.className = 'flex items-center gap-3 mt-2 text-[12px] font-mono';
    const liveHref = safeUrl(proj.liveUrl);
    const ghHref = safeUrl(proj.githubUrl);
    if (liveHref) linksRow.appendChild(makeExternalLink('Website', liveHref, 'text-zinc-900 dark:text-zinc-100 underline'));
    if (ghHref) linksRow.appendChild(makeExternalLink('GitHub', ghHref, 'text-zinc-500 dark:text-zinc-400 hover:underline'));
    if (linksRow.childNodes.length) body.appendChild(linksRow);

    card.append(screen, body);
    return card;
  }

  function buildAdditionalProjectNode(proj) {
    const article = document.createElement('article');
    article.className = 'additional-build';
    const left = document.createElement('div');
    const h4 = document.createElement('h4');
    const primaryHref = safeUrl(proj.liveUrl) || safeUrl(proj.githubUrl) || '#projects';
    const link = document.createElement('a');
    link.href = primaryHref;
    if (/^https?:\/\//i.test(primaryHref)) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    link.textContent = (proj.title || 'Untitled') + ' ↗';
    h4.appendChild(link);
    const p = document.createElement('p');
    p.textContent = proj.description || '';
    const stack = document.createElement('p');
    stack.className = 'build-stack';
    stack.textContent = Array.isArray(proj.stack) ? proj.stack.join(' / ') : '';
    left.append(h4, p, stack);

    const links = document.createElement('div');
    links.className = 'build-links';
    const liveHref = safeUrl(proj.liveUrl);
    const ghHref = safeUrl(proj.githubUrl);
    if (liveHref) links.appendChild(makeExternalLink('Website', liveHref, 'project-action-btn project-action-btn--primary'));
    if (ghHref) links.appendChild(makeExternalLink('GitHub', ghHref, 'project-action-btn'));

    article.append(left, links);
    return article;
  }

  function applyProjectsContent(projects) {
    const featuredGrid = document.getElementById('projects-grid');
    const moreContent = document.getElementById('more-builds-content');
    const moreTitleCount = document.querySelector('#more-builds-title .build-count');
    if (!featuredGrid || !Array.isArray(projects) || !projects.length) return;

    const existingCards = new Map();
    const registerCard = (el) => {
      const heading = el.querySelector('h3, h4');
      const titleKey = (heading ? heading.textContent : '').replace(/[↗]/g, '').trim().toLowerCase();
      const detailLink = el.querySelector('a[href^="projects/"]');
      const hrefKey = detailLink ? detailLink.getAttribute('href') : '';
      if (hrefKey) existingCards.set(hrefKey, el);
      if (titleKey) existingCards.set(titleKey, el);
    };
    Array.from(featuredGrid.children).forEach(registerCard);
    if (moreContent) Array.from(moreContent.children).forEach(registerCard);

    const seenEls = new Set();
    let featuredCount = 0;

    projects.forEach((proj) => {
      if (!proj || !proj.title) return;
      const match = (proj.detailUrl && existingCards.get(proj.detailUrl)) || existingCards.get(proj.title.trim().toLowerCase());
      if (match) {
        seenEls.add(match);
        const headingLink = match.querySelector('h3 a, h4 a');
        const heading = match.querySelector('h3, h4');
        if (headingLink) {
          headingLink.textContent = match.classList.contains('additional-build') ? proj.title + ' ↗' : proj.title;
        } else if (heading) {
          heading.textContent = proj.title;
        }
        const descEl = match.querySelector('p:not(.build-stack)');
        if (descEl && proj.description) descEl.textContent = proj.description;
        if (match.parentElement === featuredGrid) featuredCount += 1;
      } else if (proj.featured) {
        featuredCount += 1;
        const node = buildFeaturedProjectCard(proj, featuredCount);
        seenEls.add(node);
        featuredGrid.appendChild(node);
      } else if (moreContent) {
        const node = buildAdditionalProjectNode(proj);
        seenEls.add(node);
        moreContent.appendChild(node);
      }
    });

    new Set(existingCards.values()).forEach((el) => {
      if (!seenEls.has(el)) el.remove();
    });
    if (moreContent && moreTitleCount) {
      moreTitleCount.textContent = '(' + moreContent.children.length + ')';
    }
  }

  function applyBlogsContent(blogs) {
    const listEl = document.getElementById('home-blog-list');
    if (!listEl || !Array.isArray(blogs)) return;
    const published = blogs
      .filter((p) => p && p.published !== false && p.slug && p.title)
      .slice()
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      .slice(0, 3);
    if (!published.length) return;

    const nodes = published.map((post) => {
      const a = document.createElement('a');
      a.href = 'blog/post.html?slug=' + encodeURIComponent(post.slug);
      a.className = 'block py-3.5 group hover:bg-zinc-50 dark:hover:bg-zinc-900/40 px-2 -mx-2 rounded-lg transition-colors';

      const top = document.createElement('div');
      top.className = 'flex items-baseline justify-between gap-3';
      const title = document.createElement('span');
      title.className = 'text-[14.5px] font-bold text-zinc-900 dark:text-zinc-100 group-hover:underline';
      title.textContent = post.title;
      const date = document.createElement('span');
      date.className = 'text-[11px] font-mono text-zinc-400 dark:text-zinc-500 shrink-0';
      date.textContent = post.date || '';
      top.append(title, date);
      a.appendChild(top);

      if (post.excerpt) {
        const exc = document.createElement('p');
        exc.className = 'text-[13px] text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2';
        exc.textContent = post.excerpt;
        a.appendChild(exc);
      }
      return a;
    });
    listEl.replaceChildren(...nodes);
  }

  function hydrateSiteContent() {
    if (!document.getElementById('profile-name')) return;
    const fetchOpts = window.location.protocol.startsWith('http') ? { cache: 'no-cache' } : {};
    fetch('site-content.json', fetchOpts)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || typeof data !== 'object') return;
        applyProfileContent(data.profile);
        applySkillsContent(data.skills);
        applyExperienceContent(data.experience);
        applyProjectsContent(data.projects);
        applyBlogsContent(data.blogs);
      })
      .catch((err) => {
        console.debug('site-content hydration skipped:', err && err.message ? err.message : 'unavailable');
      });
  }

  hydrateSiteContent();

});

