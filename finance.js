
/* ==========================================================
   GLOBEXA — CODE 9 : FINANCES ET YIRIWAPAY
   Fichier : finance.js
   ========================================================== */

(() => {
  "use strict";

  window.GLOBEXA_MODULES = window.GLOBEXA_MODULES || [];

  window.GLOBEXA_MODULES.push(function (GX) {
    const supabase = GX.supabase;
    const container = document.getElementById("financeList");

    if (!supabase || !container) {
      console.warn("GLOBEXA Finances : espace indisponible.");
      return;
    }

    if (container.dataset.globexaFinanceReady === "true") return;
    container.dataset.globexaFinanceReady = "true";

    const SUPPLIER_METHODS = {
      visa_mastercard: "Visa / Mastercard",
      paypal: "PayPal",
      alipay: "Alipay",
      bank_transfer: "Virement bancaire"
    };

    const ADMIN_METHODS = {
      ...SUPPLIER_METHODS,
      wave: "Wave",
      mobile_money: "Mobile Money"
    };

    const WITHDRAWAL_METHODS = {
      yiriwa_pay: "Yiriwa Pay",
      wave: "Wave",
      mobile_money: "Mobile Money",
      bank_transfer: "Virement bancaire"
    };

    let loading = false;

    function escapeHTML(value) {
      return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      })[char]);
    }

    function money(amount, currency) {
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
    }

    function date(value) {
      if (!value) return "Non renseignée";

      const parsed = new Date(value);

      return Number.isNaN(parsed.getTime())
        ? "Non renseignée"
        : parsed.toLocaleString("fr-FR");
    }

    function isAdmin() {
      return GX.isAdmin === true ||
        GX.user?.isAdmin === true ||
        GX.user?.roles?.includes("admin") === true;
    }

    function isSupplier() {
      return isAdmin() ||
        GX.user?.roles?.includes("supplier") === true;
    }

    function currentUser() {
      return GX.user || null;
    }

    function showMessage(target, message, type = "info") {
      const element = typeof target === "string"
        ? document.getElementById(target)
        : target;

      if (!element) return;

      element.textContent = message;
      element.hidden = false;
      element.className = "message " + type;
    }

    function errorPanel(error) {
      container.innerHTML = `
        <div class="panel">
          <h3>Finances indisponibles</h3>
          <p class="message error">
            ${escapeHTML(error?.message || "Une erreur est survenue.")}
          </p>
          <button type="button" data-finance-refresh>
            Réessayer
          </button>
        </div>
      `;
    }

    function calculateBalances(commissions, withdrawals) {
      const balances = {};

      function ensureCurrency(currency) {
        const code = String(currency || "USD").toUpperCase();

        if (!balances[code]) {
          balances[code] = {
            earned: 0,
            available: 0,
            pending: 0,
            withdrawn: 0
          };
        }

        return balances[code];
      }

      commissions.forEach(item => {
        const balance = ensureCurrency(item.currency);
        const amount = Number(item.commission_amount || 0);

        if (item.status === "available") {
          balance.available += amount;
          balance.earned += amount;
        } else if (item.status === "pending") {
          balance.pending += amount;
          balance.earned += amount;
        } else if (item.status === "withdrawn") {
          balance.withdrawn += amount;
          balance.earned += amount;
        }
      });

      withdrawals.forEach(item => {
        const balance = ensureCurrency(item.currency);
        const amount = Number(item.amount || 0);

        if (
          item.status === "requested" ||
          item.status === "processing" ||
          item.status === "completed"
        ) {
          balance.available -= amount;
        }

        if (item.status === "completed") {
          balance.withdrawn += amount;
        }
      });

      Object.values(balances).forEach(item => {
        item.available = Math.max(0, item.available);
      });

      return balances;
    }

    function renderBalances(balances) {
      const currencies = Object.keys(balances);

      if (!currencies.length) {
        return "<p>Aucune commission disponible pour le moment.</p>";
      }

      return `
        <div class="dashboard-grid">
          ${currencies.map(currency => {
            const item = balances[currency];

            return `
              <article class="admin-card">
                <h3>${escapeHTML(currency)}</h3>
                <p>
                  Commissions enregistrées :
                  <strong>${money(item.earned, currency)}</strong>
                </p>
                <p>En attente : ${money(item.pending, currency)}</p>
                <p>
                  Solde disponible estimé :
                  <strong>${money(item.available, currency)}</strong>
                </p>
                <p>Déjà retiré : ${money(item.withdrawn, currency)}</p>
              </article>
            `;
          }).join("")}
        </div>
        <p class="muted">
          Le montant définitif est toujours vérifié par Supabase
          au moment de la demande.
        </p>
      `;
    }

    function renderCommissions(rows) {
      if (!rows.length) {
        return "<p>Aucune commission enregistrée.</p>";
      }

      return `
        <div style="overflow-x:auto">
          <table>
            <thead>
              <tr>
                <th>Commande</th>
                <th>Vente</th>
                <th>Taux</th>
                <th>Commission</th>
                <th>Statut</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(item => `
                <tr>
                  <td>${escapeHTML(item.order_id)}</td>
                  <td>${money(item.gross_amount, item.currency)}</td>
                  <td>${(Number(item.rate || 0) * 100).toFixed(2)} %</td>
                  <td>
                    <strong>
                      ${money(item.commission_amount, item.currency)}
                    </strong>
                  </td>
                  <td>${escapeHTML(item.status)}</td>
                  <td>${escapeHTML(date(item.created_at))}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
    }

    function renderMethods(rows, admin) {
      if (!rows.length) {
        return "<p>Aucun moyen de paiement enregistré.</p>";
      }

      const labels = admin ? ADMIN_METHODS : SUPPLIER_METHODS;

      return rows.map(item => `
        <article class="admin-card">
          <h4>
            ${escapeHTML(labels[item.provider] || item.provider)}
          </h4>
          <p>Nom : ${escapeHTML(item.display_name)}</p>
          <p>
            Informations :
            ${escapeHTML(item.public_instructions || "Aucune")}
          </p>
          <p>Statut : ${item.is_active ? "Actif" : "Désactivé"}</p>
          <button
            type="button"
            data-finance-method-toggle="${escapeHTML(item.id)}"
            data-active="${item.is_active ? "true" : "false"}">
            ${item.is_active ? "Désactiver" : "Activer"}
          </button>
        </article>
      `).join("");
    }

    function renderMethodForm(admin) {
      const methods = admin ? ADMIN_METHODS : SUPPLIER_METHODS;

      return `
        <form id="financeMethodForm" class="admin-card">
          <h3>Ajouter un moyen de paiement</h3>

          <label for="financeProvider">Type de moyen</label>
          <select id="financeProvider" name="provider" required>
            <option value="">Choisir</option>
            ${Object.entries(methods).map(([key, label]) => `
              <option value="${escapeHTML(key)}">
                ${escapeHTML(label)}
              </option>
            `).join("")}
          </select>

          <label for="financeDisplayName">Nom du moyen</label>
          <input
            id="financeDisplayName"
            name="display_name"
            required
            minlength="2"
            maxlength="100"
            placeholder="Exemple : Compte professionnel">

          <label for="financeInstructions">
            Informations publiques
          </label>
          <textarea
            id="financeInstructions"
            name="public_instructions"
            maxlength="1000"
            rows="3"
            placeholder="Instructions destinées aux utilisateurs">
          </textarea>

          <button type="submit">Enregistrer le moyen</button>
          <p id="financeMethodMessage" class="message" hidden></p>
        </form>
      `;
    }

    function renderWithdrawals(rows) {
      if (!rows.length) {
        return "<p>Aucune demande de retrait enregistrée.</p>";
      }

      return rows.map(item => `
        <article class="admin-card">
          <h4>
            ${escapeHTML(
              WITHDRAWAL_METHODS[item.provider] || item.provider
            )}
          </h4>
          <p>
            Montant :
            <strong>${money(item.amount, item.currency)}</strong>
          </p>
          <p>Statut : ${escapeHTML(item.status)}</p>
          <p>
            Référence de destination :
            ${escapeHTML(item.destination_reference || "Non renseignée")}
          </p>
          <p>Date : ${escapeHTML(date(item.created_at))}</p>
          ${item.status === "requested"
            ? `<p class="muted">En attente de traitement administratif.</p>`
            : ""}
        </article>
      `).join("");
    }

    function renderWithdrawalForm(balances) {
      const currencies = Object.keys(balances).filter(
        currency => balances[currency].available > 0
      );

      const hasBalance = currencies.length > 0;

      return `
        <form id="financeWithdrawalForm" class="admin-card">
          <h3>Demander un retrait de commissions</h3>

          ${!hasBalance ? `
            <p class="message info">
              Vos commissions sont actuellement en attente.
              Le retrait sera possible dès qu'un solde sera disponible.
            </p>
          ` : ""}

          <label for="financeWithdrawalProvider">Moyen de retrait</label>
          <select
            id="financeWithdrawalProvider"
            name="provider"
            required
            ${hasBalance ? "" : "disabled"}>
            ${Object.entries(WITHDRAWAL_METHODS).map(([key, label]) => `
              <option value="${escapeHTML(key)}">
                ${escapeHTML(label)}
              </option>
            `).join("")}
          </select>

          <label for="financeWithdrawalCurrency">Devise</label>
          <select
            id="financeWithdrawalCurrency"
            name="currency"
            required
            ${hasBalance ? "" : "disabled"}>
            ${hasBalance ? currencies.map(currency => `
              <option value="${escapeHTML(currency)}">
                ${escapeHTML(currency)}
                — disponible :
                ${escapeHTML(money(
                  balances[currency].available,
                  currency
                ))}
              </option>
            `).join("") : `
              <option value="">Aucune devise disponible</option>
            `}
          </select>

          <label for="financeWithdrawalAmount">Montant à retirer</label>
          <input
            id="financeWithdrawalAmount"
            name="amount"
            type="number"
            min="0.01"
            step="0.01"
            required
            ${hasBalance ? "" : "disabled"}>

          <label for="financeWithdrawalReference">
            Référence de destination (facultatif)
          </label>
          <input
            id="financeWithdrawalReference"
            name="destination_reference"
            maxlength="200"
            placeholder="Facultatif"
            ${hasBalance ? "" : "disabled"}>

          <button type="submit" ${hasBalance ? "" : "disabled"}>
            Demander un retrait
          </button>

          <p id="financeWithdrawalMessage" class="message" hidden></p>
          <p class="muted">
            Une demande n'est pas un paiement effectué.
            Le transfert doit être réalisé et vérifié séparément.
          </p>
        </form>
      `;
    }

    async function getData() {
      const user = currentUser();

      if (!user?.id) {
        throw new Error("Connecte-toi pour accéder aux finances.");
      }

      const admin = isAdmin();
      const supplier = isSupplier();

      const methodsResult = await supabase
        .from("payment_methods")
        .select(`
          id,
          owner_id,
          provider,
          display_name,
          public_instructions,
          is_active,
          created_at
        `)
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false });

      if (methodsResult.error) throw methodsResult.error;

      let commissions = [];
      let withdrawals = [];

      if (admin || supplier) {
        let query = supabase
          .from("commissions")
          .select(`
            id,
            order_id,
            seller_id,
            gross_amount,
            rate,
            commission_amount,
            currency,
            status,
            created_at
          `)
          .order("created_at", { ascending: false })
          .limit(200);

        if (!admin) {
          query = query.eq("seller_id", user.id);
        }

        const result = await query;
        if (result.error) throw result.error;
        commissions = result.data || [];
      }

      if (admin) {
        const result = await supabase
          .from("commission_withdrawals")
          .select(`
            id,
            admin_id,
            provider,
            amount,
            currency,
            destination_reference,
            status,
            created_at,
            processed_at
          `)
          .eq("admin_id", user.id)
          .order("created_at", { ascending: false })
          .limit(100);

        if (result.error) throw result.error;
        withdrawals = result.data || [];
      }

      return {
        admin,
        supplier,
        methods: methodsResult.data || [],
        commissions,
        withdrawals
      };
    }

    async function loadFinance() {
      if (loading) return;

      loading = true;

      container.innerHTML = `
        <div class="panel">
          <p>Chargement des finances GLOBEXA...</p>
        </div>
      `;

      try {
        const data = await getData();

        if (!data.admin && !data.supplier) {
          container.innerHTML = `
            <div class="panel">
              <h3>Espace financier</h3>
              <p>
                Les paramètres financiers sont accessibles
                aux fournisseurs approuvés et aux administrateurs.
              </p>
            </div>
          `;
          return;
        }

        const balances = calculateBalances(
          data.commissions,
          data.withdrawals
        );

        container.innerHTML = `
          <div class="panel">
            <h3>
              ${data.admin
                ? "Finances administrateur GLOBEXA"
                : "Mes finances fournisseur"}
            </h3>
            <p>
              Les commissions de la marketplace sont calculées
              au taux prévu de 6 %.
            </p>
            ${renderBalances(balances)}
          </div>

          <div class="panel">
            <h3>Moyens de paiement enregistrés</h3>
            ${renderMethods(data.methods, data.admin)}
          </div>

          <div class="panel">
            ${renderMethodForm(data.admin)}
          </div>

          <div class="panel">
            <h3>Historique des commissions</h3>
            ${renderCommissions(data.commissions)}
          </div>

          ${data.admin ? `
            <div class="panel">
              ${renderWithdrawalForm(balances)}
            </div>

            <div class="panel admin-card">
              <h3>Portefeuille YiriwaPay</h3>
              <p>
                Consultation sécurisée du solde du compte
                administrateur GLOBEXA.
              </p>

              <button
                type="button"
                id="yiriwaBalanceButton">
                Vérifier le solde YiriwaPay
              </button>

              <p
                id="yiriwaBalanceMessage"
                class="message"
                role="status"
                aria-live="polite">
                Appuie sur le bouton pour consulter le solde.
              </p>

              <div id="yiriwaBalanceResult" aria-live="polite"></div>

              <p class="muted">
                Les retraits YiriwaPay doivent être demandés
                depuis le portefeuille YiriwaPay.
                Ce bouton ne déclenche aucun transfert.
              </p>
            </div>

            <div class="panel">
              <h3>Historique des retraits</h3>
              ${renderWithdrawals(data.withdrawals)}
            </div>
          ` : ""}
        `;

        bindEvents();

      } catch (error) {
        console.error("GLOBEXA finances :", error);
        errorPanel(error);
      } finally {
        loading = false;
      }
    }

    function bindEvents() {

      /* =====================================================
         YIRIWAPAY — ADMIN UNIQUEMENT
         La clé API reste dans Supabase, jamais dans ce fichier.
         ===================================================== */

      const yiriwaButton = document.getElementById(
        "yiriwaBalanceButton"
      );

      if (yiriwaButton && isAdmin()) {
        yiriwaButton.addEventListener("click", async () => {
          const message = document.getElementById(
            "yiriwaBalanceMessage"
          );

          const resultBox = document.getElementById(
            "yiriwaBalanceResult"
          );

          yiriwaButton.disabled = true;
          message.textContent = "Connexion sécurisée à YiriwaPay...";
          message.className = "message info";
          resultBox.textContent = "";

          try {
            const response = await supabase.functions.invoke(
              "yiriwa-admin-balance",
              {
                method: "POST",
                body: {}
              }
            );

            if (response.error) {
              throw response.error;
            }

            const data = response.data || {};

            if (!data.success) {
              throw new Error(
                data.error || "YiriwaPay n'a pas retourné le solde."
              );
            }

            const available = data.available;
            const pending = data.pending;
            const currency = data.currency || "XOF";

            if (
              available === null ||
              available === undefined
            ) {
              throw new Error(
                "Le montant disponible est absent de la réponse YiriwaPay."
              );
            }

            const availableText = money(available, currency);
            const pendingText =
              pending === null || pending === undefined
                ? "Non communiqué"
                : money(pending, currency);

            resultBox.innerHTML = `
              <article class="admin-card">
                <p>
                  Solde disponible :
                  <strong>${escapeHTML(availableText)}</strong>
                </p>
                <p>
                  Solde en attente :
                  <strong>${escapeHTML(pendingText)}</strong>
                </p>
                <p class="muted">
                  Dernière vérification :
                  ${escapeHTML(date(data.checked_at))}
                </p>
              </article>
            `;

            message.textContent =
              "Solde récupéré depuis YiriwaPay.";

            message.className = "message success";

          } catch (error) {
            console.error(
              "GLOBEXA YiriwaPay balance :",
              error
            );

            message.textContent =
              error.message ||
              "Impossible de consulter le solde YiriwaPay.";

            message.className = "message error";

          } finally {
            yiriwaButton.disabled = false;
          }
        });
      }

      /* =====================================================
         AJOUT DES MOYENS DE PAIEMENT
         ===================================================== */

      const methodForm = document.getElementById(
        "financeMethodForm"
      );

      if (methodForm) {
        methodForm.addEventListener("submit", async event => {
          event.preventDefault();

          const button = methodForm.querySelector(
            "button[type='submit']"
          );

          const formData = new FormData(methodForm);
          const provider = String(
            formData.get("provider") || ""
          );

          const displayName = String(
            formData.get("display_name") || ""
          ).trim();

          const instructions = String(
            formData.get("public_instructions") || ""
          ).trim();

          const allowed = isAdmin()
            ? ADMIN_METHODS
            : SUPPLIER_METHODS;

          if (!allowed[provider]) {
            showMessage(
              "financeMethodMessage",
              "Ce moyen de paiement n'est pas autorisé pour ce compte.",
              "error"
            );
            return;
          }

          button.disabled = true;

          try {
            const result = await supabase
              .from("payment_methods")
              .insert({
                owner_id: currentUser().id,
                provider,
                display_name: displayName,
                public_instructions: instructions || null,
                is_active: true
              });

            if (result.error) throw result.error;

            await loadFinance();

          } catch (error) {
            showMessage(
              "financeMethodMessage",
              error.message || "Enregistrement impossible.",
              "error"
            );

            button.disabled = false;
          }
        });
      }

      /* =====================================================
         DEMANDE DE RETRAIT DE COMMISSIONS
         ===================================================== */

      const withdrawalForm = document.getElementById(
        "financeWithdrawalForm"
      );

      if (withdrawalForm && isAdmin()) {
        withdrawalForm.addEventListener("submit", async event => {
          event.preventDefault();

          const button = withdrawalForm.querySelector(
            "button[type='submit']"
          );

          const formData = new FormData(withdrawalForm);

          const provider = String(
            formData.get("provider") || ""
          );

          const currency = String(
            formData.get("currency") || ""
          );

          const amount = Number(formData.get("amount"));

          const reference = String(
            formData.get("destination_reference") || ""
          ).trim();

          if (!WITHDRAWAL_METHODS[provider]) {
            showMessage(
              "financeWithdrawalMessage",
              "Moyen de retrait non autorisé.",
              "error"
            );
            return;
          }

          if (
            !Number.isFinite(amount) ||
            amount <= 0 ||
            !/^[A-Z]{3}$/.test(currency)
          ) {
            showMessage(
              "financeWithdrawalMessage",
              "Vérifie le montant et la devise.",
              "error"
            );
            return;
          }

          const confirmed = window.confirm(
            "Confirmer la demande de retrait de " +
            money(amount, currency) +
            " via " +
            WITHDRAWAL_METHODS[provider] +
            " ?"
          );

          if (!confirmed) return;

          button.disabled = true;

          try {
            const result = await supabase.rpc(
              "globexa_request_commission_withdrawal",
              {
                p_provider: provider,
                p_amount: amount,
                p_currency: currency,
                p_destination_reference: reference || null
              }
            );

            if (result.error) throw result.error;

            await loadFinance();

            if (GX && typeof GX.showToast === "function") {
              GX.showToast(
                "Demande de retrait enregistrée. Aucun paiement automatique n'a été effectué."
              );
            }

          } catch (error) {
            console.error("GLOBEXA retrait :", error);

            showMessage(
              "financeWithdrawalMessage",
              error.message || "La demande de retrait a échoué.",
              "error"
            );

            button.disabled = false;
          }
        });
      }
    }

    /* =======================================================
       ACTIVATION / DÉSACTIVATION DES MOYENS DE PAIEMENT
       ======================================================= */

    container.addEventListener("click", async event => {
      if (event.target.closest("[data-finance-refresh]")) {
        await loadFinance();
        return;
      }

      const toggle = event.target.closest(
        "[data-finance-method-toggle]"
      );

      if (!toggle) return;

      const methodId = toggle.dataset.financeMethodToggle;
      const newStatus = toggle.dataset.active !== "true";

      if (!window.confirm(
        newStatus
          ? "Activer ce moyen de paiement ?"
          : "Désactiver ce moyen de paiement ?"
      )) {
        return;
      }

      toggle.disabled = true;

      try {
        const result = await supabase
          .from("payment_methods")
          .update({ is_active: newStatus })
          .eq("id", methodId)
          .eq("owner_id", currentUser().id);

        if (result.error) throw result.error;

        await loadFinance();

      } catch (error) {
        console.error(
          "GLOBEXA méthode de paiement :",
          error
        );

        toggle.disabled = false;

        showMessage(
          container.querySelector(".panel"),
          error.message || "Modification impossible.",
          "error"
        );
      }
    });

    GX.finance = {
      init: loadFinance,
      reload: loadFinance
    };

    loadFinance();

    supabase.auth.onAuthStateChange(() => {
      window.setTimeout(loadFinance, 0);
    });

    console.info("GLOBEXA Finances : module initialisé.");
  });
})();
