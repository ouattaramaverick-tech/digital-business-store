
/* ==========================================================
   GLOBEXA — CODE 10 : LOGISTIQUE ET TRANSPORT INTERNATIONAL
   Fichier : logistics.js

   Table Supabase utilisée : shipments

   Fonctions :
   - Afficher les expéditions accessibles à l'utilisateur.
   - Permettre à l'acheteur de choisir son transitaire.
   - Permettre au fournisseur ou à l'administrateur
     de renseigner les informations de suivi.
   - Consulter le numéro et le lien de suivi.

   Important :
   - Les autorisations finales dépendent des règles RLS Supabase.
   - Ce module ne crée pas de faux transitaires ni de fausses
     informations de suivi.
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
      console.warn("GLOBEXA Logistique : module indisponible.");
      return;
    }

    if (container.dataset.globexaLogisticsReady === "true") {
      return;
    }

    container.dataset.globexaLogisticsReady = "true";

    const STATUS_LABELS = {
      pending: "En attente",
      preparing: "En préparation",
      shipped: "Expédié",
      in_transit: "En transit",
      customs: "En douane",
      delivered: "Livré",
      exception: "Incident",
      cancelled: "Annulé"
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

    function canManageShipments() {
      return isAdmin() || isSupplier();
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

    function statusLabel(status) {
      return STATUS_LABELS[status] ||
        String(status || "Non renseigné");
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
              Expédition
            </h3>

            <span style="
              display:inline-block;
              background:#fff3e8;
              color:#c45b08;
              padding:6px 10px;
              border-radius:20px;
              font-size:13px;
              font-weight:700;
            ">
              ${escapeHTML(statusLabel(shipment.status))}
            </span>
          </div>

          <hr style="border:0;border-top:1px solid #e5e7eb;margin:14px 0">

          <p>
            <strong>Commande :</strong>
            ${escapeHTML(shipment.order_id || "Non renseignée")}
          </p>

          <p>
            <strong>Transporteur :</strong>
            ${escapeHTML(shipment.carrier_name || "À déterminer")}
          </p>

          <p>
            <strong>Transitaire choisi :</strong>
            ${escapeHTML(shipment.forwarder_name || "Pas encore choisi")}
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

          ${
            safeTrackingURL
              ? `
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
              `
              : ""
          }

          ${
            canChooseForwarder
              ? `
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
                  <h4>Choisir mon transitaire</h4>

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
              `
              : ""
          }

          ${
            canUpdateTracking
              ? `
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
                  <h4>Mettre à jour le transport</h4>

                  <label>Transporteur</label>
                  <input
                    name="carrier_name"
                    type="text"
                    maxlength="180"
                    value="${escapeHTML(shipment.carrier_name || "")}"
                    placeholder="Nom du transporteur"
                    style="
                      width:100%;
                      box-sizing:border-box;
                      padding:10px;
                      margin:7px 0 12px;
                    "
                  >

                  <label>Numéro de suivi</label>
                  <input
                    name="tracking_number"
                    type="text"
                    maxlength="180"
                    value="${escapeHTML(shipment.tracking_number || "")}"
                    placeholder="Numéro de suivi"
                    style="
                      width:100%;
                      box-sizing:border-box;
                      padding:10px;
                      margin:7px 0 12px;
                    "
                  >

                  <label>Lien HTTPS de suivi</label>
                  <input
                    name="tracking_url"
                    type="url"
                    maxlength="1000"
                    value="${escapeHTML(shipment.tracking_url || "")}"
                    placeholder="https://..."
                    style="
                      width:100%;
                      box-sizing:border-box;
                      padding:10px;
                      margin:7px 0 12px;
                    "
                  >

                  <label>Statut de l'expédition</label>
                  <select
                    name="status"
                    required
                    style="
                      width:100%;
                      box-sizing:border-box;
                      padding:10px;
                      margin:7px 0 12px;
                    "
                  >
                    ${Object.entries(STATUS_LABELS)
                      .filter(([key]) => key !== "cancelled")
                      .map(([key, label]) => `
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
                    style="
                      width:100%;
                      box-sizing:border-box;
                      padding:10px;
                      margin:7px 0 12px;
                    "
                  >

                  <label>Pays de destination</label>
                  <input
                    name="destination_country"
                    type="text"
                    maxlength="100"
                    value="${escapeHTML(shipment.destination_country || "")}"
                    placeholder="Pays de destination"
                    style="
                      width:100%;
                      box-sizing:border-box;
                      padding:10px;
                      margin:7px 0 12px;
                    "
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
              `
              : ""
          }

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
                et consulter les informations de suivi disponibles.
              </p>
            </div>
          `;
          return;
        }

        container.innerHTML = `
          <div class="panel">
            <h3>Mes expéditions</h3>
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
            <button type="button" id="globexaLogisticsRetry">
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

      const shipmentId = form.dataset.shipmentId;

      const result = await supabase
        .from("shipments")
        .update({
          forwarder_name: forwarderName
        })
        .eq("id", shipmentId)
        .eq("buyer_id", user.id);

      if (result.error) throw result.error;
    }

    async function saveShipmentUpdate(form) {
      const user = currentUser();

      if (!user || !canManageShipments()) {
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

      if (!Object.prototype.hasOwnProperty.call(STATUS_LABELS, status)) {
        throw new Error("Le statut sélectionné n'est pas valide.");
      }

      const updateData = {
        carrier_name: carrierName || null,
        tracking_number: trackingNumber || null,
        tracking_url: trackingURL || null,
        status,
        origin_country: originCountry || null,
        destination_country: destinationCountry || null
      };

      if (status === "shipped" || status === "in_transit") {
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

      const result = await query;

      if (result.error) throw result.error;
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

      const button = form.querySelector("button[type='submit']");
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

    // Actualisation après connexion ou déconnexion.
    supabase.auth.onAuthStateChange(() => {
      window.setTimeout(loadLogistics, 0);
    });

    // Première ouverture du module.
    loadLogistics();

    // Fonction disponible pour les actualisations futures.
    window.GLOBEXA_REFRESH_LOGISTICS = loadLogistics;

    console.info("GLOBEXA : module logistique initialisé.");
  });
})();
