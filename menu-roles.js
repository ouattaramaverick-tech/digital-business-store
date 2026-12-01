
/* =====================================================
   GLOBEXA — CODE 15
   MENU INTELLIGENT PAR RÔLE
   Compatible avec app.js actuel
   ===================================================== */

(function () {
  "use strict";

  const MENU_ID = "mainNavigation";

  function getAccount() {
    return window.GLOBEXA?.user || null;
  }

  function updateMenu() {
    const menu = document.getElementById(MENU_ID);
    if (!menu) return;

    const account = getAccount();
    const roles = Array.isArray(account?.roles)
      ? account.roles
      : [];

    const connected = Boolean(account);

    const admin = Boolean(
      account?.isAdmin ||
      window.GLOBEXA?.isAdmin ||
      roles.includes("admin")
    );

    const supplier = roles.includes("supplier") || admin;

    menu.querySelectorAll("[data-menu-access]").forEach(link => {
      const access = link.dataset.menuAccess;

      let visible = false;

      if (access === "public") {
        visible = true;
      }

      if (access === "authenticated") {
        visible = connected;
      }

      if (access === "supplier") {
        visible = connected && supplier;
      }

      if (access === "admin") {
        visible = connected && admin;
      }

      link.hidden = !visible;
    });
  }

  function installMenu() {
    const menu = document.getElementById(MENU_ID);
    if (!menu) return;

    updateMenu();

    const accountRole = document.getElementById("accountRole");
    const loggedIn = document.getElementById("loggedIn");
    const loggedOut = document.getElementById("loggedOut");

    const observer = new MutationObserver(updateMenu);

    [accountRole, loggedIn, loggedOut].forEach(element => {
      if (element) {
        observer.observe(element, {
          attributes: true,
          childList: true,
          characterData: true,
          subtree: true,
          attributeFilter: ["hidden"]
        });
      }
    });

    window.addEventListener("globexa:roles-updated", updateMenu);
    window.addEventListener("hashchange", updateMenu);

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) updateMenu();
    });

    window.GLOBEXA_UPDATE_MENU = updateMenu;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", installMenu, {
      once: true
    });
  } else {
    installMenu();
  }
})();
