
/* ==========================================================
   GLOBEXA — CODE 8 : ADMINISTRATION
   Fichier : admin.js

   Utilise exclusivement :
   - Le client Supabase partagé : GX.supabase
   - Le rôle administrateur vérifié par app.js
   - Le RPC sécurisé de validation des fournisseurs

   Aucune suppression de compte ou de donnée.
   ========================================================== */

(() => {
  "use strict";

  if (!Array.isArray(window.GLOBEXA_MODULES)) {
    window.GLOBEXA_MODULES = [];
  }

  window.GLOBEXA_MODULES.push(function (GX) {
    const supabase = GX.supabase;
    const root = document.getElementById("adminDashboard");

    if (!supabase || !root) {
      console.warn("GLOBEXA Admin : client ou espace introuvable.");
      return;
    }

    if (root.dataset.globexaAdminReady === "true") return;
    root.dataset.globexaAdminReady = "true";

    let loading = false;
    let initialized = false;

    const escapeHTML = (value) =>
      String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      })[character]);

    const dateFormat = (value) => {
      if (!value) return "Non renseignée";

      const date = new Date(value);

      return Number.isNaN(date.getTime())
        ? "Non renseignée"
        : date.toLocaleString("fr-FR");
    };

    const moneyFormat = (amount, currency = "USD") => {
      const value = Number(amount || 0);
      const code = String(currency || "USD").toUpperCase();

      try {
        return new Intl.NumberFormat("fr-FR", {
          style: "currency",
          currency: code
        }).format(value);
      } catch (_) {
        return value.toFixed(2) + " " + code;
      }
    };

    function message(text, type = "info") {
      const element = document.getElementById("adminMessage");

      if (!element) {
        if (typeof GX.toast === "function") GX.toast(text, type);
        return;
      }

      element.textContent = text;
      element.hidden = false;
      element.className = "message " + type;
    }

    function isAdmin() {
      return Boolean(
        GX.isAdmin ||
        GX.user?.isAdmin ||
        GX.user?.roles?.includes("admin")
      );
    }

    function showAccessDenied() {
      root.innerHTML = `
        <div class="panel">
          <h3>Administration sécurisée</h3>
          <p>
            Cette partie est réservée aux administrateurs
            autorisés de GLOBEXA.
          </p>
          <p>
            Connecte-toi avec un compte administrateur
            pour accéder au tableau de bord.
          </p>
        </div>
      `;
    }

    function renderLoading() {
      root.innerHTML = `
        <div class="panel">
          <p class="loading-text">
            Chargement du tableau de bord GLOBEXA...
          </p>
        </div>
      `;
    }

    function renderError(error) {
      root.innerHTML = `
        <div class="panel">
          <h3>Chargement impossible</h3>
          <p class="message error">
            ${escapeHTML(error?.message || "Une erreur est survenue.")}
          </p>
          <button type="button" data-admin-refresh>
            Réessayer
          </button>
        </div>
      `;
    }

    async function safeQuery(query) {
      const result = await query;

      if (result.error) throw result.error;

      return result.data || [];
    }

    async function loadApplications() {
      return safeQuery(
        supabase
          .from("supplier_applications")
          .select(`
            id,
            user_id,
            business_name,
            country,
            business_type,
            description,
            contact_email,
            contact_phone,
            status,
            rejection_reason,
            created_at
          `)
          .order("created_at", { ascending: false })
          .limit(100)
      );
    }

    async function loadProducts() {
      return safeQuery(
        supabase
          .from("products")
          .select(`
            id,
            store_id,
            seller_id,
            name,
            description,
            price,
            currency,
            stock_quantity,
            status,
            is_active,
            created_at
          `)
          .order("created_at", { ascending: false })
          .limit(100)
      );
    }

    async function loadStores() {
      return safeQuery(
        supabase
          .from("stores")
          .select(`
            id,
            owner_id,
            name,
            country,
            description,
            status,
            created_at
          `)
          .order("created_at", { ascending: false })
          .limit(100)
      );
    }

    async function loadOrders() {
      return safeQuery(
        supabase
          .from("orders")
          .select(`
            id,
            order_number,
            buyer_id,
            seller_id,
            status,
            payment_status,
            subtotal,
            total_amount,
            currency,
            commission_rate,
            commission_amount,
            created_at
          `)
          .order("created_at", { ascending: false })
          .limit(100)
      );
    }

    async function loadProfiles() {
      return safeQuery(
        supabase
          .from("profiles")
          .select(`
            id,
            full_name,
            country,
            account_status,
            created_at
          `)
          .order("created_at", { ascending: false })
          .limit(100)
      );
    }

    async function loadRoles() {
      return safeQuery(
        supabase
          .from("user_roles")
          .select("user_id, role, is_active, created_at")
          .order("created_at", { ascending: false })
          .limit(200)
      );
    }

    function renderStatistics(data) {
      const applicationsPending = data.applications.filter(
        item => item.status === "pending"
      ).length;

      const activeProducts = data.products.filter(
        item => item.is_active === true
      ).length;

      const totalCommission = data.orders.reduce(
        (sum, order) => sum + Number(order.commission_amount || 0),
        0
      );

      return `
        <div class="dashboard-grid">
          <article class="admin-card">
            <h3>Utilisateurs</h3>
            <strong>${data.profiles.length}</strong>
            <p>Profils consultables</p>
          </article>

          <article class="admin-card">
            <h3>Demandes fournisseurs</h3>
            <strong>${applicationsPending}</strong>
            <p>En attente de validation</p>
          </article>

          <article class="admin-card">
            <h3>Produits actifs</h3>
            <strong>${activeProducts}</strong>
            <p>Produits enregistrés : ${data.products.length}</p>
          </article>

          <article class="admin-card">
            <h3>Commandes</h3>
            <strong>${data.orders.length}</strong>
            <p>Commandes consultables</p>
          </article>

          <article class="admin-card">
            <h3>Boutiques</h3>
            <strong>${data.stores.length}</strong>
            <p>Boutiques enregistrées</p>
          </article>

          <article class="admin-card">
            <h3>Commissions enregistrées</h3>
            <strong>${moneyFormat(totalCommission, "USD")}</strong>
            <p>
              Somme indicative des commissions des commandes
              chargées. Les devises peuvent être différentes.
            </p>
          </article>
        </div>
      `;
    }

    function renderApplications(rows) {
      if (!rows.length) {
        return "<p>Aucune demande fournisseur enregistrée.</p>";
      }

      return rows.map(item => {
        const pending = item.status === "pending";

        return `
          <article class="admin-card">
            <h4>${escapeHTML(item.business_name)}</h4>

            <p>
              <strong>Pays :</strong>
              ${escapeHTML(item.country || "Non renseigné")}
            </p>

            <p>
              <strong>Type d'activité :</strong>
              ${escapeHTML(item.business_type || "Non renseigné")}
            </p>

            <p>
              <strong>Description :</strong>
              ${escapeHTML(item.description || "Non renseignée")}
            </p>

            <p>
              <strong>E-mail :</strong>
              ${escapeHTML(item.contact_email || "Non renseigné")}
            </p>

            <p>
              <strong>Téléphone :</strong>
              ${escapeHTML(item.contact_phone || "Non renseigné")}
            </p>

            <p>
              <strong>Compte :</strong>
              ${escapeHTML(item.user_id)}
            </p>

            <p>
              <strong>Statut :</strong>
              ${escapeHTML(item.status)}
            </p>

            <p>
              <strong>Date :</strong>
              ${escapeHTML(dateFormat(item.created_at))}
            </p>

            ${
              item.rejection_reason
                ? `<p><strong>Motif :</strong> ${escapeHTML(item.rejection_reason)}</p>`
                : ""
            }

            ${
              pending
                ? `
                  <div class="admin-actions">
                    <button
                      type="button"
                      data-admin-review="approve"
                      data-id="${escapeHTML(item.id)}">
                      Approuver le fournisseur
                    </button>

                    <button
                      type="button"
                      class="secondary-button"
                      data-admin-review="reject"
                      data-id="${escapeHTML(item.id)}">
                      Refuser la demande
                    </button>
                  </div>
                `
                : ""
            }
          </article>
        `;
      }).join("");
    }

    function renderProducts(rows) {
      if (!rows.length) return "<p>Aucun produit enregistré.</p>";

      return rows.map(product => `
        <article class="admin-card">
          <h4>${escapeHTML(product.name)}</h4>

          <p>
            Prix :
            ${escapeHTML(moneyFormat(product.price, product.currency))}
          </p>

          <p>
            Stock :
            ${escapeHTML(product.stock_quantity)}
          </p>

          <p>
            Statut :
            ${escapeHTML(product.status)}
          </p>

          <p>
            Actif :
            ${product.is_active ? "Oui" : "Non"}
          </p>

          <p>
            Fournisseur :
            ${escapeHTML(product.seller_id)}
          </p>

          <p>
            Date :
            ${escapeHTML(dateFormat(product.created_at))}
          </p>
        </article>
      `).join("");
    }

    function renderStores(rows) {
      if (!rows.length) return "<p>Aucune boutique enregistrée.</p>";

      return rows.map(store => `
        <article class="admin-card">
          <h4>${escapeHTML(store.name)}</h4>
          <p>Pays : ${escapeHTML(store.country || "Non renseigné")}</p>
          <p>Statut : ${escapeHTML(store.status)}</p>
          <p>Propriétaire : ${escapeHTML(store.owner_id)}</p>
          <p>${escapeHTML(store.description || "")}</p>
        </article>
      `).join("");
    }

    function renderOrders(rows) {
      if (!rows.length) return "<p>Aucune commande enregistrée.</p>";

      return rows.map(order => `
        <article class="admin-card">
          <h4>
            Commande ${escapeHTML(order.order_number || order.id)}
          </h4>

          <p>
            Total :
            ${escapeHTML(moneyFormat(order.total_amount, order.currency))}
          </p>

          <p>
            Statut : ${escapeHTML(order.status)}
          </p>

          <p>
            Paiement : ${escapeHTML(order.payment_status)}
          </p>

          <p>
            Commission :
            ${escapeHTML(moneyFormat(order.commission_amount, order.currency))}
          </p>

          <p>
            Acheteur : ${escapeHTML(order.buyer_id)}
          </p>

          <p>
            Fournisseur : ${escapeHTML(order.seller_id)}
          </p>

          <p>
            Date : ${escapeHTML(dateFormat(order.created_at))}
          </p>
        </article>
      `).join("");
    }

    function renderUsers(profiles, roles) {
      if (!profiles.length) return "<p>Aucun profil consultable.</p>";

      const rolesByUser = new Map();

      roles.forEach(item => {
        if (!rolesByUser.has(item.user_id)) {
          rolesByUser.set(item.user_id, []);
        }

        if (item.is_active) {
          rolesByUser.get(item.user_id).push(item.role);
        }
      });

      return profiles.map(profile => {
        const userRoles = rolesByUser.get(profile.id) || [];

        return `
          <article class="admin-card">
            <h4>${escapeHTML(profile.full_name || "Utilisateur GLOBEXA")}</h4>

            <p>ID : ${escapeHTML(profile.id)}</p>

            <p>Pays : ${escapeHTML(profile.country || "Non renseigné")}</p>

            <p>
              Rôles :
              ${escapeHTML(userRoles.join(", ") || "buyer")}
            </p>

            <p>
              Compte :
              ${escapeHTML(profile.account_status || "Non renseigné")}
            </p>

            <p>
              Inscription :
              ${escapeHTML(dateFormat(profile.created_at))}
            </p>
          </article>
        `;
      }).join("");
    }

    function renderDashboard(data) {
      root.innerHTML = `
        <div class="panel">
          <div class="section-heading">
            <div>
              <h3>Tableau de bord administrateur</h3>
              <p>
                Connecté comme :
                ${escapeHTML(GX.user?.email || "Administrateur")}
              </p>
            </div>

            <button type="button" data-admin-refresh>
              Actualiser
            </button>
          </div>

          <p id="adminMessage" class="message" hidden></p>

          ${renderStatistics(data)}
        </div>

        <div class="panel">
          <h3>Demandes fournisseurs</h3>
          <p>
            Vérifie les informations avant d'approuver
            une nouvelle entreprise.
          </p>
          <div id="adminApplications">
            ${renderApplications(data.applications)}
          </div>
        </div>

        <div class="panel">
          <h3>Produits</h3>
          <div id="adminProducts">
            ${renderProducts(data.products)}
          </div>
        </div>

        <div class="panel">
          <h3>Boutiques</h3>
          <div id="adminStores">
            ${renderStores(data.stores)}
          </div>
        </div>

        <div class="panel">
          <h3>Commandes</h3>
          <div id="adminOrders">
            ${renderOrders(data.orders)}
          </div>
        </div>

        <div class="panel">
          <h3>Utilisateurs et rôles</h3>
          <p>
            Consultation des profils et des rôles actifs.
            Aucun compte ni rôle administrateur n'est modifié ici.
          </p>
          <div id="adminUsers">
            ${renderUsers(data.profiles, data.roles)}
          </div>
        </div>

        <div class="panel">
          <p class="muted">
            Les paiements, retraits de commissions et paramètres
            financiers seront gérés dans le module Finances.
          </p>
        </div>
      `;
    }

    async function loadDashboard() {
      if (loading) return;

      if (!isAdmin()) {
        showAccessDenied();
        return;
      }

      loading = true;
      renderLoading();

      try {
        const results = await Promise.allSettled([
          loadApplications(),
          loadProducts(),
          loadStores(),
          loadOrders(),
          loadProfiles(),
          loadRoles()
        ]);

        const names = [
          "Demandes fournisseurs",
          "Produits",
          "Boutiques",
          "Commandes",
          "Profils",
          "Rôles"
        ];

        const failed = results
          .map((result, index) => ({
            result,
            name: names[index]
          }))
          .filter(item => item.result.status === "rejected");

        if (failed.length) {
          console.error(
            "GLOBEXA Admin : certaines données n'ont pas pu être chargées.",
            failed
          );
        }

        const data = {
          applications: results[0].status === "fulfilled"
            ? results[0].value : [],
          products: results[1].status === "fulfilled"
            ? results[1].value : [],
          stores: results[2].status === "fulfilled"
            ? results[2].value : [],
          orders: results[3].status === "fulfilled"
            ? results[3].value : [],
          profiles: results[4].status === "fulfilled"
            ? results[4].value : [],
          roles: results[5].status === "fulfilled"
            ? results[5].value : []
        };

        renderDashboard(data);

        if (failed.length) {
          message(
            "Certaines rubriques n'ont pas pu être chargées : " +
            failed.map(item => item.name).join(", ") +
            ". Vérifie les autorisations Supabase.",
            "error"
          );
        }

      } catch (error) {
        console.error("GLOBEXA Admin :", error);
        renderError(error);
      } finally {
        loading = false;
      }
    }

    async function reviewApplication(applicationId, decision) {
      if (!isAdmin()) {
        showAccessDenied();
        return;
      }

      if (!applicationId) return;

      const approve = decision === "approve";

      let rejectionReason = null;

      if (!approve) {
        rejectionReason = window.prompt(
          "Indique le motif du refus de cette candidature :"
        );

        if (
          rejectionReason === null ||
          rejectionReason.trim().length < 5
        ) {
          message(
            "Le motif du refus doit contenir au moins 5 caractères.",
            "error"
          );
          return;
        }
      }

      const confirmation = window.confirm(
        approve
          ? "Confirmer l'approbation de cette demande fournisseur ?"
          : "Confirmer le refus de cette demande fournisseur ?"
      );

      if (!confirmation) return;

      const buttons = root.querySelectorAll(
        `[data-id="${CSS.escape(applicationId)}"]`
      );

      buttons.forEach(button => {
        button.disabled = true;
      });

      try {
        const { data, error } = await supabase.rpc(
          "globexa_review_supplier_application",
          {
            p_application_id: applicationId,
            p_approve: approve,
            p_rejection_reason: rejectionReason
          }
        );

        if (error) throw error;

        message(
          approve
            ? "Demande approuvée. Le rôle fournisseur a été traité par Supabase."
            : "Demande refusée. Le motif a été transmis à Supabase.",
          "success"
        );

        await loadDashboard();

      } catch (error) {
        console.error("GLOBEXA validation fournisseur :", error);

        message(
          error.message ||
          "Impossible de traiter cette demande.",
          "error"
        );

        buttons.forEach(button => {
          button.disabled = false;
        });
      }
    }

    root.addEventListener("click", async event => {
      const refreshButton = event.target.closest(
        "[data-admin-refresh]"
      );

      if (refreshButton) {
        await loadDashboard();
        return;
      }

      const reviewButton = event.target.closest(
        "[data-admin-review]"
      );

      if (reviewButton) {
        await reviewApplication(
          reviewButton.dataset.id,
          reviewButton.dataset.adminReview
        );
      }
    });

    async function init() {
      if (!isAdmin()) {
        showAccessDenied();
        return;
      }

      await loadDashboard();
      initialized = true;
    }

    GX.admin = {
      init,
      reload: loadDashboard
    };

    init();

    supabase.auth.onAuthStateChange(() => {
      window.setTimeout(() => {
        if (isAdmin()) {
          loadDashboard();
        } else {
          showAccessDenied();
        }
      }, 0);
    });

    console.info("GLOBEXA Admin : module initialisé.");
  });
})();
