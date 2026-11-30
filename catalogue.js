
/* ==========================================================
   GLOBEXA — CODE 2 : CATALOGUE
   Fichier : catalogue.js
   Base : Supabase GLOBEXA-MARKETPLACE
   ========================================================== */

(function () {
  "use strict";

  window.GLOBEXA_MODULES = window.GLOBEXA_MODULES || [];

  window.GLOBEXA_MODULES.push(function (GX) {

    const supabase = GX && GX.supabase;

    const CONFIG = {
      PRODUCTS_PER_PAGE: 12,
      MAX_PRODUCTS: 120,
      STORAGE_BUCKET: "product-images",
      FAVORITES_KEY: "globexa_favorites_v1"
    };

    const state = {
      products: [],
      categories: [],
      filteredProducts: [],
      currentPage: 1,
      selectedCategory: "",
      searchTerm: "",
      sortMode: "newest",
      favorites: loadFavorites(),
      loading: false
    };

    const elements = {
      searchForm: document.getElementById("searchForm"),
      searchInput: document.getElementById("searchInput"),
      searchType: document.getElementById("searchType"),
      searchButton: document.getElementById("searchButton"),

      categoryList: document.getElementById("categoryList"),
      categoryFilter: document.getElementById("categoryFilter"),
      sortProducts: document.getElementById("sortProducts"),
      resetFiltersButton: document.getElementById("resetFiltersButton"),

      productStatus: document.getElementById("productStatus"),
      productList: document.getElementById("productList"),
      productPagination: document.getElementById("productPagination"),

      newProductList: document.getElementById("newProductList"),
      popularProductList: document.getElementById("popularProductList"),
      favoriteProductList: document.getElementById("favoriteProductList"),
      favoritesMessage: document.getElementById("favoritesMessage")
    };

    /* ======================================================
       1. OUTILS GENERAUX
       ====================================================== */

    function escapeHTML(value) {
      return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }

    function safeImageURL(value) {
      if (!value) return "";

      try {
        const url = new URL(value, window.location.origin);

        if (url.protocol !== "https:" && url.protocol !== "http:") {
          return "";
        }

        return url.href;
      } catch {
        return "";
      }
    }

    function formatPrice(price, currency) {
      const amount = Number(price || 0);
      const code = String(currency || "USD").trim().toUpperCase();

      try {
        return new Intl.NumberFormat("fr-FR", {
          style: "currency",
          currency: code,
          maximumFractionDigits: 2
        }).format(amount);
      } catch {
        return amount.toLocaleString("fr-FR") + " " + code;
      }
    }

    function formatDate(dateValue) {
      if (!dateValue) return "";

      const date = new Date(dateValue);

      if (Number.isNaN(date.getTime())) return "";

      return date.toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "short",
        year: "numeric"
      });
    }

    function setStatus(message, type) {
      if (!elements.productStatus) return;

      elements.productStatus.textContent = message;
      elements.productStatus.className = "message";

      if (type) {
        elements.productStatus.classList.add(type);
      }
    }

    function notify(message) {
      if (GX && typeof GX.showToast === "function") {
        GX.showToast(message);
        return;
      }

      const toast = document.getElementById("globexaToast");

      if (toast) {
        toast.textContent = message;
        toast.hidden = false;

        window.clearTimeout(toast._globexaTimer);

        toast._globexaTimer = window.setTimeout(function () {
          toast.hidden = true;
        }, 3500);
      }
    }

    function loadFavorites() {
      try {
        const stored = localStorage.getItem(CONFIG.FAVORITES_KEY);
        const parsed = JSON.parse(stored || "[]");

        return new Set(
          Array.isArray(parsed) ? parsed.map(String) : []
        );
      } catch {
        return new Set();
      }
    }

    function saveFavorites() {
      try {
        localStorage.setItem(
          CONFIG.FAVORITES_KEY,
          JSON.stringify(Array.from(state.favorites))
        );
      } catch (error) {
        console.warn("GLOBEXA : favoris non enregistrés.", error);
      }
    }

    function getProductImage(product) {
      const images = product.product_images || [];

      if (images.length > 0) {
        const image = images
          .slice()
          .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))[0];

        if (image.storage_path) {
          if (/^https?:\/\//i.test(image.storage_path)) {
            return safeImageURL(image.storage_path);
          }

          const result = supabase.storage
            .from(CONFIG.STORAGE_BUCKET)
            .getPublicUrl(image.storage_path);

          return safeImageURL(result.data?.publicUrl);
        }
      }

      return "";
    }

    function getProductCategory(product) {
      if (product.categories && product.categories.name) {
        return product.categories.name;
      }

      return "Autre";
    }

    function getProductStore(product) {
      if (product.stores && product.stores.name) {
        return product.stores.name;
      }

      return "Fournisseur GLOBEXA";
    }

    function dispatch(name, detail) {
      window.dispatchEvent(
        new CustomEvent(name, { detail: detail || {} })
      );
    }

    /* ======================================================
       2. CHARGEMENT DES CATEGORIES
       ====================================================== */

    async function loadCategories() {
      if (!supabase) return;

      const { data, error } = await supabase
        .from("categories")
        .select("id, name, slug, description, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });

      if (error) {
        console.error("GLOBEXA catégories :", error.message);
        return;
      }

      state.categories = data || [];

      renderCategories();
    }

    function renderCategories() {
      if (elements.categoryList) {
        if (state.categories.length === 0) {
          elements.categoryList.innerHTML =
            '<p class="muted">Les catégories seront bientôt disponibles.</p>';
        } else {
          elements.categoryList.innerHTML = state.categories
            .map(function (category) {
              return `
                <button
                  type="button"
                  data-category="${escapeHTML(category.id)}"
                  class="category-button"
                >
                  ${escapeHTML(category.name)}
                </button>
              `;
            })
            .join("");
        }
      }

      if (elements.categoryFilter) {
        const selected = state.selectedCategory;

        elements.categoryFilter.innerHTML =
          '<option value="">Toutes les catégories</option>' +
          state.categories.map(function (category) {
            return `
              <option value="${escapeHTML(category.id)}">
                ${escapeHTML(category.name)}
              </option>
            `;
          }).join("");

        elements.categoryFilter.value = selected;
      }
    }

    /* ======================================================
       3. CHARGEMENT DES PRODUITS
       ====================================================== */

    async function loadProducts() {
      if (!supabase) {
        setStatus(
          "La connexion à Supabase n'est pas encore initialisée.",
          "error"
        );
        return;
      }

      if (state.loading) return;

      state.loading = true;

      setStatus("Chargement des produits GLOBEXA...", "");

      if (elements.productList) {
        elements.productList.innerHTML =
          '<p class="loading-text">Chargement des produits...</p>';
      }

      try {
        const { data, error } = await supabase
          .from("products")
          .select(`
            id,
            store_id,
            seller_id,
            category_id,
            name,
            slug,
            description,
            price,
            currency,
            minimum_order_quantity,
            stock_quantity,
            status,
            is_active,
            created_at,
            product_images (
              storage_path,
              alt_text,
              sort_order
            ),
            stores (
              name,
              country,
              logo_url,
              status
            ),
            categories (
              name,
              slug
            )
          `)
          .eq("status", "active")
          .eq("is_active", true)
          .order("created_at", { ascending: false })
          .limit(CONFIG.MAX_PRODUCTS);

        if (error) {
          throw error;
        }

        state.products = (data || []).filter(function (product) {
          return (
            product.status === "active" &&
            product.is_active === true &&
            Number(product.stock_quantity) > 0 &&
            (!product.stores || product.stores.status === "active")
          );
        });

        state.currentPage = 1;

        applyFilters();

        renderNewProducts();
        renderPopularProducts();

        setStatus(
          state.products.length + " produit(s) disponible(s).",
          "success"
        );

      } catch (error) {
        console.error("GLOBEXA chargement catalogue :", error);

        state.products = [];
        state.filteredProducts = [];

        renderAll();

        setStatus(
          "Impossible de charger les produits. Vérifie la connexion et les autorisations Supabase.",
          "error"
        );

      } finally {
        state.loading = false;
      }
    }

    /* ======================================================
       4. RECHERCHE, FILTRES ET TRI
       ====================================================== */

    function applyFilters() {
      let result = [...state.products];

      if (state.selectedCategory) {
        result = result.filter(function (product) {
          return product.category_id === state.selectedCategory;
        });
      }

      if (state.searchTerm) {
        const term = state.searchTerm.toLocaleLowerCase("fr");

        result = result.filter(function (product) {
          const searchableText = [
            product.name,
            product.description,
            getProductCategory(product),
            getProductStore(product),
            product.stores?.country
          ]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase("fr");

          return searchableText.includes(term);
        });
      }

      switch (state.sortMode) {
        case "price-low":
          result.sort((a, b) => Number(a.price) - Number(b.price));
          break;

        case "price-high":
          result.sort((a, b) => Number(b.price) - Number(a.price));
          break;

        case "oldest":
          result.sort(
            (a, b) =>
              new Date(a.created_at) - new Date(b.created_at)
          );
          break;

        case "newest":
        default:
          result.sort(
            (a, b) =>
              new Date(b.created_at) - new Date(a.created_at)
          );
          break;
      }

      state.filteredProducts = result;
      state.currentPage = 1;

      renderProductList();
      renderPagination();
      renderFavorites();
    }

    function resetFilters() {
      state.selectedCategory = "";
      state.searchTerm = "";
      state.sortMode = "newest";
      state.currentPage = 1;

      if (elements.searchInput) {
        elements.searchInput.value = "";
      }

      if (elements.categoryFilter) {
        elements.categoryFilter.value = "";
      }

      if (elements.sortProducts) {
        elements.sortProducts.value = "newest";
      }

      applyFilters();

      setStatus(
        "Tous les produits disponibles sont affichés.",
        "success"
      );
    }

    /* ======================================================
       5. CREATION DES CARTES PRODUITS
       ====================================================== */

    function createProductCard(product) {
      const id = String(product.id);
      const image = getProductImage(product);
      const favorite = state.favorites.has(id);

      const imageHTML = image
        ? `
          <img
            src="${escapeHTML(image)}"
            alt="${escapeHTML(product.name)}"
            loading="lazy"
          >
        `
        : `
          <div
            class="product-placeholder"
            role="img"
            aria-label="Image non disponible"
            style="
              height:180px;
              display:grid;
              place-items:center;
              background:#f0f3f7;
              color:#718096;
              font-size:13px;
            "
          >
            Image non disponible
          </div>
        `;

      return `
        <article class="product-card" data-product-id="${escapeHTML(id)}">

          <button
            type="button"
            class="favorite-button ${favorite ? "active" : ""}"
            data-action="favorite"
            data-id="${escapeHTML(id)}"
            aria-label="${favorite ? "Retirer des favoris" : "Ajouter aux favoris"}"
            aria-pressed="${favorite}"
          >
            ${favorite ? "♥" : "♡"}
          </button>

          <button
            type="button"
            class="product-image-link"
            data-action="details"
            data-id="${escapeHTML(id)}"
            aria-label="Voir ${escapeHTML(product.name)}"
            style="display:block;width:100%;padding:0;border:0;background:transparent;"
          >
            ${imageHTML}
          </button>

          <div class="product-card-body">

            <h3>${escapeHTML(product.name)}</h3>

            <p class="product-price">
              ${escapeHTML(formatPrice(product.price, product.currency))}
            </p>

            <p class="product-meta">
              Minimum : ${escapeHTML(product.minimum_order_quantity || 1)}
              unité(s)
            </p>

            <p class="product-meta">
              Stock : ${escapeHTML(product.stock_quantity)}
            </p>

            <p class="product-meta">
              ${escapeHTML(getProductStore(product))}
              ${product.stores?.country
                ? " · " + escapeHTML(product.stores.country)
                : ""}
            </p>

            <button
              type="button"
              data-action="details"
              data-id="${escapeHTML(id)}"
            >
              Voir le produit
            </button>

            <button
              type="button"
              data-action="cart"
              data-id="${escapeHTML(id)}"
              style="background:#092746;"
            >
              Ajouter au panier
            </button>

          </div>
        </article>
      `;
    }

    function renderProductGrid(container, products, emptyMessage) {
      if (!container) return;

      if (!products || products.length === 0) {
        container.innerHTML = `
          <p class="muted">${escapeHTML(emptyMessage)}</p>
        `;
        return;
      }

      container.innerHTML = products
        .map(createProductCard)
        .join("");
    }

    /* ======================================================
       6. AFFICHAGE DU CATALOGUE
       ====================================================== */

    function renderProductList() {
      if (!elements.productList) return;

      const start =
        (state.currentPage - 1) * CONFIG.PRODUCTS_PER_PAGE;

      const pageProducts = state.filteredProducts.slice(
        start,
        start + CONFIG.PRODUCTS_PER_PAGE
      );

      renderProductGrid(
        elements.productList,
        pageProducts,
        "Aucun produit ne correspond à votre recherche."
      );

      if (state.filteredProducts.length === 0) {
        setStatus("Aucun produit trouvé.", "");
      } else {
        setStatus(
          state.filteredProducts.length + " produit(s) trouvé(s).",
          "success"
        );
      }
    }

    function renderNewProducts() {
      const products = [...state.products]
        .sort(
          (a, b) =>
            new Date(b.created_at) - new Date(a.created_at)
        )
        .slice(0, 8);

      renderProductGrid(
        elements.newProductList,
        products,
        "Aucun nouveau produit publié pour le moment."
      );
    }

    function renderPopularProducts() {
      /*
       * Le schéma actuel ne possède pas encore de compteur
       * public de ventes ou de vues. Nous ne fabriquons donc
       * pas de classement artificiel de popularité.
       *
       * Cette sélection affiche les produits actifs récents.
       * Un classement réel pourra être ajouté avec les
       * statistiques de ventes.
       */

      const products = [...state.products].slice(0, 8);

      renderProductGrid(
        elements.popularProductList,
        products,
        "Les produits à découvrir apparaîtront ici."
      );
    }

    function renderFavorites() {
      const favorites = state.products.filter(function (product) {
        return state.favorites.has(String(product.id));
      });

      renderProductGrid(
        elements.favoriteProductList,
        favorites,
        "Vous n'avez pas encore ajouté de produit aux favoris."
      );

      if (elements.favoritesMessage) {
        elements.favoritesMessage.textContent =
          favorites.length > 0
            ? favorites.length + " produit(s) dans vos favoris."
            : "Ajoutez vos produits préférés en cliquant sur le cœur.";
      }
    }

    function renderAll() {
      renderProductList();
      renderPagination();
      renderNewProducts();
      renderPopularProducts();
      renderFavorites();
    }

    /* ======================================================
       7. PAGINATION
       ====================================================== */

    function renderPagination() {
      const container = elements.productPagination;

      if (!container) return;

      const totalPages = Math.ceil(
        state.filteredProducts.length / CONFIG.PRODUCTS_PER_PAGE
      );

      if (totalPages <= 1) {
        container.innerHTML = "";
        return;
      }

      let html = "";

      html += `
        <button
          type="button"
          data-page="${state.currentPage - 1}"
          ${state.currentPage === 1 ? "disabled" : ""}
        >
          Précédent
        </button>
      `;

      for (let page = 1; page <= totalPages; page++) {
        html += `
          <button
            type="button"
            data-page="${page}"
            class="${page === state.currentPage ? "active" : ""}"
            aria-current="${page === state.currentPage ? "page" : "false"}"
          >
            ${page}
          </button>
        `;
      }

      html += `
        <button
          type="button"
          data-page="${state.currentPage + 1}"
          ${state.currentPage === totalPages ? "disabled" : ""}
        >
          Suivant
        </button>
      `;

      container.innerHTML = html;
    }

    function changePage(page) {
      const totalPages = Math.ceil(
        state.filteredProducts.length / CONFIG.PRODUCTS_PER_PAGE
      );

      const requestedPage = Number(page);

      if (
        !Number.isInteger(requestedPage) ||
        requestedPage < 1 ||
        requestedPage > totalPages
      ) {
        return;
      }

      state.currentPage = requestedPage;

      renderProductList();
      renderPagination();

      elements.productList?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }

    /* ======================================================
       8. FAVORIS
       ====================================================== */

    function toggleFavorite(productId) {
      const id = String(productId);

      if (state.favorites.has(id)) {
        state.favorites.delete(id);
        notify("Produit retiré des favoris.");
      } else {
        state.favorites.add(id);
        notify("Produit ajouté aux favoris.");
      }

      saveFavorites();

      renderProductList();
      renderFavorites();
      renderNewProducts();
      renderPopularProducts();
    }

    /* ======================================================
       9. OUVERTURE D'UN PRODUIT
       ====================================================== */

    function openProduct(productId) {
      const product = state.products.find(function (item) {
        return String(item.id) === String(productId);
      });

      if (!product) {
        notify("Produit introuvable ou indisponible.");
        return;
      }

      dispatch("globexa:open-product", {
        product: product
      });

      if (GX && typeof GX.openProductDetail === "function") {
        GX.openProductDetail(product);
      }
    }

    /* ======================================================
       10. AJOUT AU PANIER
       ====================================================== */

    function addToCart(productId) {
      const product = state.products.find(function (item) {
        return String(item.id) === String(productId);
      });

      if (!product) {
        notify("Ce produit n'est plus disponible.");
        return;
      }

      dispatch("globexa:add-to-cart", {
        product: product,
        quantity: Number(product.minimum_order_quantity || 1)
      });

      if (GX && GX.cart && typeof GX.cart.add === "function") {
        GX.cart.add(
          product,
          Number(product.minimum_order_quantity || 1)
        );
      } else {
        notify("Produit sélectionné. Le panier sera connecté dans son module.");
      }
    }

    /* ======================================================
       11. EVENEMENTS DU CATALOGUE
       ====================================================== */

    function bindEvents() {

      if (elements.searchForm) {
        elements.searchForm.addEventListener("submit", function (event) {
          event.preventDefault();

          state.searchTerm =
            elements.searchInput?.value.trim() || "";

          applyFilters();
        });
      }

      if (elements.searchButton && !elements.searchForm) {
        elements.searchButton.addEventListener("click", function () {
          state.searchTerm =
            elements.searchInput?.value.trim() || "";

          applyFilters();
        });
      }

      if (elements.categoryFilter) {
        elements.categoryFilter.addEventListener("change", function () {
          state.selectedCategory = this.value || "";
          applyFilters();
        });
      }

      if (elements.sortProducts) {
        elements.sortProducts.addEventListener("change", function () {
          state.sortMode = this.value || "newest";
          applyFilters();
        });
      }

      if (elements.resetFiltersButton) {
        elements.resetFiltersButton.addEventListener(
          "click",
          resetFilters
        );
      }

      if (elements.categoryList) {
        elements.categoryList.addEventListener("click", function (event) {
          const button = event.target.closest("[data-category]");

          if (!button) return;

          state.selectedCategory = button.dataset.category || "";

          if (elements.categoryFilter) {
            elements.categoryFilter.value = state.selectedCategory;
          }

          applyFilters();

          elements.productList?.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
        });
      }

      document.addEventListener("click", function (event) {

        const actionButton = event.target.closest("[data-action]");

        if (actionButton) {
          const action = actionButton.dataset.action;
          const productId = actionButton.dataset.id;

          if (!productId) return;

          if (action === "favorite") {
            event.preventDefault();
            toggleFavorite(productId);
            return;
          }

          if (action === "details") {
            event.preventDefault();
            openProduct(productId);
            return;
          }

          if (action === "cart") {
            event.preventDefault();
            addToCart(productId);
            return;
          }
        }

        const pageButton = event.target.closest(
          "#productPagination [data-page]"
        );

        if (pageButton) {
          changePage(pageButton.dataset.page);
        }
      });
    }

    /* ======================================================
       12. INITIALISATION
       ====================================================== */

    async function init() {

      if (!supabase) {
        console.error(
          "GLOBEXA : client Supabase absent. Vérifier app.js."
        );

        setStatus(
          "Le catalogue attend la connexion Supabase.",
          "error"
        );

        return;
      }

      bindEvents();

      await loadCategories();
      await loadProducts();

      console.info("GLOBEXA : catalogue initialisé.");
    }

    /* ======================================================
       13. API PUBLIQUE DU MODULE
       ====================================================== */

    GX.catalogue = {
      reload: loadProducts,
      reloadCategories: loadCategories,
      search: function (term) {
        state.searchTerm = String(term || "");
        if (elements.searchInput) {
          elements.searchInput.value = state.searchTerm;
        }
        applyFilters();
      },
      reset: resetFilters,
      getProducts: function () {
        return [...state.products];
      },
      getProduct: function (id) {
        return state.products.find(
          product => String(product.id) === String(id)
        ) || null;
      },
      getFavorites: function () {
        return [...state.favorites];
      },
      openProduct: openProduct,
      addToCart: addToCart
    };

    init();

  });

})();
