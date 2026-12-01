
/* ==========================================================
   GLOBEXA — LOGISTIQUE INTERNATIONALE
   VERSION CONSOLIDÉE — CORRECTIONS COMPLÈTES
   Fichier : logistics.js

   Compatible avec les colonnes réelles de public.shipments.
   Couleurs conservées :
   Bleu : #092746
   Orange : #f28c28
   ========================================================== */

(() => {
  "use strict";

  if (!Array.isArray(window.GLOBEXA_MODULES)) {
    window.GLOBEXA_MODULES = [];
  }

  window.GLOBEXA_MODULES.push((GX) => {
    const supabase = GX.supabase;
    const container = document.getElementById("logisticsList");

    if (!supabase || !container) {
      console.warn("GLOBEXA : module logistique indisponible.");
      return;
    }

    if (container.dataset.globexaLogisticsReady === "true") return;
    container.dataset.globexaLogisticsReady = "true";

    const MODES = {
      air: "Aérien",
      sea: "Maritime",
      land: "Terrestre",
      express: "Express"
    };

    const STATUSES = {
      preparing: "En préparation",
      picked_up: "Pris en charge",
      in_transit: "En transit",
      customs: "En douane",
      out_for_delivery: "En cours de livraison",
      delivered: "Livré",
      exception: "Incident"
    };

    const STATUS_ORDER = [
      "preparing",
      "picked_up",
      "in_transit",
      "customs",
      "out_for_delivery",
      "delivered"
    ];

    const CURRENCIES = ["USD", "EUR", "CNY", "XOF"];

    let loading = false;
    let pageNotice = "";

    /* ======================================================
       1. OUTILS
       ====================================================== */

    function escapeHTML(value) {
      return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      })[char]);
    }

    function currentUser() {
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

    function formatDate(value) {
      if (!value) return "Non renseignée";

      const date = new Date(value);

      if (Number.isNaN(date.getTime())) {
        return "Non renseignée";
      }

      return date.toLocaleString("fr-FR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    }

    function formatAmount(value, currency) {
      if (value === null || value === undefined) {
        return "À déterminer";
      }

      const amount = Number(value);

      if (!Number.isFinite(amount)) {
        return "À déterminer";
      }

      return amount.toLocaleString("fr-FR", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
      }) + " " + escapeHTML(currency || "USD");
    }

    function showMessage(message, type = "info") {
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
          ${escapeHTML(message)}
        </div>
      `;
    }

    function getStatusProgress(status) {
      if (status === "exception") return -1;
      return STATUS_ORDER.indexOf(status);
    }

    /* ======================================================
       2. PROGRESSION DU TRANSPORT
       ====================================================== */

    function renderProgress(status) {
      if (status === "exception") {
        return `
          <div style="
            margin:16px 0;
            padding:12px;
            border-radius:9px;
            background:#fef2f2;
            color:#b91c1c;
            font-weight:700;
          ">
            <span aria-hidden="true">⚠</span>
            Un incident a été signalé sur cette expédition.
          </div>
        `;
      }

      const currentIndex = getStatusProgress(status);

      return `
        <div style="
          margin:18px 0;
          padding:14px;
          background:#f8fafc;
          border-radius:10px;
        ">
          <strong style="color:#092746">
            Progression de l'expédition
          </strong>

          <div style="
            display:flex;
            flex-wrap:wrap;
            gap:7px;
            margin-top:12px;
          ">
            ${STATUS_ORDER.map((key, index) => {
              const completed = currentIndex >= index;
              const active = currentIndex === index;

              return `
                <div style="
                  flex:1 1 95px;
                  min-width:85px;
                  padding:9px 5px;
                  text-align:center;
                  border-radius:8px;
                  background:${completed ? "#092746" : "#e5e7eb"};
                  color:${completed ? "#ffffff" : "#475569"};
                  border:${active ? "2px solid #f28c28" : "2px solid transparent"};
                  font-size:11px;
                  font-weight:700;
                ">
                  <div style="font-size:16px">
                    ${completed ? "✓" : "○"}
                  </div>
                  ${escapeHTML(STATUSES[key])}
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `;
    }

    /* ======================================================
       3. FORMULAIRE FOURNISSEUR / ADMINISTRATEUR
       ====================================================== */

    function renderUpdateForm(shipment) {
      const user = currentUser();

      const isSeller =
        user && shipment.seller_id === user.id;

      const canUpdate =
        isAdmin() || (isSupplier() && isSeller);

      if (!canUpdate) return "";

      return `
        <form
          class="globexaShipmentUpdateForm"
          data-shipment-id="${escapeHTML(shipment.id)}"
          style="
            background:#f8fafc;
            padding:15px;
            border-radius:10px;
            margin-top:16px;
          "
        >
          <h4 style="color:#092746;margin-top:0">
            Gestion de l'expédition
          </h4>

          <label>Transporteur</label>
          <input
            name="carrier_name"
            type="text"
            maxlength="180"
            value="${escapeHTML(shipment.carrier_name || "")}"
            placeholder="Nom du transporteur"
            style="width:100%;box-sizing:border-box;padding:11px;margin:7px 0 13px"
          >

          <label>Mode de transport</label>
          <select
            name="transport_mode"
            required
            style="width:100%;box-sizing:border-box;padding:11px;margin:7px 0 13px"
          >
            <option value="">Choisir le transport</option>
            ${Object.entries(MODES).map(([key, label]) => `
              <option
                value="${key}"
                ${shipment.transport_mode === key ? "selected" : ""}
              >
                ${label}
              </option>
            `).join("")}
          </select>

          <label>Frais d'expédition</label>
          <input
            name="shipping_cost"
            type="number"
            min="0"
            step="0.01"
            required
            value="${escapeHTML(shipment.shipping_cost ?? 0)}"
            placeholder="Montant"
            style="width:100%;box-sizing:border-box;padding:11px;margin:7px 0 13px"
          >

          <label>Devise</label>
          <select
            name="shipping_currency"
            required
            style="width:100%;box-sizing:border-box;padding:11px;margin:7px 0 13px"
          >
            ${CURRENCIES.map(currency => `
              <option
                value="${currency}"
                ${(shipment.shipping_currency || "USD") === currency ? "selected" : ""}
              >
                ${currency}
              </option>
            `).join("")}
          </select>

          <label>Délai minimum estimé (jours)</label>
          <input
            name="estimated_delivery_min_days"
            type="number"
            min="0"
            max="365"
            step="1"
            value="${escapeHTML(shipment.estimated_delivery_min_days ?? "")}"
            placeholder="Ex. 7"
            style="width:100%;box-sizing:border-box;padding:11px;margin:7px 0 13px"
          >

          <label>Délai maximum estimé (jours)</label>
          <input
            name="estimated_delivery_max_days"
            type="number"
            min="0"
            max="365"
            step="1"
            value="${escapeHTML(shipment.estimated_delivery_max_days ?? "")}"
            placeholder="Ex. 20"
            style="width:100%;box-sizing:border-box;padding:11px;margin:7px 0 13px"
          >

          <label>Numéro de suivi</label>
          <input
            name="tracking_number"
            type="text"
            maxlength="180"
            value="${escapeHTML(shipment.tracking_number || "")}"
            placeholder="Numéro de suivi"
            style="width:100%;box-sizing:border-box;padding:11px;margin:7px 0 13px"
          >

          <label>Lien HTTPS de suivi</label>
          <input
            name="tracking_url"
            type="url"
            maxlength="1000"
            value="${escapeHTML(shipment.tracking_url || "")}"
            placeholder="https://..."
            style="width:100%;box-sizing:border-box;padding:11px;margin:7px 0 13px"
          >

          <label>Statut de l'expédition</label>
          <select
            name="status"
            required
            style="width:100%;box-sizing:border-box;padding:11px;margin:7px 0 13px"
          >
            ${Object.entries(STATUSES).map(([key, label]) => `
              <option
                value="${key}"
                ${shipment.status === key ? "selected" : ""}
              >
                ${label}
              </option>
            `).join("")}
          </select>

          <label>Pays de départ</label>
          <input
            name="origin_country"
            type="text"
            maxlength="100"
            value="${escapeHTML(shipment.origin_country || "")}"
            placeholder="Pays de départ"
            style="width:100%;box-sizing:border-box;padding:11px;margin:7px 0 13px"
          >

          <label>Pays de destination</label>
          <input
            name="destination_country"
            type="text"
            maxlength="100"
            value="${escapeHTML(shipment.destination_country || "")}"
            placeholder="Pays de destination"
            style="width:100%;box-sizing:border-box;padding:11px;margin:7px 0 13px"
          >

          <label>Informations complémentaires</label>
          <textarea
            name="shipping_notes"
            maxlength="3000"
            rows="3"
            placeholder="Informations sur le transport, la douane ou la livraison"
            style="width:100%;box-sizing:border-box;padding:11px;margin:7px 0 13px"
          >${escapeHTML(shipment.shipping_notes || "")}</textarea>

          <button
            type="submit"
            style="
              width:100%;
              background:#092746;
              color:white;
              border:0;
              padding:13px;
              border-radius:8px;
              font-weight:700;
              cursor:pointer;
            "
          >
            Enregistrer les informations
          </button>

          <div class="globexaShipmentMessage"></div>
        </form>
      `;
    }

    /* ======================================================
       4. CHOIX DU TRANSITAIRE PAR L'ACHETEUR
       ====================================================== */

    function renderForwarderForm(shipment) {
      const user = currentUser();

      if (!user || shipment.buyer_id !== user.id) {
        return "";
      }

      return `
        <form
          class="globexaForwarderForm"
          data-shipment-id="${escapeHTML(shipment.id)}"
          style="
            background:#fff7ed;
            border:1px solid #fed7aa;
            padding:15px;
            border-radius:10px;
            margin-top:16px;
          "
        >
          <h4 style="color:#092746;margin-top:0">
            Choisir mon propre transitaire
          </h4>

          <p style="font-size:13px;color:#475569">
            Vous pouvez utiliser votre société de transport
            ou votre transitaire habituel.
          </p>

          <label>Nom du transitaire</label>
          <input
            type="text"
            name="forwarder_name"
            maxlength="180"
            required
            value="${escapeHTML(shipment.forwarder_name || "")}"
            placeholder="Nom de votre transitaire"
            style="width:100%;box-sizing:border-box;padding:11px;margin:7px 0 13px"
          >

          <button
            type="submit"
            style="
              width:100%;
              background:#f28c28;
              color:white;
              border:0;
              padding:12px;
              border-radius:8px;
              font-weight:700;
              cursor:pointer;
            "
          >
            Enregistrer mon transitaire
          </button>

          <div class="globexaForwarderMessage"></div>
        </form>
      `;
    }

    /* ======================================================
       5. CARTE D'EXPÉDITION
       ====================================================== */

    function shipmentCard(shipment) {
      const trackingURL = String(
        shipment.tracking_url || ""
      ).trim();

      const safeTrackingURL =
        /^https:\/\/[^\s]+$/i.test(trackingURL)
          ? trackingURL
          : "";

      const minDays = shipment.estimated_delivery_min_days;
      const maxDays = shipment.estimated_delivery_max_days;

      let deliveryText = "À déterminer";

      if (minDays != null && maxDays != null) {
        deliveryText = `${minDays} à ${maxDays} jours`;
      } else if (minDays != null) {
        deliveryText = `À partir de ${minDays} jours`;
      } else if (maxDays != null) {
        deliveryText = `Jusqu'à ${maxDays} jours`;
      }

      return `
        <article style="
          background:#ffffff;
          border:1px solid #dbe3ec;
          border-radius:13px;
          padding:16px;
          margin:15px 0;
          box-shadow:0 3px 12px rgba(9,39,70,.06);
        ">

          <div style="
            display:flex;
            justify-content:space-between;
            align-items:center;
            flex-wrap:wrap;
            gap:10px;
          ">
            <h3 style="margin:0;color:#092746">
              Expédition internationale
            </h3>

            <span style="
              background:#fff3e8;
              color:#c45b08;
              padding:7px 11px;
              border-radius:20px;
              font-size:12px;
              font-weight:700;
            ">
              ${escapeHTML(STATUSES[shipment.status] || shipment.status)}
            </span>
          </div>

          <hr style="
            border:0;
            border-top:1px solid #e5e7eb;
            margin:15px 0;
          ">

          <p>
            <strong>Référence commande :</strong><br>
            ${escapeHTML(shipment.order_id)}
          </p>

          <p>
            <strong>Transitaire :</strong><br>
            ${escapeHTML(shipment.forwarder_name || "Pas encore choisi")}
          </p>

          <p>
            <strong>Transporteur :</strong><br>
            ${escapeHTML(shipment.carrier_name || "À déterminer")}
          </p>

          <p>
            <strong>Mode de transport :</strong><br>
            ${escapeHTML(MODES[shipment.transport_mode] || "À déterminer")}
          </p>

          <p>
            <strong>Frais d'expédition :</strong><br>
            ${formatAmount(shipment.shipping_cost, shipment.shipping_currency)}
          </p>

          <p>
            <strong>Délai estimé :</strong><br>
            ${escapeHTML(deliveryText)}
          </p>

          <p>
            <strong>Numéro de suivi :</strong><br>
            ${escapeHTML(shipment.tracking_number || "Non disponible")}
          </p>

          <p>
            <strong>Pays de départ :</strong><br>
            ${escapeHTML(shipment.origin_country || "Non renseigné")}
          </p>

          <p>
            <strong>Pays de destination :</strong><br>
            ${escapeHTML(shipment.destination_country || "Non renseigné")}
          </p>

          <p>
            <strong>Date d'expédition :</strong><br>
            ${escapeHTML(formatDate(shipment.shipped_at))}
          </p>

          <p>
            <strong>Date de livraison :</strong><br>
            ${escapeHTML(formatDate(shipment.delivered_at))}
          </p>

          ${shipment.shipping_notes ? `
            <div style="
              background:#f8fafc;
              border-radius:8px;
              padding:12px;
              margin:12px 0;
            ">
              <strong>Informations complémentaires</strong>
              <p style="white-space:pre-wrap;margin-bottom:0">
                ${escapeHTML(shipment.shipping_notes)}
              </p>
            </div>
          ` : ""}

          ${safeTrackingURL ? `
            <p>
              <a
                href="${escapeHTML(safeTrackingURL)}"
                target="_blank"
                rel="noopener noreferrer"
                style="
                  color:#e87512;
                  font-weight:700;
                  text-decoration:underline;
                "
              >
                Consulter le suivi du transporteur
              </a>
            </p>
          ` : ""}

          ${renderProgress(shipment.status)}

          ${renderForwarderForm(shipment)}

          ${renderUpdateForm(shipment)}

        </article>
      `;
    }

    /* ======================================================
       6. CHARGEMENT DES EXPÉDITIONS
       ====================================================== */

    async function loadLogistics() {
      if (loading) return;

      loading = true;

      container.innerHTML = `
        <div class="panel">
          <p>Chargement des expéditions...</p>
        </div>
      `;

      try {
        const user = currentUser();

        if (!user) {
          container.innerHTML = `
            <div class="panel">
              <h3 style="color:#092746">
                Transport international
              </h3>
              <p>
                Connectez-vous pour consulter vos expéditions,
                choisir votre transitaire et suivre vos commandes.
              </p>
            </div>
          `;
          return;
        }

        const result = await supabase
          .from("shipments")
          .select(`
            id,
            order_id,
            buyer_id,
            seller_id,
            carrier_name,
            forwarder_name,
            tracking_number,
            tracking_url,
            origin_country,
            destination_country,
            status,
            shipped_at,
            delivered_at,
            created_at,
            updated_at,
            transport_mode,
            shipping_cost,
            shipping_currency,
            estimated_delivery_min_days,
            estimated_delivery_max_days,
            shipping_notes
          `)
          .order("created_at", { ascending: false });

        if (result.error) throw result.error;

        const shipments = result.data || [];

        if (!shipments.length) {
          container.innerHTML = `
            ${pageNotice ? showMessage(pageNotice, "success") : ""}

            <div class="panel">
              <h3 style="color:#092746">
                Aucune expédition pour le moment
              </h3>

              <p>
                Une expédition apparaîtra automatiquement
                lorsqu'une commande sera créée.
              </p>

              <p>
                Vous pourrez ensuite consulter son suivi,
                choisir votre transitaire ou gérer le transport
                selon votre rôle.
              </p>

              <button
                type="button"
                id="globexaLogisticsRefresh"
                style="
                  background:#092746;
                  color:white;
                  border:0;
                  padding:11px 16px;
                  border-radius:7px;
                  cursor:pointer;
                "
              >
                Actualiser
              </button>
            </div>
          `;
          return;
        }

        container.innerHTML = `
          ${pageNotice ? showMessage(pageNotice, "success") : ""}

          <div class="panel">
            <h3 style="color:#092746">
              Mes expéditions
            </h3>

            <p>
              Consultez les informations de transport
              liées à vos commandes.
            </p>

            <p>
              Nombre d'expéditions :
              <strong>${shipments.length}</strong>
            </p>

            <button
              type="button"
              id="globexaLogisticsRefresh"
              style="
                background:#092746;
                color:white;
                border:0;
                padding:11px 16px;
                border-radius:7px;
                cursor:pointer;
                font-weight:700;
              "
            >
              Actualiser les expéditions
            </button>
          </div>

          ${shipments.map(shipmentCard).join("")}
        `;

        pageNotice = "";

      } catch (error) {
        console.error("GLOBEXA Logistique :", error);

        container.innerHTML = `
          <div class="panel">
            <h3 style="color:#092746">
              Logistique momentanément indisponible
            </h3>

            <p style="color:#b91c1c">
              ${escapeHTML(error.message || "Erreur de chargement.")}
            </p>

            <button
              type="button"
              id="globexaLogisticsRetry"
              style="
                background:#092746;
                color:white;
                border:0;
                padding:11px 16px;
                border-radius:7px;
                cursor:pointer;
              "
            >
              Réessayer
            </button>
          </div>
        `;

      } finally {
        loading = false;
      }
    }

    /* ======================================================
       7. ENREGISTRER LE TRANSITAIRE DE L'ACHETEUR
       ====================================================== */

    async function saveForwarder(form) {
      const user = currentUser();

      if (!user) {
        throw new Error("Connectez-vous pour choisir un transitaire.");
      }

      const data = new FormData(form);

      const forwarderName = String(
        data.get("forwarder_name") || ""
      ).trim();

      if (!forwarderName) {
        throw new Error("Indiquez le nom de votre transitaire.");
      }

      if (forwarderName.length > 180) {
        throw new Error("Le nom du transitaire est trop long.");
      }

      const result = await supabase
        .from("shipments")
        .update({
          forwarder_name: forwarderName
        })
        .eq("id", form.dataset.shipmentId)
        .eq("buyer_id", user.id)
        .select("id");

      if (result.error) throw result.error;

      if (!result.data || result.data.length === 0) {
        throw new Error(
          "Modification refusée. Vérifiez que cette expédition vous appartient."
        );
      }
    }

    /* ======================================================
       8. ENREGISTRER LE TRANSPORT
       ====================================================== */

    async function saveShipmentUpdate(form) {
      const user = currentUser();

      if (!user || !(isAdmin() || isSupplier())) {
        throw new Error(
          "Cette action est réservée aux fournisseurs autorisés et aux administrateurs."
        );
      }

      const data = new FormData(form);

      const carrierName = String(
        data.get("carrier_name") || ""
      ).trim();

      const trackingNumber = String(
        data.get("tracking_number") || ""
      ).trim();

      const trackingURL = String(
        data.get("tracking_url") || ""
      ).trim();

      const transportMode = String(
        data.get("transport_mode") || ""
      ).trim();

      const status = String(
        data.get("status") || ""
      ).trim();

      const shippingCostRaw = String(
        data.get("shipping_cost") ?? ""
      ).trim();

      const shippingCurrency = String(
        data.get("shipping_currency") || "USD"
      ).trim().toUpperCase();

      const minDaysRaw = String(
        data.get("estimated_delivery_min_days") ?? ""
      ).trim();

      const maxDaysRaw = String(
        data.get("estimated_delivery_max_days") ?? ""
      ).trim();

      const originCountry = String(
        data.get("origin_country") || ""
      ).trim();

      const destinationCountry = String(
        data.get("destination_country") || ""
      ).trim();

      const shippingNotes = String(
        data.get("shipping_notes") || ""
      ).trim();

      const shippingCost = Number(shippingCostRaw);

      const minDays = minDaysRaw === ""
        ? null
        : Number(minDaysRaw);

      const maxDays = maxDaysRaw === ""
        ? null
        : Number(maxDaysRaw);

      if (!Object.prototype.hasOwnProperty.call(MODES, transportMode)) {
        throw new Error("Choisissez un mode de transport valide.");
      }

      if (!Object.prototype.hasOwnProperty.call(STATUSES, status)) {
        throw new Error("Le statut sélectionné n'est pas valide.");
      }

      if (
        shippingCostRaw === "" ||
        !Number.isFinite(shippingCost) ||
        shippingCost < 0
      ) {
        throw new Error("Indiquez des frais d'expédition valides.");
      }

      if (!CURRENCIES.includes(shippingCurrency)) {
        throw new Error("La devise sélectionnée n'est pas valide.");
      }

      if (
        minDays !== null &&
        (!Number.isInteger(minDays) || minDays < 0 || minDays > 365)
      ) {
        throw new Error("Le délai minimum doit être compris entre 0 et 365 jours.");
      }

      if (
        maxDays !== null &&
        (!Number.isInteger(maxDays) || maxDays < 0 || maxDays > 365)
      ) {
        throw new Error("Le délai maximum doit être compris entre 0 et 365 jours.");
      }

      if (
        minDays !== null &&
        maxDays !== null &&
        maxDays < minDays
      ) {
        throw new Error(
          "Le délai maximum ne peut pas être inférieur au délai minimum."
        );
      }

      if (
        trackingURL &&
        !/^https:\/\/[^\s]+$/i.test(trackingURL)
      ) {
        throw new Error("Le lien de suivi doit commencer par https://.");
      }

      if (carrierName.length > 180 || trackingNumber.length > 180) {
        throw new Error("Un des champs dépasse la longueur autorisée.");
      }

      if (originCountry.length > 100 || destinationCountry.length > 100) {
        throw new Error("Le nom d'un pays est trop long.");
      }

      if (shippingNotes.length > 3000) {
        throw new Error("Les informations complémentaires sont trop longues.");
      }

      const updateData = {
        carrier_name: carrierName || null,
        tracking_number: trackingNumber || null,
        tracking_url: trackingURL || null,
        transport_mode: transportMode,
        shipping_cost: shippingCost,
        shipping_currency: shippingCurrency,
        estimated_delivery_min_days: minDays,
        estimated_delivery_max_days: maxDays,
        origin_country: originCountry || null,
        destination_country: destinationCountry || null,
        shipping_notes: shippingNotes || null,
        status
      };

      if (status !== "preparing") {
        updateData.shipped_at = new Date().toISOString();
      }

      if (status === "delivered") {
        updateData.delivered_at = new Date().toISOString();
      }

      let query = supabase
        .from("shipments")
        .update(updateData)
        .eq("id", form.dataset.shipmentId);

      if (!isAdmin()) {
        query = query.eq("seller_id", user.id);
      }

      const result = await query.select("id");

      if (result.error) throw result.error;

      if (!result.data || result.data.length === 0) {
        throw new Error(
          "Mise à jour refusée. Vérifiez vos droits et l'expédition concernée."
        );
      }
    }

    /* ======================================================
       9. ÉVÉNEMENTS ET BOUTONS
       ====================================================== */

    container.addEventListener("click", async event => {
      const button = event.target.closest(
        "#globexaLogisticsRefresh, #globexaLogisticsRetry"
      );

      if (!button) return;

      await loadLogistics();
    });

    container.addEventListener("submit", async event => {
      const forwarderForm = event.target.closest(
        ".globexaForwarderForm"
      );

      const updateForm = event.target.closest(
        ".globexaShipmentUpdateForm"
      );

      const form = forwarderForm || updateForm;

      if (!form) return;

      event.preventDefault();

      const button = form.querySelector(
        "button[type='submit']"
      );

      const originalText = button?.textContent || "Enregistrer";

      if (button) {
        button.disabled = true;
        button.textContent = "Enregistrement...";
      }

      const messageContainer = form.querySelector(
        forwarderForm
          ? ".globexaForwarderMessage"
          : ".globexaShipmentMessage"
      );

      try {
        if (forwarderForm) {
          await saveForwarder(form);
          pageNotice = "Votre choix de transitaire a été enregistré.";
        } else {
          await saveShipmentUpdate(form);
          pageNotice = "Les informations de transport ont été enregistrées.";
        }

        await loadLogistics();

      } catch (error) {
        console.error("GLOBEXA mise à jour logistique :", error);

        if (messageContainer) {
          messageContainer.innerHTML = showMessage(
            error.message || "Impossible d'enregistrer les informations.",
            "error"
          );
        }

        if (button) {
          button.disabled = false;
          button.textContent = originalText;
        }
      }
    });

    /* ======================================================
       10. AUTHENTIFICATION ET INITIALISATION
       ====================================================== */

    if (supabase.auth?.onAuthStateChange) {
      supabase.auth.onAuthStateChange(() => {
        window.setTimeout(() => {
          loadLogistics();
        }, 150);
      });
    }

    window.GLOBEXA_REFRESH_LOGISTICS = loadLogistics;

    loadLogistics();

    console.info(
      "GLOBEXA : module logistique international initialisé."
    );
  });
})();
