
/* ==========================================================
   GLOBEXA — CODE 7 : MESSAGERIE
   Fichier : messages.js

   Utilise le client Supabase unique de app.js.
   Tables :
   - conversations
   - conversation_members
   - messages

   RPC :
   - globexa_start_conversation
   ========================================================== */

(() => {
  "use strict";

  /* ======================================================
     1. ENREGISTREMENT DU MODULE
     ====================================================== */

  window.GLOBEXA_MODULES = window.GLOBEXA_MODULES || [];

  window.GLOBEXA_MODULES.push(function (GX) {
    if (!GX || !GX.supabase) {
      console.error("GLOBEXA Messagerie : client Supabase absent.");
      return;
    }

    const db = GX.supabase;

    const state = {
      user: null,
      conversations: [],
      currentConversationId: null,
      channel: null,
      loading: false,
      initialized: false,
      realtimeAvailable: false
    };

    const $ = id => document.getElementById(id);

    /* ==================================================
       2. OUTILS
       ================================================== */

    function escapeHTML(value) {
      return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      })[character]);
    }

    function notify(message, type = "info") {
      if (typeof GX.showToast === "function") {
        GX.showToast(message, type);
        return;
      }

      console.info("GLOBEXA Messagerie :", message);
    }

    function getDate(value) {
      if (!value) return "";

      const date = new Date(value);

      if (Number.isNaN(date.getTime())) return "";

      return date.toLocaleString("fr-FR", {
        dateStyle: "short",
        timeStyle: "short"
      });
    }

    function getInitials(value) {
      const words = String(value || "GLOBEXA")
        .trim()
        .split(/\s+/);

      return words
        .slice(0, 2)
        .map(word => word.charAt(0).toUpperCase())
        .join("");
    }

    function setButtonLoading(button, loading, normalText) {
      if (!button) return;

      button.disabled = loading;
      button.textContent = loading
        ? "Patientez..."
        : normalText;
    }

    function showPanelMessage(container, message, type = "info") {
      if (!container) return;

      container.innerHTML = `
        <div class="gx-message-notice gx-notice-${type}">
          ${escapeHTML(message)}
        </div>
      `;
    }

    /* ==================================================
       3. STYLES
       ================================================== */

    function installStyles() {
      if ($("globexaMessagesStyles")) return;

      const style = document.createElement("style");

      style.id = "globexaMessagesStyles";

      style.textContent = `
        .gx-messages-layout {
          display: grid;
          grid-template-columns: minmax(230px, 320px) minmax(0, 1fr);
          gap: 16px;
          width: 100%;
        }

        .gx-message-card {
          background: #fff;
          border: 1px solid #e3e9ef;
          border-radius: 13px;
          padding: 16px;
          min-width: 0;
        }

        .gx-message-heading {
          color: #092746;
          font-size: 17px;
          font-weight: 800;
          margin: 0 0 14px;
        }

        .gx-message-notice {
          padding: 12px;
          border-radius: 8px;
          margin: 8px 0;
          font-size: 14px;
        }

        .gx-notice-info {
          background: #eef5ff;
          color: #164477;
        }

        .gx-notice-error {
          background: #fff0ef;
          color: #b42318;
        }

        .gx-notice-success {
          background: #eafaf1;
          color: #087443;
        }

        .gx-conversation-list {
          display: grid;
          gap: 8px;
        }

        .gx-conversation-button {
          width: 100%;
          display: block;
          text-align: left;
          padding: 12px;
          border: 1px solid #e4eaf0;
          border-radius: 10px;
          background: #f8fafc;
          cursor: pointer;
          color: #092746;
          font: inherit;
        }

        .gx-conversation-button:hover,
        .gx-conversation-button.active {
          border-color: #f28c28;
          background: #fff7ed;
        }

        .gx-conversation-name {
          display: block;
          font-weight: 700;
          overflow-wrap: anywhere;
        }

        .gx-conversation-date {
          display: block;
          color: #718096;
          font-size: 12px;
          margin-top: 5px;
        }

        .gx-chat-window {
          display: flex;
          flex-direction: column;
          min-height: 430px;
        }

        .gx-chat-header {
          padding-bottom: 12px;
          border-bottom: 1px solid #e8edf2;
        }

        .gx-chat-body {
          flex: 1;
          min-height: 260px;
          max-height: 470px;
          overflow-y: auto;
          padding: 12px 2px;
        }

        .gx-chat-empty {
          text-align: center;
          color: #718096;
          padding: 35px 10px;
        }

        .gx-chat-bubble {
          max-width: 82%;
          width: fit-content;
          padding: 11px 14px;
          margin: 9px 0;
          border-radius: 13px;
          overflow-wrap: anywhere;
          white-space: pre-wrap;
          line-height: 1.5;
        }

        .gx-chat-mine {
          margin-left: auto;
          background: #e7f0ff;
          color: #092746;
          border-bottom-right-radius: 4px;
        }

        .gx-chat-theirs {
          margin-right: auto;
          background: #f0f2f5;
          color: #263445;
          border-bottom-left-radius: 4px;
        }

        .gx-chat-time {
          display: block;
          font-size: 11px;
          color: #718096;
          margin-top: 6px;
        }

        .gx-chat-form {
          display: flex;
          gap: 8px;
          padding-top: 12px;
          border-top: 1px solid #e8edf2;
        }

        .gx-chat-input {
          flex: 1;
          min-width: 0;
          padding: 12px;
          border: 1px solid #d5dee8;
          border-radius: 9px;
          font: inherit;
        }

        .gx-chat-button {
          border: 0;
          border-radius: 9px;
          padding: 11px 17px;
          background: #f28c28;
          color: #fff;
          font-weight: 800;
          cursor: pointer;
        }

        .gx-chat-button:disabled {
          opacity: .55;
          cursor: not-allowed;
        }

        .gx-new-conversation-form {
          display: grid;
          gap: 10px;
        }

        .gx-new-conversation-form select {
          width: 100%;
          padding: 11px;
          border: 1px solid #d5dee8;
          border-radius: 9px;
          font: inherit;
        }

        .gx-message-muted {
          color: #718096;
          font-size: 13px;
        }

        @media(max-width: 720px) {
          .gx-messages-layout {
            grid-template-columns: 1fr;
          }

          .gx-chat-window {
            min-height: 380px;
          }

          .gx-chat-body {
            max-height: 390px;
          }

          .gx-chat-bubble {
            max-width: 92%;
          }
        }
      `;

      document.head.appendChild(style);
    }

    /* ==================================================
       4. UTILISATEUR CONNECTÉ
       ================================================== */

    async function refreshUser() {
      const { data, error } = await db.auth.getUser();

      if (error) throw error;

      state.user = data.user || null;

      return state.user;
    }

    function requireLogin(container) {
      if (state.user) return true;

      showPanelMessage(
        container,
        "Connecte-toi pour accéder à la messagerie.",
        "info"
      );

      return false;
    }

    /* ==================================================
       5. STRUCTURE DE LA MESSAGERIE
       ================================================== */

    function renderMessagingLayout() {
      const listContainer = $("conversationList");
      const chatContainer = $("messagePanel");

      if (listContainer) {
        listContainer.innerHTML = `
          <div class="gx-message-card">
            <h3 class="gx-message-heading">
              Mes conversations
            </h3>

            <div id="gxConversationButtons"
                 class="gx-conversation-list">
              Chargement...
            </div>
          </div>
        `;
      }

      if (chatContainer) {
        chatContainer.innerHTML = `
          <div class="gx-message-card gx-chat-window">
            <div class="gx-chat-empty">
              Sélectionne une conversation pour commencer.
            </div>
          </div>
        `;
      }
    }

    /* ==================================================
       6. NOUVELLE CONVERSATION
       ================================================== */

    async function renderNewConversation() {
      const container = $("gxNewConversation");

      if (!container) return;

      if (!state.user) {
        container.textContent =
          "Connecte-toi pour contacter un fournisseur.";
        return;
      }

      container.innerHTML = `
        <div class="gx-message-card">
          <h3 class="gx-message-heading">
            Contacter un fournisseur
          </h3>

          <form id="gxNewConversationForm"
                class="gx-new-conversation-form">

            <label for="gxSupplierSelect">
              Choisir un fournisseur
            </label>

            <select id="gxSupplierSelect" required>
              <option value="">Chargement des fournisseurs...</option>
            </select>

            <label for="gxConversationSubject">
              Sujet de la discussion
            </label>

            <input
              id="gxConversationSubject"
              class="gx-chat-input"
              maxlength="150"
              placeholder="Exemple : Demande de prix"
            >

            <button
              type="submit"
              class="gx-chat-button"
              id="gxStartConversationButton">
              Démarrer la discussion
            </button>
          </form>
        </div>
      `;

      const select = $("gxSupplierSelect");

      const { data, error } = await db
        .from("stores")
        .select("owner_id, name, country")
        .eq("status", "active")
        .order("name")
        .limit(100);

      if (error) {
        console.error("GLOBEXA fournisseurs messagerie :", error);

        select.innerHTML = `
          <option value="">
            Impossible de charger les fournisseurs
          </option>
        `;

        return;
      }

      const suppliers = (data || []).filter(store =>
        store.owner_id !== state.user.id
      );

      if (!suppliers.length) {
        select.innerHTML = `
          <option value="">
            Aucun fournisseur disponible
          </option>
        `;

        return;
      }

      select.innerHTML = `
        <option value="">Sélectionner un fournisseur</option>

        ${suppliers.map(store => `
          <option value="${escapeHTML(store.owner_id)}">
            ${escapeHTML(store.name)}
            ${store.country
              ? " — " + escapeHTML(store.country)
              : ""}
          </option>
        `).join("")}
      `;

      $("gxNewConversationForm").addEventListener(
        "submit",
        createConversation
      );
    }

    async function createConversation(event) {
      event.preventDefault();

      const supplierId = $("gxSupplierSelect")?.value;

      const subject =
        $("gxConversationSubject")?.value.trim() || null;

      const button = $("gxStartConversationButton");

      if (!supplierId) {
        notify("Choisis un fournisseur.", "error");
        return;
      }

      if (supplierId === state.user.id) {
        notify(
          "Tu ne peux pas démarrer une conversation avec toi-même.",
          "error"
        );
        return;
      }

      setButtonLoading(
        button,
        true,
        "Démarrer la discussion"
      );

      try {
        const { data, error } = await db.rpc(
          "globexa_start_conversation",
          {
            p_other_user_id: supplierId,
            p_related_product_id: null,
            p_related_order_id: null,
            p_subject: subject
          }
        );

        if (error) throw error;

        let conversationId = null;

        if (typeof data === "string") {
          conversationId = data;
        } else if (Array.isArray(data)) {
          conversationId = data[0]?.id || data[0]?.conversation_id;
        } else if (data && typeof data === "object") {
          conversationId =
            data.id ||
            data.conversation_id ||
            data.start_conversation;
        }

        if (!conversationId) {
          await loadConversations();

          notify(
            "La demande a été traitée. Vérifie ta liste de conversations.",
            "success"
          );

          return;
        }

        await loadConversations();
        await openConversation(conversationId);

        notify("Conversation ouverte.", "success");

      } catch (error) {
        console.error("GLOBEXA création conversation :", error);

        notify(
          error.message || "Impossible de créer la conversation.",
          "error"
        );
      } finally {
        setButtonLoading(
          button,
          false,
          "Démarrer la discussion"
        );
      }
    }

    /* ==================================================
       7. CHARGEMENT DES CONVERSATIONS
       ================================================== */

    async function loadConversations() {
      if (!state.user) return [];

      const { data: memberships, error: membershipError } =
        await db
          .from("conversation_members")
          .select("conversation_id, last_read_at, joined_at")
          .eq("user_id", state.user.id)
          .order("joined_at", { ascending: false });

      if (membershipError) throw membershipError;

      const ids = (memberships || [])
        .map(item => item.conversation_id)
        .filter(Boolean);

      if (!ids.length) {
        state.conversations = [];
        renderConversationList();
        return [];
      }

      const { data: conversations, error } = await db
        .from("conversations")
        .select("id, created_at")
        .in("id", ids)
        .order("created_at", { ascending: false });

      if (error) throw error;

      const rows = conversations || [];

      const otherIds = [];

      for (const conversation of rows) {
        const { data: members, error: memberError } = await db
          .from("conversation_members")
          .select("user_id")
          .eq("conversation_id", conversation.id);

        if (memberError) {
          console.warn(memberError);
          continue;
        }

        const other = (members || []).find(
          member => member.user_id !== state.user.id
        );

        conversation.otherUserId = other?.user_id || null;

        if (
          conversation.otherUserId &&
          !otherIds.includes(conversation.otherUserId)
        ) {
          otherIds.push(conversation.otherUserId);
        }
      }

      const profileNames = {};

      if (otherIds.length) {
        const { data: profiles, error: profileError } = await db
          .from("profiles")
          .select("id, full_name")
          .in("id", otherIds);

        if (!profileError) {
          (profiles || []).forEach(profile => {
            profileNames[profile.id] =
              profile.full_name || "Membre GLOBEXA";
          });
        }
      }

      state.conversations = rows.map(conversation => ({
        ...conversation,
        otherName:
          profileNames[conversation.otherUserId] ||
          "Membre GLOBEXA"
      }));

      renderConversationList();

      return state.conversations;
    }

    function renderConversationList() {
      const container = $("gxConversationButtons");

      if (!container) return;

      if (!state.conversations.length) {
        container.innerHTML = `
          <div class="gx-message-muted">
            Aucune conversation pour le moment.
          </div>
        `;

        return;
      }

      container.innerHTML = state.conversations.map(conversation => `
        <button
          type="button"
          class="gx-conversation-button ${
            conversation.id === state.currentConversationId
              ? "active"
              : ""
          }"
          data-gx-conversation="${escapeHTML(conversation.id)}">

          <span class="gx-conversation-name">
            ${escapeHTML(conversation.otherName)}
          </span>

          <span class="gx-conversation-date">
            ${escapeHTML(getDate(conversation.created_at))}
          </span>
        </button>
      `).join("");

      container.querySelectorAll("[data-gx-conversation]")
        .forEach(button => {
          button.addEventListener("click", () => {
            openConversation(
              button.dataset.gxConversation
            ).catch(error => {
              console.error(error);
              notify(
                error.message || "Impossible d'ouvrir la conversation.",
                "error"
              );
            });
          });
        });
    }

    /* ==================================================
       8. OUVERTURE D'UNE CONVERSATION
       ================================================== */

    async function openConversation(conversationId) {
      if (!state.user) {
        notify("Connecte-toi avant d'ouvrir une conversation.", "error");
        return;
      }

      if (!conversationId) return;

      const { data: membership, error: membershipError } = await db
        .from("conversation_members")
        .select("conversation_id")
        .eq("conversation_id", conversationId)
        .eq("user_id", state.user.id)
        .maybeSingle();

      if (membershipError) throw membershipError;

      if (!membership) {
        throw new Error("Tu n'as pas accès à cette conversation.");
      }

      state.currentConversationId = conversationId;

      await renderChatWindow();
      await loadMessages();
      await markConversationRead();
      await subscribeToMessages(conversationId);

      renderConversationList();
    }

    /* ==================================================
       9. FENÊTRE DE DISCUSSION
       ================================================== */

    async function renderChatWindow() {
      const container = $("messagePanel");

      if (!container) return;

      const conversation = state.conversations.find(
        item => item.id === state.currentConversationId
      );

      const name = conversation?.otherName || "Membre GLOBEXA";

      container.innerHTML = `
        <div class="gx-message-card gx-chat-window">

          <div class="gx-chat-header">
            <strong>
              ${escapeHTML(name)}
            </strong>

            <div class="gx-message-muted">
              Messagerie sécurisée GLOBEXA
            </div>
          </div>

          <div
            id="gxChatBody"
            class="gx-chat-body"
            aria-live="polite">
            Chargement des messages...
          </div>

          <form id="gxSendMessageForm" class="gx-chat-form">

            <input
              id="gxMessageInput"
              class="gx-chat-input"
              type="text"
              maxlength="5000"
              autocomplete="off"
              placeholder="Écrire un message..."
              required
            >

            <button
              type="submit"
              id="gxSendMessageButton"
              class="gx-chat-button">
              Envoyer
            </button>

          </form>
        </div>
      `;

      $("gxSendMessageForm").addEventListener(
        "submit",
        sendMessage
      );
    }

    /* ==================================================
       10. CHARGEMENT DES MESSAGES
       ================================================== */

    async function loadMessages() {
      const conversationId = state.currentConversationId;

      const body = $("gxChatBody");

      if (!conversationId || !body) return;

      const { data, error } = await db
        .from("messages")
        .select("id, conversation_id, sender_id, body, created_at, edited_at")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true })
        .limit(300);

      if (error) throw error;

      if (state.currentConversationId !== conversationId) return;

      if (!data?.length) {
        body.innerHTML = `
          <div class="gx-chat-empty">
            Aucun message pour le moment.
            <br>
            Envoie le premier message !
          </div>
        `;

        return;
      }

      body.innerHTML = data.map(message => {
        const mine = message.sender_id === state.user.id;

        return `
          <div class="gx-chat-bubble ${
            mine ? "gx-chat-mine" : "gx-chat-theirs"
          }">

            ${escapeHTML(message.body)}

            <span class="gx-chat-time">
              ${escapeHTML(getDate(message.created_at))}
              ${message.edited_at ? " · modifié" : ""}
            </span>

          </div>
        `;
      }).join("");

      body.scrollTop = body.scrollHeight;
    }

    /* ==================================================
       11. ENVOI D'UN MESSAGE
       ================================================== */

    async function sendMessage(event) {
      event.preventDefault();

      const input = $("gxMessageInput");

      const message = input?.value.trim();

      const conversationId = state.currentConversationId;

      const button = $("gxSendMessageButton");

      if (!state.user || !conversationId) {
        notify("Ouvre une conversation avant d'envoyer un message.", "error");
        return;
      }

      if (!message) return;

      if (message.length > 5000) {
        notify("Le message est trop long.", "error");
        return;
      }

      setButtonLoading(button, true, "Envoyer");

      try {
        const { error } = await db
          .from("messages")
          .insert({
            conversation_id: conversationId,
            sender_id: state.user.id,
            body: message
          });

        if (error) throw error;

        input.value = "";

        await loadMessages();
        await markConversationRead();

      } catch (error) {
        console.error("GLOBEXA envoi message :", error);

        notify(
          error.message || "Impossible d'envoyer le message.",
          "error"
        );
      } finally {
        setButtonLoading(button, false, "Envoyer");
        input?.focus();
      }
    }

    /* ==================================================
       12. MARQUER COMME LU
       ================================================== */

    async function markConversationRead() {
      if (!state.user || !state.currentConversationId) return;

      const { error } = await db
        .from("conversation_members")
        .update({
          last_read_at: new Date().toISOString()
        })
        .eq("conversation_id", state.currentConversationId)
        .eq("user_id", state.user.id);

      if (error) {
        console.warn(
          "GLOBEXA : mise à jour de lecture impossible.",
          error.message
        );
      }
    }

    /* ==================================================
       13. MISE À JOUR EN TEMPS RÉEL
       ================================================== */

    async function unsubscribeMessages() {
      if (!state.channel) return;

      try {
        await db.removeChannel(state.channel);
      } catch (error) {
        console.warn("GLOBEXA fermeture canal :", error);
      }

      state.channel = null;
    }

    async function subscribeToMessages(conversationId) {
      await unsubscribeMessages();

      state.realtimeAvailable = false;

      state.channel = db
        .channel("globexa-chat-" + conversationId)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "messages",
            filter: "conversation_id=eq." + conversationId
          },
          payload => {
            if (
              payload.new?.conversation_id !==
              state.currentConversationId
            ) {
              return;
            }

            loadMessages().catch(error => {
              console.error("GLOBEXA actualisation :", error);
            });
          }
        )
        .subscribe((status, error) => {
          if (status === "SUBSCRIBED") {
            state.realtimeAvailable = true;
            console.info("GLOBEXA : messagerie temps réel connectée.");
          }

          if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            state.realtimeAvailable = false;

            console.warn(
              "GLOBEXA : temps réel indisponible.",
              error || status
            );
          }
        });
    }

    /* ==================================================
       14. RAFRAÎCHISSEMENT MANUEL
       ================================================== */

    async function refresh() {
      if (!state.user) return;

      try {
        await loadConversations();

        if (state.currentConversationId) {
          const stillExists = state.conversations.some(
            item => item.id === state.currentConversationId
          );

          if (stillExists) {
            await loadMessages();
          } else {
            state.currentConversationId = null;
            await unsubscribeMessages();
          }
        }
      } catch (error) {
        console.error("GLOBEXA actualisation messagerie :", error);

        notify(
          "Impossible d'actualiser la messagerie.",
          "error"
        );
      }
    }

    /* ==================================================
       15. INITIALISATION
       ================================================== */

    async function init() {
      if (state.loading) return;

      state.loading = true;

      try {
        await refreshUser();

        installStyles();

        if (!state.user) {
          renderMessagingLayout();

          const list = $("gxConversationButtons");

          if (list) {
            list.textContent =
              "Connecte-toi pour consulter tes conversations.";
          }

          const newConversation = $("gxNewConversation");

          if (newConversation) {
            newConversation.textContent =
              "Connecte-toi pour contacter un fournisseur.";
          }

          state.initialized = true;
          return;
        }

        renderMessagingLayout();

        await renderNewConversation();

        await loadConversations();

        if (
          state.conversations.length &&
          !state.currentConversationId
        ) {
          await openConversation(
            state.conversations[0].id
          );
        }

        state.initialized = true;

      } catch (error) {
        console.error("GLOBEXA initialisation messagerie :", error);

        showPanelMessage(
          $("messagePanel"),
          error.message || "Impossible de charger la messagerie.",
          "error"
        );

      } finally {
        state.loading = false;
      }
    }

    /* ==================================================
       16. CHANGEMENT DE COMPTE
       ================================================== */

    async function reset() {
      await unsubscribeMessages();

      state.user = null;
      state.conversations = [];
      state.currentConversationId = null;
      state.initialized = false;
    }

    /* ==================================================
       17. API DU MODULE
       ================================================== */

    GX.messages = {
      init,
      refresh,
      reset,
      openConversation,
      createConversation,
      get currentConversationId() {
        return state.currentConversationId;
      },
      get realtimeAvailable() {
        return state.realtimeAvailable;
      }
    };

    // Initialisation de la messagerie.
    init().catch(error => {
      console.error("GLOBEXA Messagerie :", error);
    });

  });

})();
