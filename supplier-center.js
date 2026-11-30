
/* =========================================================
   GLOBEXA — CODE 4
   Fichier : supplier-center.js
   Espace fournisseur, boutique et gestion des produits
   ========================================================= */

(function () {
  "use strict";

  window.GLOBEXA_MODULES = window.GLOBEXA_MODULES || [];

  window.GLOBEXA_MODULES.push(function (GX) {
    const supabase = GX.supabase;

    if (!supabase) {
      console.error("GLOBEXA : Supabase n'est pas initialisé.");
      return;
    }

    const $ = (id) => document.getElementById(id);

    let currentUser = null;
    let currentStore = null;
    let currentProducts = [];
    let categories = [];

    const applicationPanel = $("supplierApplicationPanel");
    const applicationForm = $("supplierApplicationForm");
    const applicationMessage = $("supplierApplicationMessage");
    const dashboard = $("sellerDashboard");
    const content = $("supplierCenterContent");

    function escapeHTML(value) {
      return String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      })[char]);
    }

    function message(element, text, type = "info") {
      if (!element) return;
      element.textContent = text;
      element.className = "message " + type;
    }

    function notify(text, type = "info") {
      if (typeof GX.toast === "function") {
        GX.toast(text, type);
        return;
      }

      const toast = $("globexaToast");
      if (toast) {
        toast.textContent = text;
        toast.classList.add("show");
        setTimeout(() => toast.classList.remove("show"), 3500);
      }
    }

    function currency(value, code = "USD") {
      const amount = Number(value || 0);
      return amount.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }) + " " + code;
    }

    function slugify(value) {
      return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 55);
    }

    async function getUser() {
      const { data, error } = await supabase.auth.getUser();

      if (error) throw error;
      if (!data.user) throw new Error("Connectez-vous pour continuer.");

      currentUser = data.user;
      return currentUser;
    }

    function isAdmin() {
      return Boolean(
        GX.user?.isAdmin ||
        GX.user?.role === "admin" ||
        GX.isAdmin
      );
    }

    async function loadCategories() {
      const { data, error } = await supabase
        .from("categories")
        .select("id,name,slug")
        .eq("is_active", true)
        .order("sort_order");

      if (error) throw error;

      categories = data || [];
    }

    async function loadApplication() {
      const { data, error } = await supabase
        .from("supplier_applications")
        .select("*")
        .eq("user_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(1);

      if (error) throw error;

      return data?.[0] || null;
    }

    async function loadStore() {
      const { data, error } = await supabase
        .from("stores")
        .select("*")
        .eq("owner_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(1);

      if (error) throw error;

      currentStore = data?.[0] || null;
      return currentStore;
    }

    async function loadProducts() {
      if (!currentStore) {
        currentProducts = [];
        return [];
      }

      const { data, error } = await supabase
        .from("products")
        .select(`
          id,
          name,
          description,
          price,
          currency,
          stock_quantity,
          minimum_order_quantity,
          status,
          is_active,
          created_at,
          product_images (
            id,
            storage_path,
            alt_text,
            sort_order
          )
        `)
        .eq("store_id", currentStore.id)
        .eq("seller_id", currentUser.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      currentProducts = data || [];
      return currentProducts;
    }

    function applicationFormVisible() {
      if (applicationPanel) {
        applicationPanel.hidden = false;
      }
      if (dashboard) {
        dashboard.hidden = true;
      }
    }

    function showDashboard() {
      if (applicationPanel) {
        applicationPanel.hidden = true;
      }
      if (dashboard) {
        dashboard.hidden = false;
      }
    }

    function renderApplicationStatus(application) {
      if (!application) {
        applicationFormVisible();
        return;
      }

      if (application.status === "pending") {
        applicationFormVisible();
        if (applicationMessage) {
          message(
            applicationMessage,
            "Votre demande fournisseur est en cours de vérification. Vous serez informé après décision de l'équipe GLOBEXA.",
            "info"
          );
        }
        return;
      }

      if (application.status === "rejected") {
        applicationFormVisible();
        if (applicationMessage) {
          message(
            applicationMessage,
            "Votre demande a été refusée. Motif : " +
              (application.rejection_reason || "Veuillez contacter l'administration."),
            "error"
          );
        }
        return;
      }

      if (application.status === "suspended") {
        applicationFormVisible();
        if (applicationMessage) {
          message(
            applicationMessage,
            "Votre accès fournisseur est suspendu. Contactez l'administration.",
            "error"
          );
        }
        return;
      }

      if (application.status === "approved") {
        showDashboard();
      }
    }

    async function submitApplication(event) {
      event.preventDefault();

      try {
        await getUser();

        const businessName = $("supplierCompany")?.value.trim();
        const country = $("supplierCountry")?.value.trim();
        const description = $("supplierDescription")?.value.trim();
        const phone = $("supplierPhone")?.value.trim();

        if (!businessName || !country) {
          message(
            applicationMessage,
            "Le nom de l'entreprise et le pays sont obligatoires.",
            "error"
          );
          return;
        }

        const existing = await loadApplication();

        if (existing && ["pending", "approved"].includes(existing.status)) {
          message(
            applicationMessage,
            "Une demande existe déjà pour ce compte.",
            "info"
          );
          return;
        }

        const payload = {
          user_id: currentUser.id,
          business_name: businessName,
          country: country,
          business_type: $("supplierCity")?.value.trim() || null,
          description: description || null,
          contact_email: currentUser.email || null,
          contact_phone: phone || null,
          status: "pending"
        };

        const { error } = await supabase
          .from("supplier_applications")
          .insert(payload);

        if (error) throw error;

        message(
          applicationMessage,
          "Votre demande a été envoyée avec succès. Elle attend la validation de GLOBEXA.",
          "success"
        );

        applicationForm?.reset();

      } catch (error) {
        console.error(error);
        message(
          applicationMessage,
          error.message || "Impossible d'envoyer la demande.",
          "error"
        );
      }
    }

    function renderStoreForm() {
      if (!content) return;

      content.innerHTML = `
        <section class="panel">
          <h3>Créer votre boutique GLOBEXA</h3>
          <p class="muted">Présentez votre entreprise aux acheteurs internationaux.</p>

          <form id="gxStoreForm" class="form-box">
            <label>Nom de la boutique *</label>
            <input id="gxStoreName" required maxlength="100"
              placeholder="Exemple : Global Trading">

            <label>Pays *</label>
            <input id="gxStoreCountry" required
              placeholder="Pays de votre entreprise">

            <label>Description</label>
            <textarea id="gxStoreDescription" rows="4"
              placeholder="Présentez votre entreprise..."></textarea>

            <button class="primary-button" type="submit">
              Créer ma boutique
            </button>

            <p id="gxStoreMessage" class="message" aria-live="polite"></p>
          </form>
        </section>
      `;

      $("gxStoreForm")?.addEventListener("submit", createStore);
    }

    async function createStore(event) {
      event.preventDefault();

      const output = $("gxStoreMessage");

      try {
        await getUser();

        const name = $("gxStoreName").value.trim();
        const country = $("gxStoreCountry").value.trim();
        const description = $("gxStoreDescription").value.trim();

        if (!name || !country) {
          throw new Error("Remplissez les champs obligatoires.");
        }

        const slug = slugify(name) + "-" + currentUser.id.slice(0, 8);

        const { data, error } = await supabase
          .from("stores")
          .insert({
            owner_id: currentUser.id,
            name,
            slug,
            country,
            description: description || null,
            status: "active"
          })
          .select()
          .single();

        if (error) throw error;

        currentStore = data;

        message(output, "Votre boutique a été créée.", "success");
        await renderDashboard();

      } catch (error) {
        console.error(error);
        message(
          output,
          error.message || "Impossible de créer la boutique.",
          "error"
        );
      }
    }

    function renderProductForm() {
      const options = categories.map(category => `
        <option value="${escapeHTML(category.id)}">
          ${escapeHTML(category.name)}
        </option>
      `).join("");

      return `
        <section class="panel">
          <h3>Ajouter un produit</h3>

          <form id="gxProductForm" class="form-box">
            <label>Nom du produit *</label>
            <input id="gxProductName" required maxlength="150"
              placeholder="Nom du produit">

            <label>Catégorie</label>
            <select id="gxProductCategory">
              <option value="">Choisir une catégorie</option>
              ${options}
            </select>

            <label>Description</label>
            <textarea id="gxProductDescription" rows="4"
              placeholder="Décrivez votre produit..."></textarea>

            <label>Prix unitaire *</label>
            <input id="gxProductPrice" type="number" min="0"
              step="0.01" required placeholder="0.00">

            <label>Devise</label>
            <select id="gxProductCurrency">
              <option value="USD">USD — Dollar</option>
              <option value="EUR">EUR — Euro</option>
              <option value="CNY">CNY — Yuan chinois</option>
              <option value="XOF">XOF — Franc CFA</option>
              <option value="AED">AED — Dirham</option>
            </select>

            <label>Stock disponible *</label>
            <input id="gxProductStock" type="number" min="0"
              step="1" required value="1">

            <label>Quantité minimum de commande *</label>
            <input id="gxProductMOQ" type="number" min="1"
              step="1" required value="1">

            <label>Photos du produit (maximum 5)</label>
            <input id="gxProductImages" type="file"
              accept="image/jpeg,image/png,image/webp" multiple>

            <p class="muted">
              Formats acceptés : JPG, PNG et WebP. Taille maximale : 10 Mo par photo.
            </p>

            <button class="primary-button" type="submit">
              Publier le produit
            </button>

            <p id="gxProductMessage" class="message" aria-live="polite"></p>
          </form>
        </section>
      `;
    }

    async function uploadProductImages(productId, files) {
      const selected = Array.from(files || []).slice(0, 5);

      for (let index = 0; index < selected.length; index++) {
        const file = selected[index];

        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          throw new Error("Une photo possède un format non accepté.");
        }

        if (file.size > 10 * 1024 * 1024) {
          throw new Error("Chaque photo doit faire 10 Mo maximum.");
        }

        const extension = file.name.split(".").pop().toLowerCase();
        const path = `${currentUser.id}/${productId}/${Date.now()}-${index}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("product-images")
          .upload(path, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type
          });

        if (uploadError) throw uploadError;

        const { error: imageError } = await supabase
          .from("product_images")
          .insert({
            product_id: productId,
            storage_path: path,
            alt_text: file.name,
            sort_order: index
          });

        if (imageError) throw imageError;
      }
    }

    async function createProduct(event) {
      event.preventDefault();

      const output = $("gxProductMessage");

      try {
        await getUser();

        if (!currentStore) {
          throw new Error("Créez d'abord votre boutique.");
        }

        const name = $("gxProductName").value.trim();
        const price = Number($("gxProductPrice").value);
        const stock = Number($("gxProductStock").value);
        const moq = Number($("gxProductMOQ").value);
        const currencyCode = $("gxProductCurrency").value;

        if (!name || !Number.isFinite(price) || price < 0) {
          throw new Error("Vérifiez le nom et le prix du produit.");
        }

        if (!Number.isInteger(stock) || stock < 0) {
          throw new Error("Le stock doit être un nombre entier positif ou nul.");
        }

        if (!Number.isInteger(moq) || moq < 1) {
          throw new Error("La quantité minimum doit être au moins égale à 1.");
        }

        const payload = {
          store_id: currentStore.id,
          seller_id: currentUser.id,
          category_id: $("gxProductCategory").value || null,
          name,
          slug: slugify(name) + "-" + Date.now().toString().slice(-7),
          description: $("gxProductDescription").value.trim() || null,
          price,
          currency: currencyCode,
          stock_quantity: stock,
          minimum_order_quantity: moq,
          status: stock > 0 ? "active" : "out_of_stock",
          is_active: stock > 0
        };

        const { data, error } = await supabase
          .from("products")
          .insert(payload)
          .select("id")
          .single();

        if (error) throw error;

        const files = $("gxProductImages").files;

        if (files?.length) {
          await uploadProductImages(data.id, files);
        }

        message(output, "Produit enregistré avec succès.", "success");

        $("gxProductForm").reset();

        await loadProducts();
        await renderDashboard();

        if (GX.catalogue?.reload) {
          await GX.catalogue.reload();
        }

      } catch (error) {
        console.error(error);
        message(
          output,
          error.message || "Impossible d'enregistrer le produit.",
          "error"
        );
      }
    }

    function productImage(product) {
      const image = product.product_images?.[0];

      if (!image?.storage_path) {
        return "";
      }

      const { data } = supabase.storage
        .from("product-images")
        .getPublicUrl(image.storage_path);

      return data?.publicUrl || "";
    }

    function renderProductList() {
      if (!currentProducts.length) {
        return `
          <section class="panel">
            <h3>Mes produits</h3>
            <p class="muted">Vous n'avez pas encore ajouté de produit.</p>
          </section>
        `;
      }

      return `
        <section class="panel">
          <h3>Mes produits (${currentProducts.length})</h3>

          <div class="product-grid">
            ${currentProducts.map(product => {
              const imageUrl = productImage(product);

              return `
                <article class="panel">
                  ${imageUrl ? `
                    <img src="${escapeHTML(imageUrl)}"
                      alt="${escapeHTML(product.name)}"
                      loading="lazy"
                      style="width:100%;height:150px;object-fit:cover;border-radius:10px">
                  ` : ""}

                  <h4>${escapeHTML(product.name)}</h4>

                  <p>
                    <strong>${escapeHTML(currency(product.price, product.currency))}</strong>
                  </p>

                  <p class="muted">
                    Stock : ${Number(product.stock_quantity)}
                  </p>

                  <p class="muted">
                    Statut : ${escapeHTML(product.status)}
                  </p>

                  <button type="button"
                    class="secondary-button"
                    data-gx-edit-product="${escapeHTML(product.id)}">
                    Modifier
                  </button>

                  <button type="button"
                    class="secondary-button"
                    data-gx-delete-product="${escapeHTML(product.id)}">
                    Supprimer
                  </button>
                </article>
              `;
            }).join("")}
          </div>
        </section>
      `;
    }

    function renderEditForm(product) {
      const options = categories.map(category => `
        <option value="${escapeHTML(category.id)}"
          ${category.id === product.category_id ? "selected" : ""}>
          ${escapeHTML(category.name)}
        </option>
      `).join("");

      const panel = $("gxProductEditPanel");
      if (!panel) return;

      panel.innerHTML = `
        <section class="panel">
          <h3>Modifier le produit</h3>

          <form id="gxEditProductForm" class="form-box">
            <label>Nom</label>
            <input id="gxEditName" required
              value="${escapeHTML(product.name)}">

            <label>Catégorie</label>
            <select id="gxEditCategory">
              <option value="">Sans catégorie</option>
              ${options}
            </select>

            <label>Description</label>
            <textarea id="gxEditDescription" rows="4">${escapeHTML(product.description || "")}</textarea>

            <label>Prix</label>
            <input id="gxEditPrice" type="number" min="0"
              step="0.01" required value="${Number(product.price)}">

            <label>Devise</label>
            <select id="gxEditCurrency">
              ${["USD", "EUR", "CNY", "XOF", "AED"].map(code => `
                <option value="${code}"
                  ${code === product.currency ? "selected" : ""}>
                  ${code}
                </option>
              `).join("")}
            </select>

            <label>Stock</label>
            <input id="gxEditStock" type="number" min="0"
              required value="${Number(product.stock_quantity)}">

            <label>Quantité minimum</label>
            <input id="gxEditMOQ" type="number" min="1"
              required value="${Number(product.minimum_order_quantity)}">

            <button class="primary-button" type="submit">
              Enregistrer les modifications
            </button>

            <button class="secondary-button" type="button"
              id="gxCancelEdit">
              Annuler
            </button>

            <p id="gxEditMessage" class="message" aria-live="polite"></p>
          </form>
        </section>
      `;

      $("gxCancelEdit")?.addEventListener("click", () => {
        panel.innerHTML = "";
      });

      $("gxEditProductForm")?.addEventListener("submit", async event => {
        event.preventDefault();

        const output = $("gxEditMessage");

        try {
          const stock = Number($("gxEditStock").value);
          const price = Number($("gxEditPrice").value);
          const moq = Number($("gxEditMOQ").value);

          if (!Number.isInteger(stock) || stock < 0) {
            throw new Error("Stock invalide.");
          }

          if (!Number.isFinite(price) || price < 0) {
            throw new Error("Prix invalide.");
          }

          if (!Number.isInteger(moq) || moq < 1) {
            throw new Error("Quantité minimum invalide.");
          }

          const { error } = await supabase
            .from("products")
            .update({
              name: $("gxEditName").value.trim(),
              category_id: $("gxEditCategory").value || null,
              description: $("gxEditDescription").value.trim() || null,
              price,
              currency: $("gxEditCurrency").value,
              stock_quantity: stock,
              minimum_order_quantity: moq,
              status: stock > 0 ? "active" : "out_of_stock",
              is_active: stock > 0
            })
            .eq("id", product.id)
            .eq("seller_id", currentUser.id);

          if (error) throw error;

          notify("Produit modifié.", "success");

          await loadProducts();
          await renderDashboard();

          if (GX.catalogue?.reload) {
            await GX.catalogue.reload();
          }

        } catch (error) {
          console.error(error);
          message(output, error.message || "Modification impossible.", "error");
        }
      });
    }

    async function deleteProduct(productId) {
      const product = currentProducts.find(item => item.id === productId);
      if (!product) return;

      if (!confirm("Voulez-vous vraiment supprimer ce produit ?")) {
        return;
      }

      try {
        const { error } = await supabase
          .from("products")
          .delete()
          .eq("id", productId)
          .eq("seller_id", currentUser.id);

        if (error) throw error;

        notify("Produit supprimé.", "success");

        await loadProducts();
        await renderDashboard();

        if (GX.catalogue?.reload) {
          await GX.catalogue.reload();
        }

      } catch (error) {
        console.error(error);
        notify(error.message || "Suppression impossible.", "error");
      }
    }

    async function renderDashboard() {
      if (!content) return;

      showDashboard();

      await loadStore();

      if (!currentStore) {
        renderStoreForm();
        return;
      }

      await loadProducts();

      content.innerHTML = `
        <section class="panel">
          <h3>Ma boutique : ${escapeHTML(currentStore.name)}</h3>
          <p class="muted">
            Pays : ${escapeHTML(currentStore.country || "Non renseigné")}
          </p>
          <p class="muted">
            Statut : ${escapeHTML(currentStore.status)}
          </p>
          <p>${escapeHTML(currentStore.description || "")}</p>
        </section>

        ${renderProductForm()}

        <div id="gxProductEditPanel"></div>

        ${renderProductList()}
      `;

      $("gxProductForm")?.addEventListener("submit", createProduct);

      content.querySelectorAll("[data-gx-edit-product]").forEach(button => {
        button.addEventListener("click", () => {
          const product = currentProducts.find(item =>
            item.id === button.dataset.gxEditProduct
          );

          if (product) renderEditForm(product);
        });
      });

      content.querySelectorAll("[data-gx-delete-product]").forEach(button => {
        button.addEventListener("click", () => {
          deleteProduct(button.dataset.gxDeleteProduct);
        });
      });
    }

    async function init() {
      try {
        const user = await supabase.auth.getUser();

        if (!user.data.user) {
          if (dashboard) dashboard.hidden = true;
          return;
        }

        currentUser = user.data.user;

        await loadCategories();

        const application = await loadApplication();

        renderApplicationStatus(application);

        if (application?.status === "approved") {
          await renderDashboard();
        }

      } catch (error) {
        console.error("GLOBEXA fournisseur :", error);
        notify(error.message || "Erreur de chargement de l'espace fournisseur.", "error");
      }
    }

    applicationForm?.addEventListener("submit", submitApplication);

    supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        currentUser = session.user;
        setTimeout(init, 0);
      }

      if (event === "SIGNED_OUT") {
        currentUser = null;
        currentStore = null;
        currentProducts = [];

        if (dashboard) dashboard.hidden = true;
        if (applicationPanel) applicationPanel.hidden = true;
        if (content) content.innerHTML = "";
      }
    });

    GX.supplier = {
      init,
      reload: renderDashboard,
      getStore: () => currentStore,
      getProducts: () => currentProducts,
      isAdmin
    };

    init();
  });
})();
