'use strict';

// Owner studio controller: disguised 404 page, PBKDF2 passcode unlock,
// AES-GCM encrypted GitHub PAT storage, and local/GitHub live publish.

(function () {
  const TOKEN_STORAGE_KEY = 'owner_gh_enc_v1';
  const REPO_META_KEY = 'owner_gh_repo_v1';

  const decoyView = document.getElementById('decoy-404-view');
  const cornerBtn = document.getElementById('owner-corner-btn');
  const authModal = document.getElementById('owner-auth-modal');
  const authForm = document.getElementById('owner-auth-form');
  const authInput = document.getElementById('owner-passcode-input');
  const authError = document.getElementById('owner-auth-error');
  const authClose = document.getElementById('owner-auth-close');
  const authCancel = document.getElementById('owner-auth-cancel');
  const studio = document.getElementById('owner-studio');
  const statusBar = document.getElementById('owner-status-bar');
  const syncModePill = document.getElementById('owner-sync-mode');

  let siteData = null;
  let unlockedPasscode = '';
  let activePostIdx = -1;
  let serverSupportsLocalSave = false;

  const te = new TextEncoder();
  const td = new TextDecoder();

  function hexToBytes(hex) {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) {
      out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  function bytesToHex(bytes) {
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }

  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function constantTimeEqualHex(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  async function derivePasscodeHashHex(passcode, saltHex, iterations) {
    const keyMat = await crypto.subtle.importKey('raw', te.encode(passcode), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: hexToBytes(saltHex), iterations: Number(iterations) || 100000, hash: 'SHA-256' },
      keyMat,
      256
    );
    return bytesToHex(new Uint8Array(bits));
  }

  async function deriveAesKey(passcode, saltBytes) {
    const keyMat = await crypto.subtle.importKey('raw', te.encode(passcode), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
      keyMat,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptToken(token, passcode) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passcode, salt);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(token));
    return JSON.stringify({
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ct: bytesToBase64(new Uint8Array(ct))
    });
  }

  async function decryptToken(payloadJson, passcode) {
    const parsed = JSON.parse(payloadJson);
    const key = await deriveAesKey(passcode, base64ToBytes(parsed.salt));
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(parsed.iv) },
      key,
      base64ToBytes(parsed.ct)
    );
    return td.decode(pt);
  }

  function showStatus(msg, isError = false) {
    if (!statusBar) return;
    statusBar.textContent = msg;
    statusBar.className = 'owner-status-bar ' + (isError ? 'is-err' : 'is-ok');
    statusBar.hidden = false;
  }

  async function loadSiteData() {
    const res = await fetch('../site-content.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('Unable to load site-content.json');
    siteData = await res.json();
  }

  async function detectPublishTarget() {
    if (window.location.protocol.startsWith('http') && !/(?:github\.io|vercel\.app|harshithp\.me)$/i.test(window.location.hostname)) {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (res.ok) {
          serverSupportsLocalSave = true;
          syncModePill.textContent = 'Local server';
          return;
        }
      } catch (err) {
        console.debug('[Owner] Local API probe skipped:', err.message);
      }
    }
    serverSupportsLocalSave = false;
    const hasToken = Boolean(localStorage.getItem(TOKEN_STORAGE_KEY));
    syncModePill.textContent = hasToken ? 'GitHub connected' : 'GitHub token missing';
  }

  function openAuthModal() {
    if (!authModal) return;
    authError.hidden = true;
    authInput.value = '';
    authModal.hidden = false;
    setTimeout(() => authInput.focus(), 20);
  }

  function closeAuthModal() {
    if (!authModal) return;
    authModal.hidden = true;
  }

  if (cornerBtn) cornerBtn.addEventListener('click', openAuthModal);
  if (authClose) authClose.addEventListener('click', closeAuthModal);
  if (authCancel) authCancel.addEventListener('click', closeAuthModal);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && authModal && !authModal.hidden) {
      closeAuthModal();
    }
    if (e.altKey && e.key.toLowerCase() === 'o' && studio.hidden) {
      e.preventDefault();
      openAuthModal();
    }
  });

  if (authForm) {
    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      authError.hidden = true;
      const code = authInput.value;
      if (!code) return;

      try {
        if (!siteData) await loadSiteData();
        let valid = false;

        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
          try {
            const verifyRes = await fetch('/api/owner/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ passcode: code })
            });
            if (verifyRes.ok) valid = true;
          } catch (err) {
            console.debug('[Owner] Server verify skipped, checking PBKDF2 hash:', err.message);
          }
        }

        if (!valid && siteData.ownerAuth) {
          const derived = await derivePasscodeHashHex(code, siteData.ownerAuth.saltHex, siteData.ownerAuth.pbkdf2Iterations);
          valid = constantTimeEqualHex(derived, siteData.ownerAuth.hashHex);
        }

        if (!valid) {
          authError.textContent = 'Invalid owner code.';
          authError.hidden = false;
          return;
        }

        unlockedPasscode = code;
        closeAuthModal();
        enterStudio();
      } catch (err) {
        authError.textContent = err.message || 'Verification failed.';
        authError.hidden = false;
      }
    });
  }

  function enterStudio() {
    if (decoyView) decoyView.hidden = true;
    document.title = 'Studio / Harshith Padakanti';
    studio.hidden = false;
    detectPublishTarget();
    hydrateStudioFields();
  }

  function lockStudio() {
    unlockedPasscode = '';
    studio.hidden = true;
    if (decoyView) decoyView.hidden = false;
    document.title = '404: Not Found / Harshith Padakanti';
  }

  document.getElementById('owner-lock-btn')?.addEventListener('click', lockStudio);

  // Tab switching
  const tabs = Array.from(document.querySelectorAll('.owner-tab'));
  const panels = document.querySelectorAll('.owner-panel');

  function activateTab(tab) {
    const target = tab.dataset.tab;
    tabs.forEach(t => {
      const selected = t === tab;
      t.classList.toggle('active', selected);
      t.setAttribute('aria-selected', selected ? 'true' : 'false');
      t.tabIndex = selected ? 0 : -1;
    });
    panels.forEach(p => { p.hidden = p.dataset.panel !== target; });
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activateTab(tab));
    tab.addEventListener('keydown', (event) => {
      let next = null;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      if (next === null) return;
      event.preventDefault();
      activateTab(tabs[next]);
      tabs[next].focus();
    });
    tab.tabIndex = index === 0 ? 0 : -1;
  });

  function slugify(text) {
    return String(text || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'post-' + Date.now();
  }

  function createField(labelText, value, onInput, isTextarea = false) {
    const wrap = document.createElement('div');
    wrap.className = 'owner-field';
    const lbl = document.createElement('label');
    lbl.className = 'owner-label';
    lbl.textContent = labelText;
    const input = document.createElement(isTextarea ? 'textarea' : 'input');
    input.className = isTextarea ? 'owner-textarea' : 'owner-input';
    if (isTextarea) input.rows = 3;
    else input.type = 'text';
    input.value = value || '';
    input.addEventListener('input', () => onInput(input.value));
    wrap.append(lbl, input);
    return wrap;
  }

  function hydrateStudioFields() {
    const p = siteData.profile || {};
    document.getElementById('f-name').value = p.name || '';
    document.getElementById('f-subtitle').value = p.subtitle || '';
    document.getElementById('f-bio').value = p.bio || '';
    document.getElementById('f-email').value = p.email || '';
    document.getElementById('f-quote').value = p.quote || '';
    document.getElementById('f-quote-author').value = p.quoteAuthor || '';
    document.getElementById('f-avatar-image').value = p.avatarImage || '';
    document.getElementById('f-banner-image').value = p.bannerImage || '';

    const savedRepo = JSON.parse(localStorage.getItem(REPO_META_KEY) || '{}');
    if (savedRepo.repo) document.getElementById('gh-repo').value = savedRepo.repo;
    if (savedRepo.branch) document.getElementById('gh-branch').value = savedRepo.branch;

    renderProjectsEditor();
    renderSkillsEditor();
    renderExperienceEditor();
    renderBlogSidebar();
  }

  function collectProfileFromInputs() {
    siteData.profile.name = document.getElementById('f-name').value.trim();
    siteData.profile.subtitle = document.getElementById('f-subtitle').value.trim();
    siteData.profile.bio = document.getElementById('f-bio').value.trim();
    siteData.profile.email = document.getElementById('f-email').value.trim();
    siteData.profile.quote = document.getElementById('f-quote').value.trim();
    siteData.profile.quoteAuthor = document.getElementById('f-quote-author').value.trim();
    siteData.profile.avatarImage = document.getElementById('f-avatar-image').value.trim();
    siteData.profile.bannerImage = document.getElementById('f-banner-image').value.trim();
  }

  // Image upload helper (local server OR GitHub Contents API)
  async function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const comma = res.indexOf(',');
        resolve(comma >= 0 ? res.slice(comma + 1) : res);
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  }

  async function getGithubConfig() {
    const enc = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!enc) throw new Error('Add a GitHub token in the Access tab first.');
    const token = await decryptToken(enc, unlockedPasscode);
    const repo = document.getElementById('gh-repo').value.trim() || 'Harshith1702/Harshith1702.github.io';
    const branch = document.getElementById('gh-branch').value.trim() || 'main';
    return { token, repo, branch };
  }

  async function githubPutFile(repo, branch, token, filePath, base64Content, commitMsg) {
    const apiUrl = `https://api.github.com/repos/${repo}/contents/${filePath}`;
    let sha = undefined;
    const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
      headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/vnd.github+json' }
    });
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    }
    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: commitMsg,
        content: base64Content,
        branch,
        ...(sha ? { sha } : {})
      })
    });
    if (!putRes.ok) {
      const errText = await putRes.text();
      throw new Error(`GitHub upload failed (${putRes.status}): ${errText.slice(0, 180)}`);
    }
  }

  async function uploadImageFile(fileInputEl) {
    const file = fileInputEl?.files?.[0];
    if (!file) throw new Error('Choose an image file first.');
    const base64 = await readFileAsBase64(file);

    if (serverSupportsLocalSave) {
      const res = await fetch('/api/owner/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: unlockedPasscode, filename: file.name, base64 })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Upload failed');
      return data.path;
    }

    const { token, repo, branch } = await getGithubConfig();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-').toLowerCase();
    const relPath = `img/uploads/${Date.now()}-${safeName}`;
    await githubPutFile(repo, branch, token, relPath, base64, `owner: upload ${safeName}`);
    return relPath;
  }

  document.getElementById('f-avatar-upload-btn')?.addEventListener('click', async () => {
    try {
      showStatus('Uploading avatar image...');
      const relPath = await uploadImageFile(document.getElementById('f-avatar-file'));
      document.getElementById('f-avatar-image').value = relPath;
      showStatus(`Avatar uploaded to ${relPath}. Click Publish to apply.`);
    } catch (err) { showStatus(err.message, true); }
  });

  document.getElementById('f-avatar-clear-btn')?.addEventListener('click', () => {
    document.getElementById('f-avatar-image').value = '';
    showStatus('Avatar reset to the default video. Click Publish to apply.');
  });

  document.getElementById('f-banner-upload-btn')?.addEventListener('click', async () => {
    try {
      showStatus('Uploading banner image...');
      const relPath = await uploadImageFile(document.getElementById('f-banner-file'));
      document.getElementById('f-banner-image').value = relPath;
      showStatus(`Banner uploaded to ${relPath}. Click Publish to apply.`);
    } catch (err) { showStatus(err.message, true); }
  });

  document.getElementById('f-banner-clear-btn')?.addEventListener('click', () => {
    document.getElementById('f-banner-image').value = '';
    showStatus('Banner reset to the default video. Click Publish to apply.');
  });

  // Projects editor
  function renderProjectsEditor(openId) {
    const list = document.getElementById('projects-editor-list');
    list.replaceChildren();
    siteData.projects.forEach((proj, idx) => {
      const card = document.createElement('details');
      card.className = 'owner-item-card owner-item-fold';
      if (openId && proj.id === openId) card.open = true;

      const bar = document.createElement('summary');
      bar.className = 'owner-item-bar';
      const titleTag = document.createElement('span');
      titleTag.className = 'owner-item-title';
      titleTag.textContent = `${String(idx + 1).padStart(2, '0')} / ${proj.title || 'Untitled project'}`;
      const stateTag = document.createElement('span');
      stateTag.className = 'owner-item-state';
      stateTag.textContent = proj.featured ? 'Featured' : 'Archive';
      const toggle = document.createElement('span');
      toggle.className = 'owner-item-toggle';
      toggle.setAttribute('aria-hidden', 'true');
      toggle.textContent = card.open ? '−' : '+';
      bar.append(titleTag, stateTag, toggle);
      card.addEventListener('toggle', () => { toggle.textContent = card.open ? '−' : '+'; });

      const body = document.createElement('div');
      body.className = 'owner-item-body';

      const actions = document.createElement('div');
      actions.className = 'owner-item-actions';
      const featLabel = document.createElement('label');
      featLabel.className = 'owner-checkbox-label';
      const featChk = document.createElement('input');
      featChk.type = 'checkbox';
      featChk.checked = Boolean(proj.featured);
      featChk.addEventListener('change', () => {
        proj.featured = featChk.checked;
        stateTag.textContent = proj.featured ? 'Featured' : 'Archive';
      });
      const featText = document.createElement('span');
      featText.textContent = 'Featured';
      featLabel.append(featChk, featText);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'owner-btn owner-btn-danger';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        siteData.projects.splice(idx, 1);
        renderProjectsEditor();
      });

      actions.append(featLabel, delBtn);

      const row1 = document.createElement('div');
      row1.className = 'owner-grid-2';
      row1.append(
        createField('Title', proj.title, v => { proj.title = v; titleTag.textContent = `${String(idx + 1).padStart(2, '0')} / ${v || 'Untitled'}`; }),
        createField('Card label', proj.badge, v => { proj.badge = v; })
      );

      const descField = createField('Description', proj.description, v => { proj.description = v; }, true);

      const row2 = document.createElement('div');
      row2.className = 'owner-grid-3';
      row2.append(
        createField('Live URL', proj.liveUrl, v => { proj.liveUrl = v; }),
        createField('GitHub URL', proj.githubUrl, v => { proj.githubUrl = v; }),
        createField('Stack, comma separated', (proj.stack || []).join(', '), v => {
          proj.stack = v.split(',').map(s => s.trim()).filter(Boolean);
        })
      );

      const imgRow = document.createElement('div');
      imgRow.className = 'owner-grid-2';
      const imgField = createField('Preview image', proj.image, v => { proj.image = v; });
      const imgUploadWrap = document.createElement('div');
      imgUploadWrap.className = 'owner-upload-row';
      const fileIn = document.createElement('input');
      fileIn.type = 'file';
      fileIn.accept = 'image/png,image/jpeg,image/webp,image/gif';
      fileIn.className = 'owner-file-input';
      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'owner-btn owner-btn-ghost';
      upBtn.textContent = 'Upload preview';
      upBtn.addEventListener('click', async () => {
        try {
          showStatus('Uploading project image...');
          const rel = await uploadImageFile(fileIn);
          proj.image = rel;
          imgField.querySelector('input').value = rel;
          showStatus(`Uploaded ${rel}. Click Publish to apply.`);
        } catch (err) { showStatus(err.message, true); }
      });
      imgUploadWrap.append(fileIn, upBtn);
      imgRow.append(imgField, imgUploadWrap);

      body.append(actions, row1, descField, row2, imgRow);
      card.append(bar, body);
      list.appendChild(card);
    });
  }

  document.getElementById('add-project-btn')?.addEventListener('click', () => {
    const project = {
      id: 'proj-' + Date.now(),
      title: 'New Project',
      badge: 'Web app',
      description: '',
      detailUrl: '',
      liveUrl: '',
      githubUrl: '',
      image: '',
      stack: [],
      featured: true
    };
    siteData.projects.unshift(project);
    renderProjectsEditor(project.id);
  });

  // Skills & Experience editors
  function renderSkillsEditor() {
    const list = document.getElementById('skills-editor-list');
    list.replaceChildren();
    siteData.skills.forEach((sk, idx) => {
      const card = document.createElement('div');
      card.className = 'owner-item-card';
      const row = document.createElement('div');
      row.className = 'owner-grid-2';
      row.append(
        createField('Category', sk.domain, v => { sk.domain = v; }),
        createField('Skills (comma separated)', sk.items, v => { sk.items = v; })
      );
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'owner-btn owner-btn-danger';
      del.textContent = 'Remove category';
      del.addEventListener('click', () => {
        siteData.skills.splice(idx, 1);
        renderSkillsEditor();
      });
      card.append(row, del);
      list.appendChild(card);
    });
  }

  document.getElementById('add-skill-btn')?.addEventListener('click', () => {
    siteData.skills.push({ domain: 'Other', items: '' });
    renderSkillsEditor();
  });

  function renderExperienceEditor() {
    const list = document.getElementById('exp-editor-list');
    list.replaceChildren();
    siteData.experience.forEach((exp, idx) => {
      const card = document.createElement('div');
      card.className = 'owner-item-card';
      const row1 = document.createElement('div');
      row1.className = 'owner-grid-2';
      row1.append(
        createField('Organization', exp.org, v => { exp.org = v; }),
        createField('Role', exp.role, v => { exp.role = v; })
      );
      const row2 = document.createElement('div');
      row2.className = 'owner-grid-3';
      row2.append(
        createField('Period', exp.period, v => { exp.period = v; }),
        createField('Location / Context', exp.location, v => { exp.location = v; }),
        createField('Logo Path', exp.logo, v => { exp.logo = v; })
      );
      const summary = createField('Summary', exp.summary, v => { exp.summary = v; }, true);
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'owner-btn owner-btn-danger';
      del.textContent = 'Remove experience';
      del.addEventListener('click', () => {
        siteData.experience.splice(idx, 1);
        renderExperienceEditor();
      });
      card.append(row1, row2, summary, del);
      list.appendChild(card);
    });
  }

  document.getElementById('add-exp-btn')?.addEventListener('click', () => {
    siteData.experience.unshift({
      id: 'exp-' + Date.now(),
      org: 'New Role / Org',
      role: 'Developer',
      period: '2026',
      location: 'Remote',
      logo: 'img/grindlens_logo.png',
      summary: '',
      metrics: [],
      asOf: '',
      links: []
    });
    renderExperienceEditor();
  });

  // Blog Writer
  const blogEditorPane = document.getElementById('blog-editor-pane');
  const bTitle = document.getElementById('b-title');
  const bSlug = document.getElementById('b-slug');
  const bDate = document.getElementById('b-date');
  const bTags = document.getElementById('b-tags');
  const bPublished = document.getElementById('b-published');
  const bSummary = document.getElementById('b-summary');
  const bCover = document.getElementById('b-cover');
  const bBody = document.getElementById('b-body');
  const bPreview = document.getElementById('b-preview');

  function updateMarkdownPreview() {
    if (window.HarshithBlog && typeof window.HarshithBlog.renderMarkdown === 'function') {
      window.HarshithBlog.renderMarkdown(bPreview, bBody.value, '../');
    } else {
      bPreview.textContent = bBody.value;
    }
  }

  bBody?.addEventListener('input', updateMarkdownPreview);
  bTitle?.addEventListener('input', () => {
    if (activePostIdx >= 0 && !siteData.blogs[activePostIdx].slugLocked) {
      bSlug.value = slugify(bTitle.value);
    }
  });

  function renderBlogSidebar() {
    const sidebar = document.getElementById('blog-posts-list');
    sidebar.replaceChildren();
    if (siteData.blogs.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'owner-help';
      empty.textContent = 'No posts yet. Start a draft with New post.';
      sidebar.appendChild(empty);
      blogEditorPane.hidden = true;
      return;
    }

    siteData.blogs.forEach((post, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'owner-post-pick' + (idx === activePostIdx ? ' active' : '');
      const t = document.createElement('strong');
      t.textContent = post.title || 'Untitled post';
      const meta = document.createElement('span');
      meta.className = 'owner-post-meta';
      meta.textContent = `${post.published ? 'Published' : 'Draft'} / ${post.date || 'No date'}`;
      btn.append(t, meta);
      btn.addEventListener('click', () => openPostInEditor(idx));
      sidebar.appendChild(btn);
    });
  }

  function openPostInEditor(idx) {
    activePostIdx = idx;
    const post = siteData.blogs[idx];
    if (!post) return;
    bTitle.value = post.title || '';
    bSlug.value = post.slug || '';
    bDate.value = post.date || new Date().toISOString().slice(0, 10);
    bTags.value = (post.tags || []).join(', ');
    bPublished.checked = Boolean(post.published);
    bSummary.value = post.summary || '';
    bCover.value = post.coverImage || '';
    bBody.value = post.body || '';
    blogEditorPane.hidden = false;
    updateMarkdownPreview();
    renderBlogSidebar();
  }

  function saveCurrentPostIntoState() {
    if (activePostIdx < 0 || !siteData.blogs[activePostIdx]) return;
    const post = siteData.blogs[activePostIdx];
    post.title = bTitle.value.trim() || 'Untitled post';
    post.slug = slugify(bSlug.value || post.title);
    post.slugLocked = true;
    post.date = bDate.value || new Date().toISOString().slice(0, 10);
    post.tags = bTags.value.split(',').map(s => s.trim()).filter(Boolean);
    post.published = bPublished.checked;
    post.summary = bSummary.value.trim();
    post.coverImage = bCover.value.trim();
    post.body = bBody.value;
    renderBlogSidebar();
  }

  document.getElementById('new-post-btn')?.addEventListener('click', () => {
    const today = new Date().toISOString().slice(0, 10);
    siteData.blogs.unshift({
      id: 'post-' + Date.now(),
      slug: 'post-' + Date.now(),
      slugLocked: false,
      title: 'Untitled post',
      date: today,
      tags: [],
      summary: '',
      coverImage: '',
      published: false,
      body: '# Heading\n\nWrite here.\n'
    });
    openPostInEditor(0);
  });

  document.getElementById('b-apply-btn')?.addEventListener('click', () => {
    saveCurrentPostIntoState();
    showStatus('Draft saved in the studio. Publish to push it live.');
  });

  document.getElementById('b-delete-btn')?.addEventListener('click', () => {
    if (activePostIdx < 0) return;
    siteData.blogs.splice(activePostIdx, 1);
    activePostIdx = siteData.blogs.length > 0 ? 0 : -1;
    if (activePostIdx >= 0) openPostInEditor(0);
    else renderBlogSidebar();
    showStatus('Post removed. Publish to apply.');
  });

  document.getElementById('b-cover-upload-btn')?.addEventListener('click', async () => {
    try {
      showStatus('Uploading cover image...');
      const rel = await uploadImageFile(document.getElementById('b-cover-file'));
      bCover.value = rel;
      showStatus(`Cover uploaded to ${rel}.`);
    } catch (err) { showStatus(err.message, true); }
  });

  // Access tab
  document.getElementById('gh-save-token-btn')?.addEventListener('click', async () => {
    const pat = document.getElementById('gh-pat').value.trim();
    const repo = document.getElementById('gh-repo').value.trim();
    const branch = document.getElementById('gh-branch').value.trim() || 'main';
    if (!pat) return showStatus('Enter a GitHub token first.', true);
    try {
      const encrypted = await encryptToken(pat, unlockedPasscode);
      localStorage.setItem(TOKEN_STORAGE_KEY, encrypted);
      localStorage.setItem(REPO_META_KEY, JSON.stringify({ repo, branch }));
      document.getElementById('gh-pat').value = '';
      detectPublishTarget();
      showStatus('Token encrypted and saved in this browser.');
    } catch (err) {
      showStatus(err.message, true);
    }
  });

  document.getElementById('gh-clear-token-btn')?.addEventListener('click', () => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    detectPublishTarget();
    showStatus('Saved token removed.');
  });

  document.getElementById('sec-update-code-btn')?.addEventListener('click', async () => {
    const nextCode = document.getElementById('sec-new-code').value;
    const confirmCode = document.getElementById('sec-confirm-code').value;
    if (nextCode.length < 6) return showStatus('Passcode must be at least 6 characters.', true);
    if (nextCode !== confirmCode) return showStatus('Passcodes do not match.', true);
    try {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const saltHex = bytesToHex(salt);
      const hashHex = await derivePasscodeHashHex(nextCode, saltHex, 100000);
      siteData.ownerAuth = { saltHex, pbkdf2Iterations: 100000, hashHex };

      // Re-encrypt any saved GitHub PAT with the new passcode
      const existingEnc = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (existingEnc) {
        const plainToken = await decryptToken(existingEnc, unlockedPasscode);
        localStorage.setItem(TOKEN_STORAGE_KEY, await encryptToken(plainToken, nextCode));
      }

      unlockedPasscode = nextCode;
      document.getElementById('sec-new-code').value = '';
      document.getElementById('sec-confirm-code').value = '';
      showStatus('Passcode updated. Publish to save it.');
    } catch (err) {
      showStatus(err.message, true);
    }
  });

  // Publish button
  const saveBtn = document.getElementById('owner-save-btn');
  saveBtn?.addEventListener('click', async () => {
    if (saveBtn.disabled) return;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Publishing';
    try {
      collectProfileFromInputs();
      if (activePostIdx >= 0 && !blogEditorPane.hidden) {
        saveCurrentPostIntoState();
      }
      showStatus('Publishing...');

      if (serverSupportsLocalSave) {
        const res = await fetch('/api/owner/content', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode: unlockedPasscode, content: siteData })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Local save failed');
        showStatus('Saved to the local server.');
        return;
      }

      const { token, repo, branch } = await getGithubConfig();
      const jsonText = JSON.stringify(siteData, null, 2) + '\n';
      const b64 = bytesToBase64(te.encode(jsonText));
      await githubPutFile(repo, branch, token, 'site-content.json', b64, 'owner: update site content');
      showStatus('Published to GitHub. The live site updates after the build finishes.');
    } catch (err) {
      showStatus(err.message, true);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Publish';
    }
  });
})();
