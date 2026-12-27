'use strict';

(function () {
  var THEME_KEY = 'ebs-theme';

  function getPreferredTheme() {
    try {
      var stored = window.localStorage.getItem(THEME_KEY);
      if (stored === 'dark' || stored === 'light') return stored;
    } catch (_) {
      // Ignore storage access errors (e.g., private mode restrictions).
    }
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }

  function applyTheme(theme) {
    var resolved = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-bs-theme', resolved);

    var toggles = document.querySelectorAll('[data-theme-toggle]');
    toggles.forEach(function (btn) {
      var isDark = resolved === 'dark';
      btn.setAttribute('aria-pressed', String(isDark));
      btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
      btn.setAttribute('title', isDark ? 'Switch to light mode' : 'Switch to dark mode');

      var icon = btn.querySelector('[data-theme-icon]');
      if (icon) {
        icon.className = isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
      }
      var label = btn.querySelector('[data-theme-label]');
      if (label) {
        label.textContent = isDark ? 'Light' : 'Dark';
      }
    });
  }

  // Apply saved/preferred theme as soon as script evaluates to minimize flicker.
  var currentTheme = getPreferredTheme();
  document.documentElement.setAttribute('data-bs-theme', currentTheme);

  document.addEventListener('DOMContentLoaded', function () {
    applyTheme(currentTheme);

    // Theme toggle buttons (navbar & auth pages).
    document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        currentTheme = document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
        try {
          window.localStorage.setItem(THEME_KEY, currentTheme);
        } catch (_) {
          // Ignore storage access errors.
        }
        applyTheme(currentTheme);
      });
    });

    // Highlight active navigation link.
    document.querySelectorAll('.site-nav .nav-link').forEach(function (link) {
      if (link.pathname === window.location.pathname) {
        link.classList.add('active');
        link.setAttribute('aria-current', 'page');
      }
    });

    // Wire Bootstrap 5 delete confirmation modal on /inventory.
    var deleteModal = document.getElementById('deleteEquipmentModal');
    if (deleteModal) {
      deleteModal.addEventListener('show.bs.modal', function (event) {
        var trigger = event.relatedTarget;
        if (!trigger) return;

        var deleteUrl = trigger.getAttribute('data-delete-url') || '';
        var itemName = trigger.getAttribute('data-item-name') || 'this equipment item';

        var form = document.getElementById('deleteEquipmentForm');
        var nameTarget = document.getElementById('deleteItemName');
        if (form) form.setAttribute('action', deleteUrl);
        if (nameTarget) nameTarget.textContent = itemName;
      });
    }
  });
})();
