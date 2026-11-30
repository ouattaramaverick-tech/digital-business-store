
/* ==========================================================
   GLOBEXA — CODE 12 : CENTRE DE NOTIFICATIONS
   Fichier : notifications.js

   Fonctionnalités :
   - Bouton de notifications dans l'en-tête.
   - Compteur de notifications non lues.
   - Liste des notifications personnelles.
   - Marquer une notification comme lue.
   - Tout marquer comme lu.
   - Actualisation manuelle.
   - Actualisation en temps réel si Realtime est activé.

   Sécurité :
   - Lecture limitée par les politiques RLS.
   - Modification limitée aux notifications personnelles.
   - Aucune création de notification depuis le navigateur.
   ========================================================== */

(() => {
  "use strict";

  if (!Array.isArray(window.GLOBEXA_MODULES)) {
    window.GLOBEXA_MODULES = [];
  }

  window.GLOBEXA_MODULES.push((GX) => {
    const supabase = GX.supabase;

    if (!supabase) {
      console.warn("GLOBEXA Notifications : Supabase indisponible.");
      return;
    }

    if (window.GLOBEXA_NOTIFICATIONS_INITIALIZED) {
      return;
    }

    window.GLOBEXA_NOTIFICATIONS_INITIALIZED = true;

    let notifications = [];
    let channel = null;
    let panelOpen = false;
    let loading = false;

    const styles = `
      <style id="globexaNotificationStyles">
        .gx-notification-area {
          position: relative;
          display: inline-flex;
          align-items: center;
        }

        .gx-notification-button {
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          border: 1px solid #dbe3ec;
          background: white;
          color: #092746;
          padding: 9px 12px;
          border-radius: 8px;
          font-weight: 700;
          cursor: pointer;
        }

        .gx-notification-button:hover {
          background: #f1f5f9;
        }

        .gx-notification-count {
          display: none;
          align-items: center;
          justify-content: center;
          min-width: 19px;
          height: 19px;
          padding: 0 5px;
          border-radius: 20px;
          background: #f28c28;
          color: white;
          font-size: 11px;
          font-weight: 800;
        }

        .gx-notification-panel {
          position: absolute;
          top: calc(100% + 12px);
          right: 0;
          z-index: 9999;
          width: min(390px, calc(100vw - 24px));
          max-height: 75vh;
          overflow-y: auto;
          background: white;
          border: 1px solid #dbe3ec;
          border-radius: 12px;
          box-shadow: 0 12px 35px rgba(9,39,70,.18);
          display: none;
        }

        .gx-notification-panel.open {
          display: block;
        }

        .gx-notification-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          padding: 15px;
          border-bottom: 1px solid #e2e8f0;
        }

        .gx-notification-header h3 {
          margin: 0;
          color: #092746;
          font-size: 16px;
        }

        .gx-notification-actions {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .gx-notification-actions button {
          border: 0;
          background: transparent;
          color: #1d4ed8;
          cursor: pointer;
          font-size: 12px;
          font-weight: 700;
        }

        .gx-notification-item {
          display: block;
          width: 100%;
          text-align: left;
          padding: 13px 15px;
          border: 0;
          border-bottom: 1px solid #edf2f7;
          background: white;
          cursor: pointer;
          color: #334155;
        }

        .gx-notification-item:hover {
          background: #f8fafc;
        }

        .gx-notification-item.unread {
          background: #fff7ed;
          border-left: 4px solid #f28c28;
        }

        .gx-notification-item strong {
          display: block;
          color: #092746;
          margin-bottom: 5px;
        }

        .gx-notification-body {
          font-size: 13px;
          line-height: 1.5;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }

        .gx-notification-date {
          display: block;
          margin-top: 7px;
          color: #64748b;
          font-size: 11px;
        }

        .gx-notification-empty,
        .gx-notification-error {
          padding: 22px 15px;
          text-align: center;
          color: #64748b;
          font-size: 13px;
        }

        .gx-notification-error {
          color: #b91c1c;
        }

        @media (max-width: 600px) {
          .gx-notification-panel {
            position: fixed;
            top: 75px;
            right: 10px;
            width: calc(100vw - 20px);
            max-height: 75vh;
          }

          .gx-notification-button .gx-notification-label {
            display: none;
          }
        }
      </style>
    `;

    function currentUser() {
      return GX.user || null;
    }

    function escapeHTML(value) {
      return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      })[char]);
    }

    function formatDate(value) {
      if (!value) return "";

      const date = new Date(value);

      if (Number.isNaN(date.getTime())) return "";

      return date.toLocaleString("fr-FR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    }

    function safeTargetUrl(value) {
      if (!value) return null;

      const url = String(value).trim();

      if (url.startsWith("#")) {
        return url;
      }

      try {
        const parsed = new URL(url, window.location.origin);

        if (
          parsed.protocol === "https:" &&
          parsed.origin === window.location.origin
        ) {
          return parsed.pathname + parsed.search + parsed.hash;
        }

        return null;
      } catch (_) {
        return null;
      }
    }

    function unreadCount() {
      return notifications.filter(item => !item.read_at).length;
    }

    function injectStyles() {
      if (document.getElementById("globexaNotificationStyles")) {
        return;
      }

      document.head.insertAdjacentHTML("beforeend", styles);
    }

    function createInterface() {
      const headerActions = document.querySelector(".header-actions");

      if (!headerActions) {
        console.warn(
          "GLOBEXA Notifications : emplacement de l'en-tête introuvable."
        );
        return false;
      }

      if (document.getElementById("gxNotificationArea")) {
        return true;
      }

      const wrapper = document.createElement("div");

      wrapper.id = "gxNotificationArea";
      wrapper.className = "gx-notification-area";

      wrapper.innerHTML = `
        <button
          type="button"
          id="gxNotificationButton"
          class="gx-notification-button"
          aria-expanded="false"
          aria-controls="gxNotificationPanel"
          aria-label="Ouvrir les notifications"
        >
          <span aria-hidden="true">🔔</span>
          <span class="gx-notification-label">Notifications</span>
          <span
            id="gxNotificationCount"
            class="gx-notification-count"
          >0</span>
        </button>

        <div
          id="gxNotificationPanel"
          class="gx-notification-panel"
          aria-label="Centre de notifications"
        >
          <div class="gx-notification-header">
            <h3>Mes notifications</h3>

            <div class="gx-notification-actions">
              <button
                type="button"
                id="gxNotificationRefresh"
              >
                Actualiser
              </button>

              <button
                type="button"
                id="gxNotificationMarkAll"
              >
                Tout lire
              </button>
            </div>
          </div>

          <div id="gxNotificationList">
            <div class="gx-notification-empty">
              Chargement...
            </div>
          </div>
        </div>
      `;

      headerActions.prepend(wrapper);

      return true;
    }

    function updateCounter() {
      const badge = document.getElementById(
        "gxNotificationCount"
      );

      if (!badge) return;

      const count = unreadCount();

      badge.textContent = count > 99 ? "99+" : String(count);
      badge.style.display = count > 0 ? "inline-flex" : "none";
    }

    function renderNotifications() {
      const list = document.getElementById(
        "gxNotificationList"
      );

      if (!list) return;

      if (!currentUser()) {
        list.innerHTML = `
          <div class="gx-notification-empty">
            Connectez-vous pour consulter vos notifications.
          </div>
        `;
        updateCounter();
        return;
      }

      if (!notifications.length) {
        list.innerHTML = `
          <div class="gx-notification-empty">
            <div style="font-size:28px;margin-bottom:8px">🔔</div>
            Vous n'avez aucune notification pour le moment.
          </div>
        `;

        updateCounter();
        return;
      }

      list.innerHTML = notifications.map(item => `
        <button
          type="button"
          class="gx-notification-item ${item.read_at ? "" : "unread"}"
          data-notification-id="${escapeHTML(item.id)}"
        >
          <strong>${escapeHTML(item.title)}</strong>

          ${
            item.body
              ? `
                <span class="gx-notification-body">
                  ${escapeHTML(item.body)}
                </span>
              `
              : ""
          }

          <span class="gx-notification-date">
            ${escapeHTML(formatDate(item.created_at))}
            ${item.read_at ? " · Lue" : " · Non lue"}
          </span>
        </button>
      `).join("");

      updateCounter();
    }

    function showError(error) {
      console.error("GLOBEXA Notifications :", error);

      const list = document.getElementById(
        "gxNotificationList"
      );

      if (!list) return;

      list.innerHTML = `
        <div class="gx-notification-error">
          Impossible de charger les notifications.
          <br>
          Vérifiez votre connexion puis réessayez.
        </div>
      `;
    }

    async function loadNotifications() {
      if (loading) return;

      const account = currentUser();

      if (!account?.id) {
        notifications = [];
        renderNotifications();
        return;
      }

      loading = true;

      const list = document.getElementById(
        "gxNotificationList"
      );

      if (list) {
        list.innerHTML = `
          <div class="gx-notification-empty">
            Chargement des notifications...
          </div>
        `;
      }

      try {
        const result = await supabase
          .from("notifications")
          .select(`
            id,
            user_id,
            title,
            body,
            notification_type,
            target_url,
            read_at,
            created_at
          `)
          .eq("user_id", account.id)
          .order("created_at", { ascending: false })
          .limit(50);

        if (result.error) throw result.error;

        notifications = result.data || [];

        renderNotifications();

      } catch (error) {
        showError(error);

      } finally {
        loading = false;
      }
    }

    async function markAsRead(notificationId) {
      const account = currentUser();

      if (!account?.id) {
        throw new Error("Connectez-vous pour continuer.");
      }

      const item = notifications.find(
        notification => notification.id === notificationId
      );

      if (!item || item.read_at) return;

      const readAt = new Date().toISOString();

      const result = await supabase
        .from("notifications")
        .update({ read_at: readAt })
        .eq("id", notificationId)
        .eq("user_id", account.id)
        .is("read_at", null);

      if (result.error) throw result.error;

      item.read_at = readAt;

      renderNotifications();
    }

    async function markAllAsRead() {
      const account = currentUser();

      if (!account?.id) {
        throw new Error("Connectez-vous pour continuer.");
      }

      const unread = notifications.filter(item => !item.read_at);

      if (!unread.length) return;

      const readAt = new Date().toISOString();

      const result = await supabase
        .from("notifications")
        .update({ read_at: readAt })
        .eq("user_id", account.id)
        .is("read_at", null);

      if (result.error) throw result.error;

      notifications = notifications.map(item => ({
        ...item,
        read_at: item.read_at || readAt
      }));

      renderNotifications();
    }

    function openPanel() {
      const panel = document.getElementById(
        "gxNotificationPanel"
      );

      const button = document.getElementById(
        "gxNotificationButton"
      );

      if (!panel || !button) return;

      panelOpen = true;
      panel.classList.add("open");
      button.setAttribute("aria-expanded", "true");

      loadNotifications();
    }

    function closePanel() {
      const panel = document.getElementById(
        "gxNotificationPanel"
      );

      const button = document.getElementById(
        "gxNotificationButton"
      );

      if (!panel || !button) return;

      panelOpen = false;
      panel.classList.remove("open");
      button.setAttribute("aria-expanded", "false");
    }

    function togglePanel() {
      if (panelOpen) {
        closePanel();
      } else {
        openPanel();
      }
    }

    function bindEvents() {
      const button = document.getElementById(
        "gxNotificationButton"
      );

      const refresh = document.getElementById(
        "gxNotificationRefresh"
      );

      const markAll = document.getElementById(
        "gxNotificationMarkAll"
      );

      const list = document.getElementById(
        "gxNotificationList"
      );

      button?.addEventListener("click", togglePanel);

      refresh?.addEventListener("click", loadNotifications);

      markAll?.addEventListener("click", async () => {
        markAll.disabled = true;

        try {
          await markAllAsRead();
        } catch (error) {
          console.error(error);
          window.alert(
            error.message || "Impossible de marquer les notifications."
          );
        } finally {
          markAll.disabled = false;
        }
      });

      list?.addEventListener("click", async event => {
        const itemButton = event.target.closest(
          "[data-notification-id]"
        );

        if (!itemButton) return;

        const notificationId =
          itemButton.dataset.notificationId;

        const item = notifications.find(
          notification => notification.id === notificationId
        );

        if (!item) return;

        try {
          await markAsRead(notificationId);

          const target = safeTargetUrl(item.target_url);

          if (target) {
            closePanel();
            window.location.assign(target);
          }

        } catch (error) {
          console.error(error);
          window.alert(
            error.message || "Impossible d'ouvrir cette notification."
          );
        }
      });

      document.addEventListener("click", event => {
        const area = document.getElementById(
          "gxNotificationArea"
        );

        if (
          panelOpen &&
          area &&
          !area.contains(event.target)
        ) {
          closePanel();
        }
      });

      document.addEventListener("keydown", event => {
        if (event.key === "Escape" && panelOpen) {
          closePanel();
        }
      });
    }

    function stopRealtime() {
      if (!channel) return;

      supabase.removeChannel(channel);
      channel = null;
    }

    function startRealtime() {
      stopRealtime();

      const account = currentUser();

      if (!account?.id) return;

      channel = supabase
        .channel("globexa-notifications-" + account.id)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: "user_id=eq." + account.id
          },
          () => {
            loadNotifications();
          }
        )
        .subscribe(status => {
          if (status === "CHANNEL_ERROR") {
            console.warn(
              "GLOBEXA Notifications : Realtime indisponible."
            );
          }
        });
    }

    function refreshAuthentication() {
      if (currentUser()?.id) {
        loadNotifications();
        startRealtime();
      } else {
        notifications = [];
        stopRealtime();
        renderNotifications();
        closePanel();
      }
    }

    function initialize() {
      injectStyles();

      if (!createInterface()) return;

      bindEvents();
      renderNotifications();
      refreshAuthentication();

      window.GLOBEXA_REFRESH_NOTIFICATIONS =
        refreshAuthentication;

      console.info(
        "GLOBEXA : centre de notifications initialisé."
      );
    }

    supabase.auth.onAuthStateChange(() => {
      window.setTimeout(refreshAuthentication, 0);
    });

    initialize();
  });
})();
