
/* ==========================================================
   GLOBEXA — CODE 6 : APPLICATION PRINCIPALE
   Fichier : app.js
   Projet Supabase : GLOBEXA-MARKETPLACE
   ========================================================== */

(function () {
  "use strict";

  const SUPABASE_URL = "https://sukpqbtdpdiglxojlaxq.supabase.co";
  const SUPABASE_KEY = "sb_publishable_hXwRzayRe1q6NgGqrLMvPg_V_R6RQhU";
  const CART_STORAGE_KEY = "globexa_guest_cart_v1";

  const $ = (id) => document.getElementById(id);

  const state = {
    supabase: null,
    user: null,
    profile: null,
    roles: [],
    isAdmin: false,
    cartId: null,
    cart: [],
    orders: [],
    modulesReady: false,
    authReady: false
  };

  const GX = {
    supabase: null,
    user: null,
    isAdmin: false,
    cart: {},
    messages: {},
    rfq: {}
  };

  /* ======================================================
     1. OUTILS COMMUNS
     ====================================================== */

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);
  }

  function showMessage(elementOrId, text, type = "info") {
    const element = typeof elementOrId === "string"
      ? $(elementOrId)
      : elementOrId;

    if (!element) return;

    element.textContent = text;
    element.hidden = false;
    element.className = "message " + type;
  }

  function hideMessage(elementOrId) {
    const element = typeof elementOrId === "string"
      ? $(elementOrId)
      : elementOrId;

    if (element) element.hidden = true;
  }

  function setLoading(button, loading, normalText) {
    if (!button) return;

    if (loading) {
      if (!button.dataset.normalText) {
        button.dataset.normalText = normalText || button.textContent;
      }

      button.disabled = true;
      button.textContent = "Patientez...";
    } else {
      button.disabled = false;
      button.textContent =
        normalText ||
        button.dataset.normalText ||
        button.textContent;
    }
  }

  function formatPrice(amount, currency = "USD") {
    const value = Number(amount || 0);
    const code = String(currency || "USD").trim().toUpperCase();

    try {
      return new Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency: code,
        maximumFractionDigits: 2
      }).format(value);
    } catch (_) {
      return value.toLocaleString("fr-FR") + " " + code;
    }
  }

  function showToast(text, type = "info") {
    const toast = $("globexaToast");

    if (!toast) {
      console.info("GLOBEXA:", text);
      return;
    }

    toast.textContent = String(text || "");
    toast.hidden = false;
    toast.className = "toast show " + type;

    window.clearTimeout(toast._globexaTimer);

    toast._globexaTimer = window.setTimeout(() => {
      toast.hidden = true;
      toast.className = "toast";
    }, 3500);
  }

  GX.showToast = showToast;
  GX.toast = showToast;

  function authRedirectURL() {
    return window.location.origin + window.location.pathname;
  }

  function safeLocalRead(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      return value === null ? fallback : value;
    } catch (_) {
      return fallback;
    }
  }

  function safeLocalWrite(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.warn("GLOBEXA : stockage local indisponible.", error);
    }
  }

  /* ======================================================
     2. PROFIL ET RÔLES
     ====================================================== */

  async function loadUserContext() {
    if (!state.user) {
      state.profile = null;
      state.roles = [];
      state.isAdmin = false;

      GX.user = null;
      GX.isAdmin = false;
      return;
    }

    const profileResult = await state.supabase
      .from("profiles")
      .select(
        "id, full_name, country, phone, preferred_language, avatar_url, account_status"
      )
      .eq("id", state.user.id)
      .maybeSingle();

    if (profileResult.error) {
      console.error("GLOBEXA profil :", profileResult.error);
      state.profile = null;
    } else {
      state.profile = profileResult.data || null;
    }

    const rolesResult = await state.supabase
      .from("user_roles")
      .select("role, is_active")
      .eq("user_id", state.user.id)
      .eq("is_active", true);

    if (rolesResult.error) {
      console.error("GLOBEXA rôles :", rolesResult.error);
      state.roles = [];
    } else {
      state.roles = (rolesResult.data || []).map(row => row.role);
    }

    state.isAdmin = state.roles.includes("admin");

    GX.user = {
      id: state.user.id,
      email: state.user.email || "",
      role: state.isAdmin
        ? "admin"
        : (state.roles[0] || "buyer"),
      roles: [...state.roles],
      isAdmin: state.isAdmin,
      profile: state.profile
    };

    GX.isAdmin = state.isAdmin;

    if (
      state.profile?.account_status &&
      state.profile.account_status !== "active"
    ) {
      showMessage(
        "authMessage",
        "Ton compte est actuellement suspendu ou limité. Contacte GLOBEXA pour obtenir de l'aide.",
        "error"
      );
    }
  }

  function renderAccount() {
    const loggedOut = $("loggedOut");
    const loggedIn = $("loggedIn");

    if (loggedOut) loggedOut.hidden = Boolean(state.user);
    if (loggedIn) loggedIn.hidden = !state.user;

    if (state.user) {
      const name =
        state.profile?.full_name ||
        state.user.email ||
        "membre GLOBEXA";

      if ($("welcomeText")) {
        $("welcomeText").textContent = "Bienvenue " + name;
      }

      if ($("accountRole")) {
        const roleText = state.isAdmin
          ? "Administrateur GLOBEXA"
          : state.roles.includes("supplier")
            ? "Fournisseur GLOBEXA"
            : "Acheteur GLOBEXA";

        $("accountRole").textContent = "Votre rôle : " + roleText;
      }

      if ($("profileName")) {
        $("profileName").value = state.profile?.full_name || "";
      }

      if ($("profileCountry")) {
        $("profileCountry").value = state.profile?.country || "";
      }

      if ($("profilePhone")) {
        $("profilePhone").value = state.profile?.phone || "";
      }
    }

    const applicationPanel = $("supplierApplicationPanel");

    if (applicationPanel) {
      applicationPanel.hidden =
        !state.user ||
        state.roles.includes("supplier") ||
        state.isAdmin;
    }

    const dashboard = $("sellerDashboard");

    if (dashboard && !state.user) {
      dashboard.innerHTML =
        '<p class="muted">Connectez-vous pour accéder à votre espace fournisseur.</p>';
    }

    const admin = $("adminDashboard");

    if (admin && !state.isAdmin) {
      admin.innerHTML =
        '<div class="panel"><p class="muted">Cette zone est réservée aux administrateurs autorisés de GLOBEXA.</p></div>';
    }
  }

  /* ======================================================
     3. INSCRIPTION, CONNEXION ET MOT DE PASSE
     ====================================================== */

  async function signUp(event) {
    event.preventDefault();
    hideMessage("authMessage");

    const name = $("signupName")?.value.trim() || "";
    const country = $("signupCountry")?.value.trim() || "";
    const email = $("signupEmail")?.value.trim() || "";
    const password = $("signupPassword")?.value || "";
    const confirmation =
      $("signupPasswordConfirm")?.value || "";

    if (!name || !email || !password) {
      showMessage(
        "authMessage",
        "Remplis les champs obligatoires.",
        "error"
      );
      return;
    }

    if (password.length < 8) {
      showMessage(
        "authMessage",
        "Le mot de passe doit contenir au moins 8 caractères.",
        "error"
      );
      return;
    }

    if (password !== confirmation) {
      showMessage(
        "authMessage",
        "Les deux mots de passe ne correspondent pas.",
        "error"
      );
      return;
    }

    const button = $("signupButton");
    setLoading(button, true, "Créer mon compte");

    try {
      const { data, error } =
        await state.supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: authRedirectURL(),
            data: {
              full_name: name,
              country: country || null
            }
          }
        });

      if (error) throw error;

      if (data.session && data.user) {
        state.user = data.user;

        await loadUserContext();
        renderAccount();
        await refreshSignedInData();

        showMessage(
          "authMessage",
          "Ton compte GLOBEXA est créé et connecté.",
          "success"
        );
      } else {
        showMessage(
          "authMessage",
          "Inscription enregistrée. Vérifie ta boîte e-mail pour confirmer ton adresse avant de te connecter.",
          "success"
        );
      }

      $("signupForm")?.reset();

    } catch (error) {
      console.error("GLOBEXA inscription :", error);

      showMessage(
        "authMessage",
        error.message || "Impossible de créer le compte.",
        "error"
      );
    } finally {
      setLoading(button, false, "Créer mon compte");
    }
  }

  async function signIn(event) {
    event.preventDefault();
    hideMessage("authMessage");

    const email = $("loginEmail")?.value.trim() || "";
    const password = $("loginPassword")?.value || "";

    if (!email || !password) {
      showMessage(
        "authMessage",
        "Entre ton adresse e-mail et ton mot de passe.",
        "error"
      );
      return;
    }

    const button = $("loginButton");
    setLoading(button, true, "Se connecter");

    try {
      const { data, error } =
        await state.supabase.auth.signInWithPassword({
          email,
          password
        });

      if (error) throw error;

      state.user = data.user;

      await loadUserContext();
      renderAccount();
      await refreshSignedInData();

      showMessage(
        "authMessage",
        "Connexion réussie.",
        "success"
      );

    } catch (error) {
      console.error("GLOBEXA connexion :", error);

      showMessage(
        "authMessage",
        error.message || "Connexion impossible.",
        "error"
      );
    } finally {
      setLoading(button, false, "Se connecter");
    }
  }

  async function resendConfirmation() {
    const email =
      $("loginEmail")?.value.trim() ||
      $("signupEmail")?.value.trim() ||
      "";

    if (!email) {
      showMessage(
        "authMessage",
        "Entre ton adresse e-mail dans le formulaire.",
        "error"
      );
      $("loginEmail")?.focus();
      return;
    }

    const button = $("resendConfirmationButton");
    setLoading(button, true, "Renvoyer la confirmation");

    try {
      const { error } = await state.supabase.auth.resend({
        type: "signup",
        email,
        options: {
          emailRedirectTo: authRedirectURL()
        }
      });

      if (error) throw error;

      showMessage(
        "authMessage",
        "Demande envoyée. Vérifie ta boîte e-mail et utilise le message le plus récent.",
        "success"
      );

    } catch (error) {
      showMessage(
        "authMessage",
        error.message || "Impossible de renvoyer l'e-mail.",
        "error"
      );
    } finally {
      setLoading(button, false, "Renvoyer la confirmation");
    }
  }

  async function sendPasswordReset() {
    const email = $("loginEmail")?.value.trim() || "";

    if (!email) {
      showMessage(
        "authMessage",
        "Entre ton adresse e-mail dans le champ de connexion.",
        "error"
      );
      $("loginEmail")?.focus();
      return;
    }

    const button = $("forgotPasswordButton");
    setLoading(button, true, "Mot de passe oublié ?");

    try {
      const { error } =
        await state.supabase.auth.resetPasswordForEmail(
          email,
          { redirectTo: authRedirectURL() }
        );

      if (error) throw error;

      showMessage(
        "authMessage",
        "Si cette adresse correspond à un compte, un lien de réinitialisation sera envoyé. Vérifie tes e-mails.",
        "success"
      );

    } catch (error) {
      showMessage(
        "authMessage",
        error.message || "Impossible d'envoyer le lien.",
        "error"
      );
    } finally {
      setLoading(button, false, "Mot de passe oublié ?");
    }
  }

  async function updatePassword(event) {
    event.preventDefault();

    const password = $("recoveryPassword")?.value || "";
    const confirmation =
      $("recoveryPasswordConfirm")?.value || "";

    if (password.length < 8) {
      showMessage(
        "authMessage",
        "Le mot de passe doit contenir au moins 8 caractères.",
        "error"
      );
      return;
    }

    if (password !== confirmation) {
      showMessage(
        "authMessage",
        "Les deux mots de passe ne correspondent pas.",
        "error"
      );
      return;
    }

    const button = $("recoveryPasswordButton");
    setLoading(button, true, "Enregistrer le mot de passe");

    try {
      const { error } =
        await state.supabase.auth.updateUser({ password });

      if (error) throw error;

      $("passwordRecoveryForm")?.reset();

      if ($("passwordRecoveryPanel")) {
        $("passwordRecoveryPanel").hidden = true;
      }

      showMessage(
        "authMessage",
        "Mot de passe modifié. Tu peux maintenant utiliser ton nouveau mot de passe.",
        "success"
      );

    } catch (error) {
      showMessage(
        "authMessage",
        error.message || "Impossible de modifier le mot de passe.",
        "error"
      );
    } finally {
      setLoading(button, false, "Enregistrer le mot de passe");
    }
  }

  async function signOut() {
    const button = $("logoutButton");
    setLoading(button, true, "Se déconnecter");

    try {
      const { error } = await state.supabase.auth.signOut();

      if (error) throw error;

      state.user = null;
      await loadUserContext();

      state.cart = [];
      state.cartId = null;
      state.orders = [];

      renderAccount();
      renderCart();
      renderOrders();

      showMessage(
        "authMessage",
        "Tu es maintenant déconnecté.",
        "success"
      );

    } catch (error) {
      showMessage(
        "authMessage",
        error.message || "Déconnexion impossible.",
        "error"
      );
    } finally {
      setLoading(button, false, "Se déconnecter");
    }
  }

  /* ======================================================
     4. PROFIL
     ====================================================== */

  async function saveProfile(event) {
    event.preventDefault();

    if (!state.user) {
      showMessage(
        "authMessage",
        "Connecte-toi pour modifier ton profil.",
        "error"
      );
      return;
    }

    const payload = {
      full_name: $("profileName")?.value.trim() || null,
      country: $("profileCountry")?.value.trim() || null,
      phone: $("profilePhone")?.value.trim() || null,
      updated_at: new Date().toISOString()
    };

    try {
      const { error } = await state.supabase
        .from("profiles")
        .update(payload)
        .eq("id", state.user.id);

      if (error) throw error;

      await loadUserContext();
      renderAccount();

      if ($("profilePanel")) {
        $("profilePanel").hidden = true;
      }

      showMessage(
        "authMessage",
        "Profil enregistré.",
        "success"
      );

    } catch (error) {
      showMessage(
        "authMessage",
        error.message || "Impossible d'enregistrer le profil.",
        "error"
      );
    }
  }

  /* ======================================================
     5. PANIER
     ====================================================== */

  function normalizeCartProduct(product) {
    return {
      id: String(product.id),
      name: product.name || product.title || "Produit GLOBEXA",
      price: Number(product.price ?? product.base_price ?? 0),
      currency: product.currency || "USD",
      stock_quantity: Number(product.stock_quantity ?? 0),
      minimum_order_quantity: Number(
        product.minimum_order_quantity ??
        product.moq ??
        1
      ),
      image:
        product.product_images?.[0]?.storage_path ||
        product.image_url ||
        product.images?.[0] ||
        ""
    };
  }

  function readGuestCart() {
    const raw = safeLocalRead(CART_STORAGE_KEY, []);
    return Array.isArray(raw) ? raw : [];
  }

  async function ensureServerCart() {
    if (!state.user) {
      throw new Error("Connecte-toi pour synchroniser ton panier.");
    }

    if (state.cartId) return state.cartId;

    const { data: existing, error: readError } =
      await state.supabase
        .from("carts")
        .select("id")
        .eq("buyer_id", state.user.id)
        .maybeSingle();

    if (readError) throw readError;

    if (existing?.id) {
      state.cartId = existing.id;
      return state.cartId;
    }

    const { data: created, error: createError } =
      await state.supabase
        .from("carts")
        .insert({
          buyer_id: state.user.id,
          currency: "USD"
        })
        .select("id")
        .single();

    if (createError) throw createError;

    state.cartId = created.id;
    return state.cartId;
  }

  function productImageURL(product) {
    const image =
      product?.product_images?.[0]?.storage_path ||
      product?.image ||
      "";

    if (!image) return "";

    if (/^https?:\/\//i.test(image)) return image;

    const { data } = state.supabase.storage
      .from("product-images")
      .getPublicUrl(image);

    return data?.publicUrl || "";
  }

  async function loadCart() {
    if (!state.user) {
      state.cartId = null;
      state.cart = readGuestCart();
      renderCart();
      return;
    }

    try {
      await ensureServerCart();

      const { data, error } = await state.supabase
        .from("cart_items")
        .select(`
          id,
          quantity,
          product_id,
          products (
            id,
            name,
            price,
            currency,
            stock_quantity,
            minimum_order_quantity,
            product_images (
              storage_path,
              sort_order
            )
          )
        `)
        .eq("cart_id", state.cartId)
        .order("created_at", { ascending: true });

      if (error) throw error;

      state.cart = (data || [])
        .filter(row => row.products)
        .map(row => ({
          cartItemId: row.id,
          productId: row.product_id,
          quantity: Number(row.quantity),
          ...normalizeCartProduct(row.products)
        }));

      renderCart();

    } catch (error) {
      console.error("GLOBEXA panier :", error);

      showMessage(
        "cartMessage",
        "Impossible de charger le panier. Vérifie ta connexion et les autorisations.",
        "error"
      );

      renderCart();
    }
  }

  async function addToCart(product, quantity = 1) {
    if (!product?.id) {
      showToast("Produit introuvable.", "error");
      return;
    }

    const item = normalizeCartProduct(product);

    const amount = Math.max(
      item.minimum_order_quantity || 1,
      Number(quantity) || 1
    );

    if (
      item.stock_quantity > 0 &&
      amount > item.stock_quantity
    ) {
      showToast(
        "La quantité demandée dépasse le stock disponible.",
        "error"
      );
      return;
    }

    if (!state.user) {
      const guest = readGuestCart();

      const existing = guest.find(
        row => String(row.id) === item.id
      );

      if (existing) {
        existing.quantity = Number(existing.quantity) + amount;
      } else {
        guest.push({ ...item, quantity: amount });
      }

      safeLocalWrite(CART_STORAGE_KEY, guest);

      state.cart = guest;
      renderCart();

      showToast(
        "Produit ajouté au panier. Connecte-toi pour passer commande.",
        "success"
      );
      return;
    }

    try {
      const cartId = await ensureServerCart();

      const { data: existing, error: readError } =
        await state.supabase
          .from("cart_items")
          .select("quantity")
          .eq("cart_id", cartId)
          .eq("product_id", item.id)
          .maybeSingle();

      if (readError) throw readError;

      const nextQuantity =
        Number(existing?.quantity || 0) + amount;

      if (
        item.stock_quantity > 0 &&
        nextQuantity > item.stock_quantity
      ) {
        throw new Error(
          "La quantité totale dans le panier dépasse le stock disponible."
        );
      }

      const { error } = await state.supabase
        .from("cart_items")
        .upsert(
          {
            cart_id: cartId,
            product_id: item.id,
            quantity: nextQuantity
          },
          { onConflict: "cart_id,product_id" }
        );

      if (error) throw error;

      await loadCart();
      showToast("Produit ajouté au panier.", "success");

    } catch (error) {
      console.error("GLOBEXA ajout panier :", error);

      showToast(
        error.message || "Impossible d'ajouter ce produit au panier.",
        "error"
      );
    }
  }

  async function changeCartQuantity(productId, quantity) {
    const amount = Number(quantity);

    const item = state.cart.find(
      row => String(row.id || row.productId) === String(productId)
    );

    if (!item) return;

    if (!Number.isInteger(amount) || amount < 1) {
      await removeCartItem(productId);
      return;
    }

    if (
      item.stock_quantity > 0 &&
      amount > item.stock_quantity
    ) {
      showToast(
        "Quantité supérieure au stock disponible.",
        "error"
      );
      renderCart();
      return;
    }

    if (!state.user) {
      const guest = readGuestCart().map(row =>
        String(row.id) === String(productId)
          ? { ...row, quantity: amount }
          : row
      );

      safeLocalWrite(CART_STORAGE_KEY, guest);
      state.cart = guest;
      renderCart();
      return;
    }

    try {
      const cartId = await ensureServerCart();

      const { error } = await state.supabase
        .from("cart_items")
        .update({ quantity: amount })
        .eq("cart_id", cartId)
        .eq("product_id", productId);

      if (error) throw error;

      await loadCart();

    } catch (error) {
      showToast(
        error.message || "Impossible de modifier la quantité.",
        "error"
      );
    }
  }

  async function removeCartItem(productId) {
    if (!state.user) {
      const guest = readGuestCart().filter(
        row => String(row.id) !== String(productId)
      );

      safeLocalWrite(CART_STORAGE_KEY, guest);
      state.cart = guest;
      renderCart();
      return;
    }

    try {
      const cartId = await ensureServerCart();

      const { error } = await state.supabase
        .from("cart_items")
        .delete()
        .eq("cart_id", cartId)
        .eq("product_id", productId);

      if (error) throw error;

      await loadCart();

    } catch (error) {
      showToast(
        error.message || "Impossible de retirer ce produit.",
        "error"
      );
    }
  }

  function renderCart() {
    const container = $("cartItems");
    const totalElement = $("cartTotal");
    const countElement = $("cartCount");
    const checkoutButton = $("checkoutButton");
    const message = $("cartMessage");

    const count = state.cart.reduce(
      (sum, row) => sum + Number(row.quantity || 0),
      0
    );

    if (countElement) {
      countElement.textContent = String(count);
    }

    if (checkoutButton) {
      checkoutButton.disabled =
        !state.user || state.cart.length === 0;
    }

    if (!container) return;

    if (!state.cart.length) {
      container.innerHTML =
        '<p class="muted">Ton panier est vide pour le moment.</p>';

      if (totalElement) totalElement.textContent = "";

      if (message) {
        message.textContent = state.user
          ? "Ajoute des produits pour préparer ta commande."
          : "Tu peux ajouter des produits au panier. Connecte-toi pour passer commande.";

        message.hidden = false;
      }

      return;
    }

    if (message) {
      message.textContent = state.user
        ? "Vérifie les quantités avant de passer commande."
        : "Panier temporaire sur cet appareil. Connecte-toi pour enregistrer ta commande.";

      message.hidden = false;
    }

    container.innerHTML = state.cart.map(item => {
      const image = productImageURL(item);
      const productId = item.id || item.productId;

      return `
        <article
          class="panel cart-item"
          style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin:10px 0;"
        >
          ${
            image
              ? `<img
                  src="${escapeHTML(image)}"
                  alt="${escapeHTML(item.name)}"
                  style="width:76px;height:76px;object-fit:cover;border-radius:8px;"
                >`
              : ""
          }

          <div style="flex:1;min-width:130px;">
            <strong>${escapeHTML(item.name)}</strong>
            <p class="muted">
              ${formatPrice(item.price, item.currency)}
            </p>
          </div>

          <label>
            Quantité
            <input
              type="number"
              min="1"
              step="1"
              value="${Number(item.quantity)}"
              data-cart-quantity="${escapeHTML(productId)}"
              style="width:76px;"
            >
          </label>

          <button
            type="button"
            class="secondary-button"
            data-cart-remove="${escapeHTML(productId)}"
          >
            Retirer
          </button>
        </article>
      `;
    }).join("");

    const totals = {};

    state.cart.forEach(item => {
      const code = item.currency || "USD";

      totals[code] =
        (totals[code] || 0) +
        Number(item.price || 0) * Number(item.quantity || 0);
    });

    if (totalElement) {
      totalElement.innerHTML =
        "<strong>Total estimé :</strong> " +
        Object.entries(totals)
          .map(([currency, amount]) =>
            escapeHTML(formatPrice(amount, currency))
          )
          .join(" + ");
    }
  }

  async function mergeGuestCart() {
    if (!state.user) return;

    const guest = readGuestCart();

    if (!guest.length) return;

    try {
      const cartId = await ensureServerCart();

      for (const item of guest) {
        const quantity = Math.max(
          1,
          Number(item.quantity) || 1
        );

        const { error } = await state.supabase
          .from("cart_items")
          .upsert(
            {
              cart_id: cartId,
              product_id: item.id,
              quantity
            },
            { onConflict: "cart_id,product_id" }
          );

        if (error) throw error;
      }

      safeLocalWrite(CART_STORAGE_KEY, []);

    } catch (error) {
      console.warn(
        "GLOBEXA : synchronisation du panier invité incomplète.",
        error
      );

      showToast(
        "Certains produits du panier invité n'ont pas pu être synchronisés.",
        "error"
      );
    }
  }

  async function checkout() {
    if (!state.user) {
      showMessage(
        "cartMessage",
        "Connecte-toi ou crée un compte avant de passer commande.",
        "error"
      );

      document.querySelector("#account")?.scrollIntoView({
        behavior: "smooth"
      });

      return;
    }

    if (!state.cart.length) {
      showToast("Ton panier est vide.", "error");
      return;
    }

    const button = $("checkoutButton");
    setLoading(button, true, "Passer la commande");

    try {
      const { data, error } = await state.supabase.rpc(
        "globexa_create_orders",
        {
          p_shipping_address: null,
          p_buyer_note: null
        }
      );

      if (error) throw error;

      await loadCart();
      await loadOrders();

      showToast(
        "Commande(s) créée(s). Le paiement n'est pas encore confirmé.",
        "success"
      );

      document.querySelector("#orders")?.scrollIntoView({
        behavior: "smooth"
      });

      console.info("GLOBEXA commandes créées :", data);

    } catch (error) {
      console.error("GLOBEXA commande :", error);

      showMessage(
        "cartMessage",
        error.message || "Impossible de créer la commande.",
        "error"
      );
    } finally {
      setLoading(button, false, "Passer la commande");
    }
  }

  GX.cart.add = addToCart;
  GX.cart.reload = loadCart;
  GX.cart.getItems = () => [...state.cart];

  /* ======================================================
     6. COMMANDES
     ====================================================== */

  async function loadOrders() {
    const container = $("orderList");

    if (!state.user) {
      state.orders = [];
      renderOrders();
      return;
    }

    if (container) {
      container.innerHTML =
        '<p class="loading-text">Chargement des commandes...</p>';
    }

    try {
      const { data, error } = await state.supabase
        .from("orders")
        .select(`
          id,
          order_number,
          status,
          payment_status,
          subtotal,
          shipping_amount,
          total_amount,
          currency,
          commission_amount,
          created_at,
          order_items (
            product_name,
            quantity,
            unit_price,
            line_total
          )
        `)
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) throw error;

      state.orders = data || [];
      renderOrders();

    } catch (error) {
      console.error("GLOBEXA commandes :", error);

      if (container) {
        container.innerHTML =
          '<p class="message error">Impossible de charger les commandes. Vérifie les autorisations du compte.</p>';
      }
    }
  }

  function renderOrders() {
    const container = $("orderList");

    if (!container) return;

    if (!state.user) {
      container.innerHTML =
        '<p class="muted">Connecte-toi pour consulter tes commandes.</p>';
      return;
    }

    if (!state.orders.length) {
      container.innerHTML =
        '<p class="muted">Aucune commande pour le moment.</p>';
      return;
    }

    container.innerHTML = state.orders.map(order => `
      <article class="panel" style="margin:12px 0;">
        <h3>
          Commande ${escapeHTML(order.order_number || order.id)}
        </h3>

        <p>
          Statut :
          <strong>${escapeHTML(order.status)}</strong>
        </p>

        <p>
          Paiement :
          ${escapeHTML(order.payment_status)}
        </p>

        <p>
          Total :
          <strong>
            ${escapeHTML(formatPrice(order.total_amount, order.currency))}
          </strong>
        </p>

        <p class="muted">
          Créée le ${new Date(order.created_at).toLocaleString("fr-FR")}
        </p>

        <details>
          <summary>Voir les articles</summary>

          ${(order.order_items || []).map(item => `
            <p>
              ${escapeHTML(item.product_name)}
              — ${Number(item.quantity)}
              × ${escapeHTML(formatPrice(item.unit_price, order.currency))}
            </p>
          `).join("")}
        </details>
      </article>
    `).join("");
  }

  /* ======================================================
     7. FOURNISSEURS : RECHERCHE PUBLIQUE
     ====================================================== */

  async function searchSuppliers(term) {
    const container = $("supplierList");

    if (!container) return;

    const search = String(term || "").trim();

    container.innerHTML =
      '<p class="loading-text">Recherche des fournisseurs...</p>';

    try {
      let query = state.supabase
        .from("stores")
        .select("id, name, country, description, logo_url, status")
        .eq("status", "active")
        .order("name")
        .limit(40);

      if (search) {
        const safe = search.replace(/[,%()]/g, " ").trim();

        if (safe) {
          query = query.or(
            `name.ilike.%${safe}%,country.ilike.%${safe}%,description.ilike.%${safe}%`
          );
        }
      }

      const { data, error } = await query;

      if (error) throw error;

      if (!data?.length) {
        container.innerHTML =
          '<p class="muted">Aucun fournisseur ou boutique ne correspond à cette recherche.</p>';
        return;
      }

      container.innerHTML = data.map(store => `
        <article class="panel supplier-card" style="margin:10px 0;">
          ${
            store.logo_url
              ? `<img
                  src="${escapeHTML(store.logo_url)}"
                  alt="Logo ${escapeHTML(store.name)}"
                  style="width:64px;height:64px;object-fit:contain;"
                >`
              : ""
          }

          <h3>${escapeHTML(store.name)}</h3>
          <p>${escapeHTML(store.country || "Pays non renseigné")}</p>
          <p>${escapeHTML(store.description || "")}</p>
        </article>
      `).join("");

    } catch (error) {
      console.error("GLOBEXA recherche fournisseurs :", error);

      container.innerHTML =
        '<p class="message error">Impossible de rechercher les fournisseurs.</p>';
    }
  }

  /* ======================================================
     8. DEMANDE FOURNISSEUR
     ====================================================== */

  async function submitSupplierApplication(event) {
    event.preventDefault();

    if (!state.user) {
      showMessage(
        "supplierApplicationMessage",
        "Connecte-toi avant d'envoyer une demande fournisseur.",
        "error"
      );
      return;
    }

    const businessName =
      $("supplierCompany")?.value.trim() || "";

    const country =
      $("supplierCountry")?.value.trim() || "";

    if (!businessName || !country) {
      showMessage(
        "supplierApplicationMessage",
        "Le nom de l'entreprise et le pays sont obligatoires.",
        "error"
      );
      return;
    }

    const button = $("supplierApplicationButton");
    setLoading(button, true, "Envoyer ma demande");

    try {
      const { data: existing, error: checkError } =
        await state.supabase
          .from("supplier_applications")
          .select("id, status")
          .eq("user_id", state.user.id)
          .in("status", ["pending", "approved"])
          .limit(1);

      if (checkError) throw checkError;

      if (existing?.length) {
        throw new Error(
          "Une demande fournisseur est déjà en attente ou approuvée pour ce compte."
        );
      }

      const { error } = await state.supabase
        .from("supplier_applications")
        .insert({
          user_id: state.user.id,
          business_name: businessName,
          country,
          business_type:
            $("supplierCity")?.value.trim() || null,
          description:
            $("supplierDescription")?.value.trim() || null,
          contact_email: state.user.email || null,
          contact_phone:
            $("supplierPhone")?.value.trim() || null,
          status: "pending"
        });

      if (error) throw error;

      $("supplierApplicationForm")?.reset();

      showMessage(
        "supplierApplicationMessage",
        "Demande envoyée. Elle attend maintenant la validation de GLOBEXA.",
        "success"
      );

    } catch (error) {
      console.error("GLOBEXA demande fournisseur :", error);

      showMessage(
        "supplierApplicationMessage",
        error.message || "Impossible d'envoyer la demande.",
        "error"
      );
    } finally {
      setLoading(button, false, "Envoyer ma demande");
    }
  }

  /* ======================================================
     9. PREFERENCES ET NAVIGATION
     ====================================================== */

  async function saveLanguagePreference(language) {
    const allowed = [
      "en", "fr", "ar", "es", "zh", "de", "pt"
    ];

    if (!allowed.includes(language)) return;

    safeLocalWrite("globexa_language", language);

    if (state.user) {
      const { error } = await state.supabase
        .from("profiles")
        .update({
          preferred_language: language,
          updated_at: new Date().toISOString()
        })
        .eq("id", state.user.id);

      if (error) {
        console.warn(
          "GLOBEXA langue non synchronisée :",
          error
        );
      }
    }

    showToast(
      "Préférence de langue enregistrée. La traduction complète de toutes les pages sera activée progressivement."
    );
  }

  function bindNavigation() {
    const menuButton = $("mobileMenuButton");
    const navigation = $("mainNavigation");

    menuButton?.addEventListener("click", () => {
      const expanded =
        menuButton.getAttribute("aria-expanded") === "true";

      menuButton.setAttribute(
        "aria-expanded",
        String(!expanded)
      );

      navigation?.classList.toggle("open", !expanded);
    });

    navigation?.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        navigation.classList.remove("open");
        menuButton?.setAttribute("aria-expanded", "false");
      });
    });

    const language = $("globexaLanguage");
    const savedLanguage =
      safeLocalRead("globexa_language", null);

    if (language) {
      if (
        savedLanguage &&
        language.querySelector(
          `option[value="${savedLanguage}"]`
        )
      ) {
        language.value = savedLanguage;
      }

      language.addEventListener("change", () => {
        saveLanguagePreference(language.value);
      });
    }

    const searchForm = $("searchForm");

    searchForm?.addEventListener("submit", (event) => {
      if (
        ($("searchType")?.value || "products") !== "suppliers"
      ) {
        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();

      searchSuppliers($("searchInput")?.value || "");

      $("suppliers")?.scrollIntoView({
        behavior: "smooth"
      });
    }, true);
  }

  function bindForms() {
    $("signupForm")?.addEventListener("submit", signUp);
    $("loginForm")?.addEventListener("submit", signIn);

    $("resendConfirmationButton")?.addEventListener(
      "click",
      resendConfirmation
    );

    $("forgotPasswordButton")?.addEventListener(
      "click",
      sendPasswordReset
    );

    $("passwordRecoveryForm")?.addEventListener(
      "submit",
      updatePassword
    );

    $("logoutButton")?.addEventListener("click", signOut);

    $("profileForm")?.addEventListener(
      "submit",
      saveProfile
    );

    $("profileButton")?.addEventListener("click", () => {
      if ($("profilePanel")) {
        $("profilePanel").hidden = false;
      }

      $("profilePanel")?.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    });

    $("cancelProfileButton")?.addEventListener(
      "click",
      () => {
        if ($("profilePanel")) {
          $("profilePanel").hidden = true;
        }
      }
    );

    $("supplierApplicationForm")?.addEventListener(
      "submit",
      submitSupplierApplication
    );

    $("checkoutButton")?.addEventListener(
      "click",
      checkout
    );

    $("cartItems")?.addEventListener("change", event => {
      const input = event.target.closest(
        "[data-cart-quantity]"
      );

      if (input) {
        changeCartQuantity(
          input.dataset.cartQuantity,
          input.value
        );
      }
    });

    $("cartItems")?.addEventListener("click", event => {
      const button = event.target.closest(
        "[data-cart-remove]"
      );

      if (button) {
        removeCartItem(button.dataset.cartRemove);
      }
    });
  }

  /* ======================================================
     10. SYNCHRONISATION APRES CONNEXION
     ====================================================== */

  async function refreshSignedInData() {
    await mergeGuestCart();

    await Promise.allSettled([
      loadCart(),
      loadOrders()
    ]);

    renderAccount();

    if (GX.supplier?.init) {
      await Promise.resolve(GX.supplier.init())
        .catch(error => console.warn(error));
    }
  }

  function handlePasswordRecoveryFromURL() {
    const hash = window.location.hash || "";

    const params = new URLSearchParams(
      hash.startsWith("#") ? hash.slice(1) : hash
    );

    const query = new URLSearchParams(window.location.search);

    const isRecovery =
      params.get("type") === "recovery" ||
      query.get("type") === "recovery";

    if (isRecovery && $("passwordRecoveryPanel")) {
      $("passwordRecoveryPanel").hidden = false;

      $("passwordRecoveryPanel").scrollIntoView({
        behavior: "smooth",
        block: "center"
      });

      showMessage(
        "authMessage",
        "Lien de réinitialisation détecté. Choisis ton nouveau mot de passe.",
        "info"
      );
    }
  }

  /* ======================================================
     11. DEMARRAGE
     ====================================================== */

  async function boot() {
    try {
      if (
        !window.supabase ||
        typeof window.supabase.createClient !== "function"
      ) {
        throw new Error(
          "La bibliothèque Supabase ne s'est pas chargée. Vérifie ta connexion Internet et recharge la page."
        );
      }

      state.supabase = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY,
        {
          auth: {
            autoRefreshToken: true,
            persistSession: true,
            detectSessionInUrl: true
          }
        }
      );

      GX.supabase = state.supabase;
      window.GLOBEXA = GX;

      window.globexaGetSupabaseClient =
        async () => state.supabase;

      const { data: sessionData, error: sessionError } =
        await state.supabase.auth.getSession();

      if (sessionError) throw sessionError;

      state.user = sessionData.session?.user || null;

      await loadUserContext();

      state.authReady = true;

      bindForms();
      bindNavigation();
      renderAccount();

      // Initialisation des modules chargés par index.html.
      const registeredModules =
        Array.isArray(window.GLOBEXA_MODULES)
          ? window.GLOBEXA_MODULES
          : [];

      for (const registerModule of registeredModules) {
        if (typeof registerModule !== "function") continue;

        try {
          registerModule(GX);
        } catch (moduleError) {
          console.error(
            "GLOBEXA : erreur d'initialisation d'un module.",
            moduleError
          );
        }
      }

      state.modulesReady = true;

      if (state.user) {
        await refreshSignedInData();
      } else {
        await loadCart();
        renderOrders();
      }

      handlePasswordRecoveryFromURL();

      state.supabase.auth.onAuthStateChange(
        (event, session) => {
          // Les appels Supabase sont exécutés après le callback Auth.
          window.setTimeout(async () => {
            state.user = session?.user || null;

            try {
              await loadUserContext();
              renderAccount();

              if (state.user) {
                await refreshSignedInData();
              } else {
                state.cartId = null;
                state.cart = readGuestCart();
                state.orders = [];

                renderCart();
                renderOrders();
              }

              if (event === "SIGNED_IN") {
                showMessage(
                  "authMessage",
                  "Connexion réussie.",
                  "success"
                );
              }

              if (event === "SIGNED_OUT") {
                showMessage(
                  "authMessage",
                  "Tu es maintenant déconnecté.",
                  "success"
                );
              }

              if (
                event === "PASSWORD_RECOVERY" &&
                $("passwordRecoveryPanel")
              ) {
                $("passwordRecoveryPanel").hidden = false;

                $("passwordRecoveryPanel").scrollIntoView({
                  behavior: "smooth",
                  block: "center"
                });

                showMessage(
                  "authMessage",
                  "Lien valide. Choisis ton nouveau mot de passe.",
                  "info"
                );
              }

            } catch (error) {
              console.error(
                "GLOBEXA synchronisation Auth :",
                error
              );
            }
          }, 0);
        }
      );

      console.info(
        "GLOBEXA : application principale initialisée sur le nouveau projet Supabase."
      );

      showToast("GLOBEXA est prêt.", "success");

    } catch (error) {
      console.error("GLOBEXA démarrage :", error);

      showMessage(
        "authMessage",
        error.message || "Impossible de démarrer GLOBEXA.",
        "error"
      );

      const status = $("productStatus");

      if (status) {
        status.textContent = "Connexion au service indisponible.";
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      boot,
      { once: true }
    );
  } else {
    boot();
  }

})();
