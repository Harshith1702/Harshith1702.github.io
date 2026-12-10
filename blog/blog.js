'use strict';

// Pure DOM Markdown renderer and Blog archive / reader controller.
// Zero innerHTML usage; safe against XSS even for arbitrary post content.

(function () {
  function isSafeHref(raw) {
    const val = String(raw || '').trim();
    if (!val) return false;
    if (val.startsWith('/') || val.startsWith('#') || val.startsWith('./') || val.startsWith('../')) return true;
    return /^(?:https?:|mailto:)/i.test(val) || !/^[a-z][a-z0-9+.-]*:/i.test(val);
  }

  function resolveAssetUrl(raw, prefix) {
    const val = String(raw || '').trim();
    if (!isSafeHref(val)) return '';
    if (/^(?:https?:|data:image\/|\/|\.\.\/)/i.test(val)) return val;
    return (prefix || '') + val;
  }

  function appendInlineMarkdown(parent, text, assetPrefix) {
    const tokenRe = /!\[([^\]]*)\]\(([^)]+)\)|\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
    let lastIdx = 0;
    let match;

    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > lastIdx) {
        parent.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
      }
      if (match[1] !== undefined) {
        const imgUrl = resolveAssetUrl(match[2], assetPrefix);
        if (imgUrl) {
          const img = document.createElement('img');
          img.src = imgUrl;
          img.alt = match[1];
          img.loading = 'lazy';
          img.decoding = 'async';
          parent.appendChild(img);
        }
      } else if (match[3] !== undefined) {
        if (isSafeHref(match[4])) {
          const a = document.createElement('a');
          a.href = match[4];
          if (/^https?:/i.test(match[4])) {
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
          }
          a.textContent = match[3];
          parent.appendChild(a);
        } else {
          parent.appendChild(document.createTextNode(match[3]));
        }
      } else if (match[5] !== undefined) {
        const code = document.createElement('code');
        code.textContent = match[5];
        parent.appendChild(code);
      } else if (match[6] !== undefined) {
        const strong = document.createElement('strong');
        strong.textContent = match[6];
        parent.appendChild(strong);
      } else if (match[7] !== undefined) {
        const em = document.createElement('em');
        em.textContent = match[7];
        parent.appendChild(em);
      }
      lastIdx = tokenRe.lastIndex;
    }

    if (lastIdx < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIdx)));
    }
  }

  function renderMarkdown(container, markdown, assetPrefix = '') {
    if (!container) return;
    const frag = document.createDocumentFragment();
    const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');

    let i = 0;
    while (i < lines.length) {
      const line = lines[i];

      if (line.trim().startsWith('```')) {
        const codeLines = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i += 1;
        }
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = codeLines.join('\n');
        pre.appendChild(code);
        frag.appendChild(pre);
        i += 1;
        continue;
      }

      if (!line.trim()) {
        i += 1;
        continue;
      }

      const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
      if (hMatch) {
        const h = document.createElement('h' + hMatch[1].length);
        appendInlineMarkdown(h, hMatch[2], assetPrefix);
        frag.appendChild(h);
        i += 1;
        continue;
      }

      if (line.trim().startsWith('>')) {
        const quoteLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i += 1;
        }
        const bq = document.createElement('blockquote');
        appendInlineMarkdown(bq, quoteLines.join(' '), assetPrefix);
        frag.appendChild(bq);
        continue;
      }

      if (/^\s*[-*]\s+/.test(line)) {
        const ul = document.createElement('ul');
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          const li = document.createElement('li');
          appendInlineMarkdown(li, lines[i].replace(/^\s*[-*]\s+/, ''), assetPrefix);
          ul.appendChild(li);
          i += 1;
        }
        frag.appendChild(ul);
        continue;
      }

      if (/^\s*\d+\.\s+/.test(line)) {
        const ol = document.createElement('ol');
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          const li = document.createElement('li');
          appendInlineMarkdown(li, lines[i].replace(/^\s*\d+\.\s+/, ''), assetPrefix);
          ol.appendChild(li);
          i += 1;
        }
        frag.appendChild(ol);
        continue;
      }

      const paraLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !lines[i].trim().startsWith('```') &&
        !/^(#{1,3})\s+/.test(lines[i]) &&
        !lines[i].trim().startsWith('>') &&
        !/^\s*[-*]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i])
      ) {
        paraLines.push(lines[i].trim());
        i += 1;
      }
      const p = document.createElement('p');
      appendInlineMarkdown(p, paraLines.join(' '), assetPrefix);
      frag.appendChild(p);
    }

    container.replaceChildren(frag);
  }

  function estimateReadTime(body) {
    const words = String(body || '').trim().split(/\s+/).filter(Boolean).length;
    return `${Math.max(1, Math.ceil(words / 220))} min read`;
  }

  window.HarshithBlog = { renderMarkdown, estimateReadTime };

  async function initBlogPages() {
    const listEl = document.getElementById('blog-posts-container');
    const postViewEl = document.getElementById('blog-post-article');
    if (!listEl && !postViewEl) return;

    let posts = [];
    try {
      const res = await fetch('../site-content.json?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        posts = (data.blogs || [])
          .filter(p => p && p.published)
          .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      }
    } catch (err) {
      console.warn('[Blog] Unable to load posts:', err.message);
    }

    if (listEl) {
      const searchEl = document.getElementById('blog-search-input');
      const tagsEl = document.getElementById('blog-tag-filter');
      let selectedTag = '';

      const allTags = [...new Set(posts.flatMap(p => p.tags || []))].sort();
      if (tagsEl && allTags.length > 0) {
        const allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'blog-tag-btn active';
        allBtn.textContent = 'All';
        allBtn.addEventListener('click', () => {
          selectedTag = '';
          renderList();
        });
        tagsEl.appendChild(allBtn);

        allTags.forEach(tag => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'blog-tag-btn';
          btn.textContent = tag;
          btn.addEventListener('click', () => {
            selectedTag = tag;
            renderList();
          });
          tagsEl.appendChild(btn);
        });
      }

      function renderList() {
        if (tagsEl) {
          tagsEl.querySelectorAll('.blog-tag-btn').forEach(btn => {
            const isAll = btn.textContent === 'All' && !selectedTag;
            btn.classList.toggle('active', isAll || btn.textContent === selectedTag);
          });
        }
        const q = (searchEl?.value || '').trim().toLowerCase();
        const filtered = posts.filter(post => {
          if (selectedTag && !(post.tags || []).includes(selectedTag)) return false;
          if (!q) return true;
          return (
            String(post.title || '').toLowerCase().includes(q) ||
            String(post.summary || '').toLowerCase().includes(q) ||
            (post.tags || []).some(t => t.toLowerCase().includes(q))
          );
        });

        if (filtered.length === 0) {
          const empty = document.createElement('div');
          empty.className = 'blog-empty';
          empty.textContent = posts.length === 0
            ? 'No posts published yet. Publish your first post from /owner.'
            : 'No posts match your search.';
          listEl.replaceChildren(empty);
          return;
        }

        const frag = document.createDocumentFragment();
        filtered.forEach(post => {
          const card = document.createElement('a');
          card.className = 'blog-card';
          card.href = `post.html?slug=${encodeURIComponent(post.slug)}`;

          const meta = document.createElement('div');
          meta.className = 'blog-card-meta';
          meta.textContent = `${post.date || ''} • ${estimateReadTime(post.body)}`;

          const title = document.createElement('h2');
          title.className = 'blog-card-title';
          title.textContent = post.title || 'Untitled';

          card.append(meta, title);
          if (post.summary) {
            const sum = document.createElement('p');
            sum.className = 'blog-card-summary';
            sum.textContent = post.summary;
            card.appendChild(sum);
          }
          if ((post.tags || []).length > 0) {
            const row = document.createElement('div');
            row.className = 'blog-tags-row';
            post.tags.forEach(tag => {
              const chip = document.createElement('span');
              chip.className = 'blog-tag-chip';
              chip.textContent = tag;
              row.appendChild(chip);
            });
            card.appendChild(row);
          }
          frag.appendChild(card);
        });
        listEl.replaceChildren(frag);
      }

      searchEl?.addEventListener('input', renderList);
      renderList();
    }

    if (postViewEl) {
      const params = new URLSearchParams(window.location.search);
      const slug = params.get('slug') || '';
      const idx = posts.findIndex(p => p.slug === slug);
      const post = idx >= 0 ? posts[idx] : null;

      if (!post) {
        const empty = document.createElement('div');
        empty.className = 'blog-empty';
        empty.textContent = 'Post not found or still in draft.';
        postViewEl.replaceChildren(empty);
        return;
      }

      document.title = `${post.title} / Harshith Padakanti`;
      const metaEl = document.getElementById('post-meta');
      const titleEl = document.getElementById('post-title');
      const tagsEl = document.getElementById('post-tags');
      const coverEl = document.getElementById('post-cover');
      const bodyEl = document.getElementById('post-body');
      const navEl = document.getElementById('post-nav');

      if (metaEl) metaEl.textContent = `${post.date || ''} • ${estimateReadTime(post.body)}`;
      if (titleEl) titleEl.textContent = post.title;
      if (tagsEl) {
        tagsEl.replaceChildren();
        (post.tags || []).forEach(tag => {
          const chip = document.createElement('span');
          chip.className = 'blog-tag-chip';
          chip.textContent = tag;
          tagsEl.appendChild(chip);
        });
      }
      if (coverEl && post.coverImage) {
        const url = resolveAssetUrl(post.coverImage, '../');
        if (url) {
          coverEl.src = url;
          coverEl.alt = post.title;
          coverEl.hidden = false;
        }
      }
      if (bodyEl) {
        renderMarkdown(bodyEl, post.body, '../');
      }
      if (navEl) {
        navEl.replaceChildren();
        const prev = idx < posts.length - 1 ? posts[idx + 1] : null;
        const next = idx > 0 ? posts[idx - 1] : null;
        if (prev) {
          const a = document.createElement('a');
          a.href = `post.html?slug=${encodeURIComponent(prev.slug)}`;
          a.textContent = `← ${prev.title}`;
          navEl.appendChild(a);
        } else {
          navEl.appendChild(document.createElement('span'));
        }
        if (next) {
          const a = document.createElement('a');
          a.href = `post.html?slug=${encodeURIComponent(next.slug)}`;
          a.textContent = `${next.title} →`;
          navEl.appendChild(a);
        }
      }
    }
  }

  document.addEventListener('DOMContentLoaded', initBlogPages);
})();
