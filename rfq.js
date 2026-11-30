/* ==========================================================
   GLOBEXA — CODE 11 : DEMANDES DE DEVIS (RFQ)
   Fichier complet : rfq.js
   Compatible avec les tables rfqs, rfq_quotes, categories.
   ========================================================== */

(() => {
  "use strict";

  window.GLOBEXA_MODULES = window.GLOBEXA_MODULES || [];

  window.GLOBEXA_MODULES.push((GX) => {
    const supabase = GX.supabase;
    const container = document.getElementById("rfqContent");

    if (!supabase || !container) {
      console.warn("GLOBEXA RFQ : module indisponible.");
      return;
    }

    if (container.dataset.globexaRfqReady === "true") return;
    container.dataset.globexaRfqReady = "true";

    const CURRENCIES = ["USD", "EUR", "CNY", "AED", "XOF", "GBP"];

    const RFQ_STATUSES = {
      open: "Ouverte",
      closed: "Fermée",
      awarded: "Attribuée",
      cancelled: "Annulée"
    };

    const QUOTE_STATUSES = {
      submitted: "Proposition envoyée",
      accepted: "Acceptée",
      rejected: "Refusée",
      withdrawn: "Retirée"
    };

    let loading = false;
    let categories = [];

    function user() {
      return GX.user || null;
    }

    function isAdmin() {
      return GX.isAdmin === true ||
        GX.user?.isAdmin === true ||
        GX.user?.roles?.includes("admin") === true;
    }

    function isSupplier() {
      return GX.user?.roles?.includes("supplier") === true;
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

    function money(amount, currency = "USD") {
      if (amount === null || amount === undefined || amount === "") {
        return "Non renseigné";
      }

      const value = Number(amount);
      if (!Number.isFinite(value)) return "Non renseigné";

      try {
        return new Intl.NumberFormat("fr-FR", {
          style: "currency",
          currency: currency || "USD",
          maximumFractionDigits: 2
        }).format(value);
      } catch (_) {
        return value.toLocaleString("fr-FR") + " " + currency;
      }
    }

    function formatDate(value) {
      if (!value) return "Sans date limite";

      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return "Date non disponible";

      return date.toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "long",
        year: "numeric"
      });
    }

    function message(text, type = "info") {
      const colors = {
        success: "#15803d",
        error: "#b91c1c",
        info: "#1d4ed8"
      };

      return `
        <div style="
          padding:12px;
          margin:12px 0;
          border-radius:8px;
          background:#f1f5f9;
          color:${colors[type] || colors.info};
        ">
          ${escapeHTML(text)}
        </div>
      `;
    }

    function buttonStyle(primary = false) {
      return `
        background:${primary ? "#f28c28" : "#092746"};
        color:white;
        border:0;
        padding:11px 16px;
        border-radius:7px;
        font-weight:700;
        cursor:pointer;
      `;
    }

    function inputStyle() {
      return `
        width:100%;
        box-sizing:border-box;
        padding:11px;
        margin:7px 0 13px;
        border:1px solid #cbd5e1;
        border-radius:7px;
      `;
    }

    async function loadCategories() {
      const result = await supabase
        .from("categories")
        .select("id, name")
        .eq("is_active", true)
        .order("sort_order", { ascending: true });

      if (result.error) {
        console.warn("GLOBEXA RFQ catégories :", result.error);
        categories = [];
        return;
      }

      categories = result.data || [];
    }

    function categoryOptions(selected = "") {
      return `
        <option value="">Toutes les catégories</option>
        ${categories.map(category => `
          <option
            value="${escapeHTML(category.id)}"
            ${selected === category.id ? "selected" : ""}
          >
            ${escapeHTML(category.name)}
          </option>
        `).join("")}
      `;
    }

    function currencyOptions(selected = "USD") {
      return CURRENCIES.map(currency => `
        <option
          value="${currency}"
          ${selected === currency ? "selected" : ""}
        >
          ${currency}
        </option>
      `).join("");
    }

    function renderRequestForm() {
      if (!user()) {
        return `
          <div class="panel">
            <h3>Publier une demande de devis</h3>
            <p>
              Connectez-vous à votre compte GLOBEXA
              pour publier une demande.
            </p>
          </div>
        `;
      }

      return `
        <div class="panel" id="globexaRfqFormPanel" style="
          padding:18px;
          border-radius:12px;
          margin-bottom:22px;
        ">
          <h3 style="color:#092746">
            Publier une demande de devis
          </h3>

          <p>
            Décrivez le produit que vous recherchez.
            Les fournisseurs pourront vous envoyer leurs offres.
          </p>

          <form id="globexaRfqCreateForm">

            <label for="rfqTitle">Nom du produit ou besoin *</label>
            <input
              id="rfqTitle"
              name="title"
              type="text"
              maxlength="180"
              required
              placeholder="Exemple : 500 téléphones Android"
              style="${inputStyle()}"
            >

            <label for="rfqDescription">Description détaillée *</label>
            <textarea
              id="rfqDescription"
              name="description"
              rows="4"
              maxlength="5000"
              required
              placeholder="Décrivez les caractéristiques, la qualité et vos exigences."
              style="${inputStyle()}"
            ></textarea>

            <label for="rfqCategory">Catégorie</label>
            <select
              id="rfqCategory"
              name="category_id"
              style="${inputStyle()}"
            >
              ${categoryOptions()}
            </select>

            <label for="rfqQuantity">Quantité souhaitée</label>
            <input
              id="rfqQuantity"
              name="quantity"
              type="number"
              min="0.01"
              step="0.01"
              placeholder="Exemple : 500"
              style="${inputStyle()}"
            >

            <label for="rfqUnit">Unité</label>
            <input
              id="rfqUnit"
              name="unit"
              type="text"
              maxlength="80"
              placeholder="Pièces, cartons, tonnes..."
              style="${inputStyle()}"
            >

            <label for="rfqDestination">Pays de destination</label>
            <input
              id="rfqDestination"
              name="destination_country"
              type="text"
              maxlength="120"
              placeholder="Exemple : Burkina Faso"
              style="${inputStyle()}"
            >

            <label for="rfqTargetPrice">Budget ou prix cible (facultatif)</label>
            <input
              id="rfqTargetPrice"
              name="target_price"
              type="number"
              min="0"
              step="0.01"
              placeholder="Votre budget indicatif"
              style="${inputStyle()}"
            >

            <label for="rfqCurrency">Devise</label>
            <select
              id="rfqCurrency"
              name="currency"
              style="${inputStyle()}"
            >
              ${currencyOptions("USD")}
            </select>

            <label for="rfqExpiry">Date limite de réception des offres</label>
            <input
              id="rfqExpiry"
              name="expires_at"
              type="date"
              min="${new Date().toISOString().slice(0, 10)}"
              style="${inputStyle()}"
            >

            <button type="submit" style="${buttonStyle(true)}">
              Publier ma demande
            </button>

            <div id="globexaRfqCreateMessage"></div>
          </form>
        </div>
      `;
    }

    function renderQuotes(quotes) {
      if (!quotes.length) {
        return `
          <p class="muted">
            Aucune proposition reçue pour le moment.
          </p>
        `;
      }

      return `
        <div style="overflow-x:auto">
          <table style="width:100%;border-collapse:collapse;margin-top:12px">
            <thead>
              <tr>
                <th style="text-align:left;padding:9px">Prix proposé</th>
                <th style="text-align:left;padding:9px">Délai</th>
                <th style="text-align:left;padding:9px">Statut</th>
                <th style="text-align:left;padding:9px">Date</th>
              </tr>
            </thead>
            <tbody>
              ${quotes.map(quote => `
                <tr>
                  <td style="padding:9px;border-top:1px solid #e5e7eb">
                    <strong>${escapeHTML(money(quote.price, quote.currency))}</strong>
                  </td>
                  <td style="padding:9px;border-top:1px solid #e5e7eb">
                    ${quote.lead_time_days
                      ? escapeHTML(quote.lead_time_days) + " jours"
                      : "Non précisé"}
                  </td>
                  <td style="padding:9px;border-top:1px solid #e5e7eb">
                    ${escapeHTML(QUOTE_STATUSES[quote.status] || quote.status)}
                  </td>
                  <td style="padding:9px;border-top:1px solid #e5e7eb">
                    ${escapeHTML(formatDate(quote.created_at))}
                  </td>
                </tr>
                ${quote.message ? `
                  <tr>
                    <td colspan="4" style="padding:9px;background:#f8fafc">
                      <strong>Message du fournisseur :</strong>
                      <p>${escapeHTML(quote.message)}</p>
                    </td>
                  </tr>
                ` : ""}
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
    }

    function renderQuoteForm(request, existingQuote) {
      if (
        !user() ||
        !isSupplier() ||
        request.status !== "open" ||
        request.buyer_id === user().id
      ) {
        return "";
      }

      if (existingQuote && existingQuote.status !== "submitted") {
        return `
          <p class="muted">
            Votre proposition a été retirée ou son statut a changé.
          </p>
        `;
      }

      return `
        <form
          class="globexaRfqQuoteForm"
          data-rfq-id="${escapeHTML(request.id)}"
          style="background:#f8fafc;padding:14px;border-radius:9px;margin-top:16px"
        >
          <h4>
            ${existingQuote ? "Modifier ma proposition" : "Envoyer une proposition"}
          </h4>

          <label>Votre prix total *</label>
          <input
            name="price"
            type="number"
            min="0"
            step="0.01"
            required
            value="${existingQuote ? escapeHTML(existingQuote.price) : ""}"
            placeholder="Prix proposé"
            style="${inputStyle()}"
          >

          <label>Devise *</label>
          <select name="currency" style="${inputStyle()}">
            ${currencyOptions(existingQuote?.currency || "USD")}
          </select>

          <label>Délai de livraison en jours</label>
          <input
            name="lead_time_days"
            type="number"
            min="1"
            step="1"
            value="${existingQuote?.lead_time_days
              ? escapeHTML(existingQuote.lead_time_days)
              : ""}"
            placeholder="Exemple : 20"
            style="${inputStyle()}"
          >

          <label>Message au client</label>
          <textarea
            name="message"
            rows="3"
            maxlength="3000"
            placeholder="Présentez votre offre au client."
            style="${inputStyle()}"
          >${escapeHTML(existingQuote?.message || "")}</textarea>

          <button type="submit" style="${buttonStyle(true)}">
            ${existingQuote ? "Enregistrer les modifications" : "Envoyer ma proposition"}
          </button>

          ${existingQuote ? `
            <button
              type="button"
              data-rfq-withdraw="${escapeHTML(existingQuote.id)}"
              style="${buttonStyle(false)};margin-left:8px;background:#64748b"
            >
              Retirer ma proposition
            </button>
          ` : ""}

          <div class="globexaRfqQuoteMessage"></div>
        </form>
      `;
    }

    function renderRequest(request, quotes) {
      const isOwner = Boolean(user() && request.buyer_id === user().id);

      const existingQuote = quotes.find(quote =>
        quote.supplier_id === user()?.id
      );

      const category = categories.find(item =>
        item.id === request.category_id
      );

      return `
        <article style="
          background:#fff;
          border:1px solid #dbe3ec;
          border-radius:12px;
          padding:17px;
          margin:15px 0;
          box-shadow:0 3px 12px rgba(9,39,70,.05);
        ">
          <div style="
            display:flex;
            justify-content:space-between;
            align-items:center;
            flex-wrap:wrap;
            gap:10px;
          ">
            <h3 style="color:#092746;margin:0">
              ${escapeHTML(request.title)}
            </h3>

            <span style="
              background:${request.status === "open" ? "#e8f5ec" : "#f1f5f9"};
              color:${request.status === "open" ? "#15803d" : "#475569"};
              padding:6px 10px;
              border-radius:20px;
              font-size:13px;
              font-weight:700;
            ">
              ${escapeHTML(RFQ_STATUSES[request.status] || request.status)}
            </span>
          </div>

          <p style="white-space:pre-wrap">${escapeHTML(request.description)}</p>

          <p><strong>Catégorie :</strong> ${escapeHTML(category?.name || "Non précisée")}</p>

          <p><strong>Quantité :</strong>
            ${request.quantity !== null
              ? escapeHTML(request.quantity) + " " + escapeHTML(request.unit || "")
              : "Non précisée"}
          </p>

          <p><strong>Destination :</strong>
            ${escapeHTML(request.destination_country || "Non précisée")}
          </p>

          <p><strong>Budget indicatif :</strong>
            ${request.target_price !== null
              ? escapeHTML(money(request.target_price, request.currency))
              : "Non précisé"}
          </p>

          <p><strong>Date limite :</strong> ${escapeHTML(formatDate(request.expires_at))}</p>
          <p><strong>Publié le :</strong> ${escapeHTML(formatDate(request.created_at))}</p>

          ${isOwner ? `
            <div style="background:#f8fafc;padding:13px;border-radius:9px;margin-top:14px">
              <h4>Propositions reçues (${quotes.length})</h4>
              ${renderQuotes(quotes)}
            </div>
          ` : ""}

          ${isOwner && request.status === "open" ? `
            <button
              type="button"
              data-rfq-close="${escapeHTML(request.id)}"
              style="${buttonStyle(false)};margin-top:14px"
            >
              Fermer cette demande
            </button>
          ` : ""}

          ${renderQuoteForm(request, existingQuote)}
        </article>
      `;
    }

    async function loadRequests() {
      if (loading) return;

      loading = true;
      container.innerHTML = "<p>Chargement des demandes de devis...</p>";

      try {
        if (!user()) {
          container.innerHTML = `
            <div class="panel">
              <h3>Demandes de devis GLOBEXA</h3>
              <p>Connectez-vous pour publier une demande ou consulter les offres disponibles.</p>
            </div>
          `;
          return;
        }

        const requestResult = await supabase
          .from("rfqs")
          .select(`
            id,
            buyer_id,
            title,
            description,
            category_id,
            quantity,
            unit,
            destination_country,
            target_price,
            currency,
            status,
            expires_at,
            created_at
          `)
          .order("created_at", { ascending: false });

        if (requestResult.error) throw requestResult.error;

        const requests = requestResult.data || [];
        let quotes = [];

        if (requests.length) {
          const requestIds = requests.map(item => item.id);

          const quoteResult = await supabase
            .from("rfq_quotes")
            .select(`
              id,
              rfq_id,
              supplier_id,
              price,
              currency,
              lead_time_days,
              message,
              status,
              created_at
            `)
            .in("rfq_id", requestIds)
            .order("created_at", { ascending: false });

          if (quoteResult.error) throw quoteResult.error;
          quotes = quoteResult.data || [];
        }

        const myRequests = requests.filter(request =>
          request.buyer_id === user().id
        );

        const openRequests = requests.filter(request =>
          request.status === "open" && request.buyer_id !== user().id
        );

        container.innerHTML = `
          ${renderRequestForm()}

          ${myRequests.length ? `
            <section>
              <h3 style="color:#092746">Mes demandes (${myRequests.length})</h3>
              ${myRequests.map(request =>
                renderRequest(request, quotes.filter(q => q.rfq_id === request.id))
              ).join("")}
            </section>
          ` : `
            <p class="muted">Vous n'avez pas encore publié de demande.</p>
          `}

          ${isSupplier() ? `
            <section style="margin-top:25px">
              <h3 style="color:#092746">
                Demandes ouvertes des acheteurs (${openRequests.length})
              </h3>
              ${openRequests.length
                ? openRequests.map(request =>
                    renderRequest(request, quotes.filter(q => q.rfq_id === request.id))
                  ).join("")
                : "<p>Aucune demande ouverte pour le moment.</p>"}
            </section>
          ` : ""}

          ${isAdmin() ? `
            <section style="margin-top:25px">
              <h3 style="color:#092746">Toutes les demandes (${requests.length})</h3>
              ${requests.length
                ? requests.map(request =>
                    renderRequest(request, quotes.filter(q => q.rfq_id === request.id))
                  ).join("")
                : "<p>Aucune demande enregistrée.</p>"}
            </section>
          ` : ""}

          <button
            type="button"
            id="globexaRfqRefresh"
            style="${buttonStyle(false)};margin-top:18px"
          >
            Actualiser les demandes
          </button>
        `;

      } catch (error) {
        console.error("GLOBEXA RFQ :", error);

        container.innerHTML = `
          <div class="panel">
            <h3>Demandes de devis indisponibles</h3>
            ${message(error.message || "Impossible de charger les demandes.", "error")}
            <button
              type="button"
              id="globexaRfqRetry"
              style="${buttonStyle(false)}"
            >
              Réessayer
            </button>
          </div>
        `;

      } finally {
        loading = false;
      }
    }

    async function createRequest(form) {
      const formData = new FormData(form);

      const title = String(formData.get("title") || "").trim();
      const description = String(formData.get("description") || "").trim();

      if (!title || !description) {
        throw new Error("Le titre et la description sont obligatoires.");
      }

      const quantityValue = String(formData.get("quantity") || "").trim();
      const targetPriceValue = String(formData.get("target_price") || "").trim();
      const expiryValue = String(formData.get("expires_at") || "").trim();

      const quantity = quantityValue ? Number(quantityValue) : null;
      const targetPrice = targetPriceValue ? Number(targetPriceValue) : null;

      if (quantity !== null && (!Number.isFinite(quantity) || quantity <= 0)) {
        throw new Error("La quantité doit être supérieure à zéro.");
      }

      if (targetPrice !== null && (!Number.isFinite(targetPrice) || targetPrice < 0)) {
        throw new Error("Le budget indiqué n'est pas valide.");
      }

      let expiresAt = null;

      if (expiryValue) {
        const parsed = new Date(expiryValue + "T23:59:59");

        if (Number.isNaN(parsed.getTime()) || parsed <= new Date()) {
          throw new Error("La date limite doit être dans le futur.");
        }

        expiresAt = parsed.toISOString();
      }

      const result = await supabase
        .from("rfqs")
        .insert({
          buyer_id: user().id,
          title,
          description,
          category_id: formData.get("category_id") || null,
          quantity,
          unit: String(formData.get("unit") || "").trim() || null,
          destination_country: String(formData.get("destination_country") || "").trim() || null,
          target_price: targetPrice,
          currency: formData.get("currency") || "USD",
          status: "open",
          expires_at: expiresAt
        });

      if (result.error) throw result.error;
    }

    async function submitQuote(form) {
      if (!user() || !isSupplier()) {
        throw new Error("Seuls les fournisseurs autorisés peuvent envoyer une proposition.");
      }

      const formData = new FormData(form);
      const price = Number(formData.get("price"));
      const currency = String(formData.get("currency") || "USD");
      const leadTimeValue = String(formData.get("lead_time_days") || "").trim();
      const leadTime = leadTimeValue ? Number(leadTimeValue) : null;
      const quoteMessage = String(formData.get("message") || "").trim();

      if (!Number.isFinite(price) || price < 0) {
        throw new Error("Indiquez un prix valide.");
      }

      if (leadTime !== null && (!Number.isInteger(leadTime) || leadTime < 1)) {
        throw new Error("Le délai doit être un nombre entier positif.");
      }

      const rfqId = form.dataset.rfqId;

      const existingResult = await supabase
        .from("rfq_quotes")
        .select("id, status")
        .eq("rfq_id", rfqId)
        .eq("supplier_id", user().id)
        .maybeSingle();

      if (existingResult.error) throw existingResult.error;

      const quoteData = {
        price,
        currency,
        lead_time_days: leadTime,
        message: quoteMessage || null,
        status: "submitted"
      };

      let result;

      if (existingResult.data) {
        if (existingResult.data.status !== "submitted") {
          throw new Error("Cette proposition n'est plus modifiable.");
        }

        result = await supabase
          .from("rfq_quotes")
          .update(quoteData)
          .eq("id", existingResult.data.id)
          .eq("supplier_id", user().id);
      } else {
        result = await supabase
          .from("rfq_quotes")
          .insert({
            rfq_id: rfqId,
            supplier_id: user().id,
            ...quoteData
          });
      }

      if (result.error) throw result.error;
    }

    async function closeRequest(requestId) {
      if (!user()) {
        throw new Error("Connectez-vous pour effectuer cette action.");
      }

      const result = await supabase
        .from("rfqs")
        .update({ status: "closed" })
        .eq("id", requestId)
        .eq("buyer_id", user().id)
        .eq("status", "open");

      if (result.error) throw result.error;
    }

    async function withdrawQuote(quoteId) {
      if (!user() || !isSupplier()) {
        throw new Error("Action réservée aux fournisseurs.");
      }

      const result = await supabase
        .from("rfq_quotes")
        .update({ status: "withdrawn" })
        .eq("id", quoteId)
        .eq("supplier_id", user().id)
        .eq("status", "submitted");

      if (result.error) throw result.error;
    }

    /* ======================================================
       OUVERTURE DU FORMULAIRE DEPUIS UNE FICHE PRODUIT
       CORRECTION : FERMETURE DE LA FICHE AVANT LE DEFILEMENT
       ====================================================== */

    async function openRequest(product, quantity = 1) {
      if (!user()) {
        const account = document.getElementById("account");

        window.alert("Connectez-vous à GLOBEXA pour demander un devis.");

        account?.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });

        return false;
      }

      if (!product || !product.id) {
        window.alert("Impossible de récupérer les informations du produit.");
        return false;
      }

      await loadCategories();

      if (!document.getElementById("globexaRfqCreateForm")) {
        await loadRequests();
      }

      const section = document.getElementById("rfq");
      const titleInput = document.getElementById("rfqTitle");
      const descriptionInput = document.getElementById("rfqDescription");
      const quantityInput = document.getElementById("rfqQuantity");
      const unitInput = document.getElementById("rfqUnit");
      const categoryInput = document.getElementById("rfqCategory");
      const currencyInput = document.getElementById("rfqCurrency");

      if (!titleInput || !descriptionInput || !quantityInput) {
        window.alert("Le formulaire de devis n'a pas pu être ouvert. Réessayez.");
        return false;
      }

      titleInput.value = String(product.name || "").trim();

      const productDescription = String(product.description || "").trim();

      descriptionInput.value =
        "Demande de devis concernant le produit : " +
        String(product.name || "") +
        (productDescription
          ? "\n\nDescription du produit :\n" + productDescription
          : "");

      quantityInput.value = Math.max(1, Number(quantity) || 1);

      if (unitInput) unitInput.value = "pièces";

      if (
        currencyInput &&
        CURRENCIES.includes(String(product.currency || "").toUpperCase())
      ) {
        currencyInput.value = String(product.currency).toUpperCase();
      }

      const categoryId = product.category_id || product.categories?.id || "";

      if (
        categoryInput &&
        categoryId &&
        [...categoryInput.options].some(option => option.value === categoryId)
      ) {
        categoryInput.value = categoryId;
      }

      /* Fermer la fiche produit qui bloque le défilement */
      if (
        GX.productDetail &&
        typeof GX.productDetail.close === "function"
      ) {
        GX.productDetail.close();
      }

      /* Restaurer le défilement normal de la page */
      document.body.style.overflow = "";

      /* Afficher ensuite le formulaire de devis */
      window.setTimeout(() => {
        section?.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });

        window.setTimeout(() => {
          titleInput.focus({ preventScroll: true });
        }, 500);
      }, 150);

      return true;
    }

    /* API publique appelée par product-detail.js */
    GX.rfq = GX.rfq || {};
    GX.rfq.openRequest = openRequest;
    GX.rfq.refresh = loadRequests;

    container.addEventListener("click", async event => {
      const refresh = event.target.closest(
        "#globexaRfqRefresh, #globexaRfqRetry"
      );

      if (refresh) {
        await loadRequests();
        return;
      }

      const closeButton = event.target.closest("[data-rfq-close]");

      if (closeButton) {
        const requestId = closeButton.dataset.rfqClose;

        if (!window.confirm("Voulez-vous vraiment fermer cette demande ?")) {
          return;
        }

        closeButton.disabled = true;

        try {
          await closeRequest(requestId);
          await loadRequests();
        } catch (error) {
          console.error(error);
          window.alert(error.message || "Impossible de fermer la demande.");
          closeButton.disabled = false;
        }

        return;
      }

      const withdrawButton = event.target.closest("[data-rfq-withdraw]");

      if (withdrawButton) {
        const quoteId = withdrawButton.dataset.rfqWithdraw;

        if (!window.confirm("Retirer votre proposition ?")) return;

        withdrawButton.disabled = true;

        try {
          await withdrawQuote(quoteId);
          await loadRequests();
        } catch (error) {
          console.error(error);
          window.alert(error.message || "Impossible de retirer la proposition.");
          withdrawButton.disabled = false;
        }
      }
    });

    container.addEventListener("submit", async event => {
      const createForm = event.target.closest("#globexaRfqCreateForm");
      const quoteForm = event.target.closest(".globexaRfqQuoteForm");

      if (!createForm && !quoteForm) return;

      event.preventDefault();

      const form = createForm || quoteForm;
      const button = form.querySelector("button[type='submit']");
      const originalText = button?.textContent || "Enregistrer";

      if (button) {
        button.disabled = true;
        button.textContent = "Enregistrement...";
      }

      const messageContainer = createForm
        ? document.getElementById("globexaRfqCreateMessage")
        : form.querySelector(".globexaRfqQuoteMessage");

      try {
        if (createForm) {
          await createRequest(form);
        } else {
          await submitQuote(form);
        }

        if (messageContainer) {
          messageContainer.innerHTML = message(
            createForm
              ? "Votre demande a été publiée."
              : "Votre proposition a été enregistrée.",
            "success"
          );
        }

        await loadRequests();

      } catch (error) {
        console.error("GLOBEXA RFQ formulaire :", error);

        if (messageContainer) {
          messageContainer.innerHTML = message(
            error.message || "Une erreur est survenue.",
            "error"
          );
        }

        if (button) {
          button.disabled = false;
          button.textContent = originalText;
        }
      }
    });

    async function initialize() {
      await loadCategories();
      await loadRequests();
    }

    supabase.auth.onAuthStateChange(() => {
      window.setTimeout(initialize, 0);
    });

    window.GLOBEXA_REFRESH_RFQ = initialize;

    initialize();

    console.info("GLOBEXA : module RFQ initialisé.");
  });
})();
