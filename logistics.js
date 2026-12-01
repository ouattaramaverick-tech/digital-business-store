
/* ==========================================================
   GLOBEXA — LOGISTIQUE INTERNATIONALE
   CODE 10.2 — MODE DE TRANSPORT ET FRAIS D’EXPÉDITION
   Fichier complet : logistics.js

   Couleurs :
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

    const STATUSES = {
      preparing: "En préparation",
      picked_up: "Pris en charge",
      in_transit: "En transit",
      customs: "En douane",
      out_for_delivery: "En cours de livraison",
      delivered: "Livré",
      exception: "Incident"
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

    function showMessage(text, type = "info") {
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

    function shipmentCard(shipment) {
      const user = currentUser();

      const isBuyer = Boolean(
        user && shipment.buyer_id === user.id
      );

      const isSeller = Boolean(
        user && shipment.seller_id === user.id
      );

      const canChooseForwarder = isBuyer;

      const canUpdateTracking =
        isAdmin() || (isSupplier() && isSeller);

      const trackingURL = String(
        shipment.tracking_url || ""
      ).trim();

      const safeTrackingURL =
        /^https:\/\/[^\s]+$/i.test(trackingURL)
          ? trackingURL
          : "";

      return `
        <article style="
          background:#fff;
          border:1px solid #dbe3ec;
          border-radius:12px;
          padding:16px;
          margin:14px 0;
          box-shadow:0 3px 12px rgba(9,39,70,.05);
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
              padding:6px 10px;
              border-radius:20px;
              font-size:13px;
              font-weight:700;
            ">
              ${escapeHTML(
                STATUSES[shipment.status] ||
                shipment.status ||
                "Non renseigné"
              )}
            </span>
          </div>

          <hr style="
            border:0;
            border-top:1px solid #e5e7eb;
            margin:14px 0;
          ">

          <p>
            <strong>Commande :</strong>
            ${escapeHTML(shipment.order_id || "Non renseignée")}
          </p>

          <p>
            <strong>Transitaire choisi :</strong>
            ${escapeHTML(shipment.forwarder_name || "Pas encore choisi")}
          </p>

          <p>
            <strong>Transporteur :</strong>
            ${escapeHTML(shipment.carrier_name || "À déterminer")}
          </p>

          <p>
            <strong>Mode de transport :</strong>
            ${escapeHTML(({air:"Aérien",sea:"Maritime",road:"Routier"})[shipment.transport_mode] || "À déterminer")}
          </p>

          <p>
            <strong>Frais d'expédition :</strong>
            ${shipment.shipping_cost == null ? "À déterminer" : escapeHTML(Number(shipment.shipping_cost).toLocaleString("fr-FR")) + " " + escapeHTML(shipment.shipping_currency || "USD")}
          </p>

          <p>
            <strong>Délai estimé :</strong>
            ${shipment.estimated_delivery_days == null ? "À déterminer" : escapeHTML(shipment.estimated_delivery_days) + " jour(s)"}
          </p>

          <p>
            <strong>Numéro de suivi :</strong>
            ${escapeHTML(shipment.tracking_number || "Non disponible")}
          </p>

          <p>
            <strong>Pays de départ :</strong>
            ${escapeHTML(shipment.origin_country || "Non renseigné")}
          </p>

          <p>
            <strong>Pays de destination :</strong>
            ${escapeHTML(shipment.destination_country || "Non renseigné")}
          </p>

          <p>
            <strong>Date d'expédition :</strong>
            ${escapeHTML(formatDate(shipment.shipped_at))}
          </p>

          <p>
            <strong>Date de livraison :</strong>
            ${escapeHTML(formatDate(shipment.delivered_at))}
          </p>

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

          ${canChooseForwarder ? `
            <form
              class="globexaForwarderForm"
              data-shipment-id="${escapeHTML(shipment.id)}"
              style="
                background:#f8fafc;
                padding:13px;
                border-radius:9px;
                margin-top:15px;
              "
            >
              <h4 style="color:#092746">
                Choisir mon transitaire
              </h4>

              <label>
                Nom du transitaire ou de votre société de transport
              </label>

              <input
                type="text"
                name="forwarder_name"
                maxlength="180"
                required
                value="${escapeHTML(shipment.forwarder_name || "")}"
                placeholder="Nom de votre transitaire"
                style="
                  width:100%;
                  box-sizing:border-box;
                  padding:11px;
                  margin:8px 0;
                "
              >

              <button
                type="submit"
                style="
                  background:#f28c28;
                  color:white;
                  border:0;
                  padding:11px 16px;
                  border-radius:7px;
                  font-weight:700;
                  cursor:pointer;
                "
              >
                Enregistrer mon choix
              </button>

              <div class="globexaForwarderMessage"></div>
            </form>
          ` : ""}

          ${canUpdateTracking ? `
            <form
              class="globexaShipmentUpdateForm"
              data-shipment-id="${escapeHTML(shipment.id)}"
              style="
                background:#f8fafc;
                padding:13px;
                border-radius:9px;
                margin-top:15px;
              "
            >
              <h4 style="color:#092746">
                Mettre à jour le transport
              </h4>

              <label>Transporteur</label>

              <input
                name="carrier_name"
                type="text"
                maxlength="180"
                value="${escapeHTML(shipment.carrier_name || "")}"
                placeholder="Nom du transporteur"
                style="width:100%;box-sizing:border-box;padding:10px;margin:7px 0 12px"
              >

              <label>Mode de transport</label>

              <select
                name="transport_mode"
                required
                style="width:100%;box-sizing:border-box;padding:10px;margin:7px 0 12px"
              >
                <option value="">Choisir le mode</option>
                <option value="air" ${shipment.transport_mode === "air" ? "selected" : ""}>Aérien</option>
                <option value="sea" ${shipment.transport_mode === "sea" ? "selected" : ""}>Maritime</option>
                <option value="road" ${shipment.transport_mode === "road" ? "selected" : ""}>Routier</option>
              </select>

              <label>Frais d'expédition</label>
              <input
                name="shipping_cost"
                type="number"
                min="0"
                step="0.01"
                value="${escapeHTML(shipment.shipping_cost ?? "")}"
                placeholder="Montant"
                style="width:100%;box-sizing:border-box;padding:10px;margin:7px 0 12px"
              >

              <label>Devise des frais</label>
              <select
                name="shipping_currency"
                style="width:100%;box-sizing:border-box;padding:10px;margin:7px 0 12px"
              >
                ${["USD","EUR","CNY","XOF"].map(currency => `<option value="${currency}" ${(shipment.shipping_currency || "USD") === currency ? "selected" : ""}>${currency}</option>`).join("")}
              </select>

              <label>Délai estimé (en jours)</label>
              <input
                name="estimated_delivery_days"
                type="number"
                min="1"
                max="365"
                step="1"
                value="${escapeHTML(shipment.estimated_delivery_days ?? "")}"
                placeholder="Ex. 15"
                style="width:100%;box-sizing:border-box;padding:10px;margin:7px 0 12px"
              >

              <label>Numéro de suivi</label>

              <input
                name="tracking_number"
                type="text"
                maxlength="180"
                value="${escapeHTML(shipment.tracking_number || "")}"
                placeholder="Numéro de suivi"
                style="width:100%;box-sizing:border-box;padding:10px;margin:7px 0 12px"
              >

              <label>Lien HTTPS de suivi</label>

              <input
                name="tracking_url"
                type="url"
                maxlength="1000"
                value="${escapeHTML(shipment.tracking_url || "")}"
                placeholder="https://..."
                style="width:100%;box-sizing:border-box;padding:10px;margin:7px 0 12px"
              >

              <label>Statut de l'expédition</label>

              <select
                name="status"
                required
                style="width:100%;box-sizing:border-box;padding:10px;margin:7px 0 12px"
              >
                ${Object.entries(STATUSES).map(([key, label]) => `
                  <option
                    value="${escapeHTML(key)}"
                    ${shipment.status === key ? "selected" : ""}
                  >
                    ${escapeHTML(label)}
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
                style="width:100%;box-sizing:border-box;padding:10px;margin:7px 0 12px"
              >

              <label>Pays de destination</label>

              <input
                name="destination_country"
                type="text"
                maxlength="100"
                value="${escapeHTML(shipment.destination_country || "")}"
                placeholder="Pays de destination"
                style="width:100%;box-sizing:border-box;padding:10px;margin:7px 0 12px"
              >

              <button
                type="submit"
                style="
                  background:#092746;
                  color:white;
                  border:0;
                  padding:11px 16px;
                  border-radius:7px;
                  font-weight:700;
                  cursor:pointer;
                "
              >
                Enregistrer le suivi
              </button>

              <div class="globexaShipmentMessage"></div>
            </form>
          ` : ""}

        </article>
      `;
    }

    async function loadLogistics() {
      if (loading) return;

      loading = true;
      container.innerHTML = "<p>Chargement des expéditions...</p>";

      try {
        const user = currentUser();

        if (!user) {
          container.innerHTML = `
            <div class="panel">
              <h3>Transport international</h3>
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
            transport_mode,
            shipping_cost,
            shipping_currency,
            estimated_delivery_days,
            origin_country,
            destination_country,
            status,
            shipped_at,
            delivered_at,
            created_at
          `)
          .order("created_at", { ascending: false });

        if (result.error) throw result.error;

        const shipments = result.data || [];

        if (!shipments.length) {
          container.innerHTML = `
            <div class="panel">
              <h3>Aucune expédition pour le moment</h3>

              <p>
                Lorsqu'une expédition sera créée pour l'une de
                vos commandes, ses informations apparaîtront ici.
              </p>

              <p>
                Vous pourrez alors choisir votre transitaire
                et consulter les informations de suivi.
              </p>
            </div>
          `;
          return;
        }

        container.innerHTML = `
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
          </div>

          ${shipments.map(shipmentCard).join("")}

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
        `;

      } catch (error) {
        console.error("GLOBEXA Logistique :", error);

        container.innerHTML = `
          <div class="panel">
            <h3>Logistique momentanément indisponible</h3>

            <p class="message error">
              ${escapeHTML(error.message || "Erreur de chargement.")}
            </p>

            <button
              type="button"
              id="globexaLogisticsRetry"
            >
              Réessayer
            </button>
          </div>
        `;

      } finally {
        loading = false;
      }
    }

    async function saveForwarder(form) {
      const user = currentUser();

      if (!user) {
        throw new Error("Connectez-vous pour choisir un transitaire.");
      }

      const formData = new FormData(form);

      const forwarderName = String(
        formData.get("forwarder_name") || ""
      ).trim();

      if (!forwarderName) {
        throw new Error("Indiquez le nom de votre transitaire.");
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

      if (!result.data || !result.data.length) {
        throw new Error(
          "Aucune expédition modifiable trouvée. Vérifiez les autorisations."
        );
      }
    }

    async function saveShipmentUpdate(form) {
      const user = currentUser();

      if (!user || !(isAdmin() || isSupplier())) {
        throw new Error(
          "Cette action est réservée aux fournisseurs autorisés et aux administrateurs."
        );
      }

      const formData = new FormData(form);

      const carrierName = String(
        formData.get("carrier_name") || ""
      ).trim();

      const trackingNumber = String(
        formData.get("tracking_number") || ""
      ).trim();

      const trackingURL = String(
        formData.get("tracking_url") || ""
      ).trim();

      const status = String(
        formData.get("status") || ""
      ).trim();

      const transportMode = String(
        formData.get("transport_mode") || ""
      ).trim();

      const shippingCostRaw = String(
        formData.get("shipping_cost") ?? ""
      ).trim();

      const shippingCurrency = String(
        formData.get("shipping_currency") || "USD"
      ).trim().toUpperCase();

      const estimatedDaysRaw = String(
        formData.get("estimated_delivery_days") ?? ""
      ).trim();

      const shippingCost = shippingCostRaw === "" ? null : Number(shippingCostRaw);
      const estimatedDays = estimatedDaysRaw === "" ? null : Number(estimatedDaysRaw);

      const originCountry = String(
        formData.get("origin_country") || ""
      ).trim();

      const destinationCountry = String(
        formData.get("destination_country") || ""
      ).trim();

      if (
        trackingURL &&
        !/^https:\/\/[^\s]+$/i.test(trackingURL)
      ) {
        throw new Error(
          "Le lien de suivi doit commencer par https://."
        );
      }

      if (!Object.prototype.hasOwnProperty.call(STATUSES, status)) {
        throw new Error("Le statut sélectionné n'est pas valide.");
      }

      if (!["air", "sea", "road"].includes(transportMode)) {
        throw new Error("Choisissez un mode de transport valide.");
      }

      if (shippingCost !== null && (!Number.isFinite(shippingCost) || shippingCost < 0)) {
        throw new Error("Les frais d'expédition doivent être un montant positif.");
      }

      if (!["USD", "EUR", "CNY", "XOF"].includes(shippingCurrency)) {
        throw new Error("La devise des frais n'est pas valide.");
      }

      if (estimatedDays !== null && (!Number.isInteger(estimatedDays) || estimatedDays < 1 || estimatedDays > 365)) {
        throw new Error("Le délai estimé doit être compris entre 1 et 365 jours.");
      }

      const updateData = {
        carrier_name: carrierName || null,
        tracking_number: trackingNumber || null,
        tracking_url: trackingURL || null,
        transport_mode: transportMode,
        shipping_cost: shippingCost,
        shipping_currency: shippingCurrency,
        estimated_delivery_days: estimatedDays,
        status,
        origin_country: originCountry || null,
        destination_country: destinationCountry || null
      };

      if (status === "picked_up" || status === "in_transit") {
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

      if (!result.data || !result.data.length) {
        throw new Error(
          "Mise à jour refusée. Vérifiez les droits du compte et l'expédition."
        );
      }
    }

    container.addEventListener("click", async event => {
      const refreshButton = event.target.closest(
        "#globexaLogisticsRefresh, #globexaLogisticsRetry"
      );

      if (refreshButton) {
        await loadLogistics();
      }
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
        } else {
          await saveShipmentUpdate(form);
        }

        if (messageContainer) {
          messageContainer.innerHTML = showMessage(
            "Les informations ont été enregistrées.",
            "success"
          );
        }

        await loadLogistics();

      } catch (error) {
        console.error(
          "GLOBEXA mise à jour logistique :",
          error
        );

        if (messageContainer) {
          messageContainer.innerHTML = showMessage(
            error.message ||
              "Impossible d'enregistrer les informations.",
            "error"
          );
        }

        if (button) {
          button.disabled = false;
          button.textContent = originalText;
        }
      }
    });

    if (supabase.auth?.onAuthStateChange) {
      supabase.auth.onAuthStateChange(() => {
        window.setTimeout(loadLogistics, 0);
      });
    }

    window.GLOBEXA_REFRESH_LOGISTICS = loadLogistics;

    loadLogistics();

    console.info(
      "GLOBEXA : module logistique initialisé."
    );
  });
})();
