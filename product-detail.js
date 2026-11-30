
/* ==========================================================
   GLOBEXA — CODE 3 : FICHES DETAILLEES DES PRODUITS
   Fichier : product-detail.js
   Compatible avec Code 0, Code 1 et Code 2
   ========================================================== */

(function () {
  "use strict";

  window.GLOBEXA_MODULES = window.GLOBEXA_MODULES || [];

  window.GLOBEXA_MODULES.push(function (GX) {

    const supabase = GX && GX.supabase;

    const modal = document.getElementById("productDetailModal");
    const content = document.getElementById("productDetailContent");
    const closeButton = document.getElementById("closeProductDetail");

    let currentProduct = null;
    let currentQuantity = 1;
    let currentImageIndex = 0;
    let isLoading = false;
    let isRequestingQuote = false;

    /* ======================================================
       1. OUTILS
       ====================================================== */

    function escapeHTML(value) {
      return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }

    function notify(message) {
      if (GX && typeof GX.showToast === "function") {
        GX.showToast(message);
        return;
      }

      const toast = document.getElementById("globexaToast");

      if (!toast) {
        alert(message);
        return;
      }

      toast.textContent = message;
      toast.hidden = false;

      clearTimeout(toast._globexaTimer);

      toast._globexaTimer = setTimeout(function () {
        toast.hidden = true;
      }, 3500);
    }

    function formatPrice(price, currency) {
      const amount = Number(price || 0);
      const code = String(currency || "USD").toUpperCase();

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

    function formatDate(value) {
      if (!value) return "Non renseignée";

      const date = new Date(value);

      if (Number.isNaN(date.getTime())) {
        return "Non renseignée";
      }

      return date.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric"
      });
    }

    function dispatch(name, detail) {
      window.dispatchEvent(
        new CustomEvent(name, {
          detail: detail || {}
        })
      );
    }

    function getStore(product) {
      return product?.stores || {};
    }

    function getCategory(product) {
      return product?.categories?.name || "Non classé";
    }

    /* ======================================================
       2. GESTION DES IMAGES
       ====================================================== */

    function getImages(product) {
      const images = [];

      const productImages = Array.isArray(product.product_images)
        ? product.product_images
        : [];

      productImages
        .slice()
        .sort(function (a, b) {
          return Number(a.sort_order || 0) -
            Number(b.sort_order || 0);
        })
        .forEach(function (image) {
          let url = "";

          if (image.storage_path) {
            if (/^https?:\/\//i.test(image.storage_path)) {
              url = image.storage_path;
            } else if (supabase) {
              const result = supabase.storage
                .from("product-images")
                .getPublicUrl(image.storage_path);

              url = result.data?.publicUrl || "";
            }
          }

          if (url && /^https?:\/\//i.test(url)) {
            images.push({
              url: url,
              alt: image.alt_text || product.name
            });
          }
        });

      if (images.length === 0 && product.image_url) {
        if (/^https?:\/\//i.test(product.image_url)) {
          images.push({
            url: product.image_url,
            alt: product.name
          });
        }
      }

      return images;
    }

    function renderGallery() {
      if (!currentProduct || !content) return;

      const images = getImages(currentProduct);
      const mainImage = images[currentImageIndex];

      const gallery = content.querySelector("#gxProductGallery");

      if (!gallery) return;

      if (images.length === 0) {
        gallery.innerHTML = `
          <div class="gx-no-image">
            Image du produit non disponible
          </div>
        `;
        return;
      }

      gallery.innerHTML = `
        <div class="gx-main-image">
          <img
            src="${escapeHTML(mainImage.url)}"
            alt="${escapeHTML(mainImage.alt)}"
          >
        </div>

        <div class="gx-thumbnails">
          ${images.map(function (image, index) {
            return `
              <button
                type="button"
                class="gx-thumbnail ${index === currentImageIndex ? "active" : ""}"
                data-image-index="${index}"
                aria-label="Afficher la photo ${index + 1}"
              >
                <img
                  src="${escapeHTML(image.url)}"
                  alt="${escapeHTML(image.alt)}"
                  loading="lazy"
                >
              </button>
            `;
          }).join("")}
        </div>
      `;
    }

    /* ======================================================
       3. AFFICHAGE DE LA FICHE PRODUIT
       ====================================================== */

    function renderProduct(product) {
      if (!content) return;

      const store = getStore(product);

      const minimum = Math.max(
        1,
        Number(product.minimum_order_quantity || 1)
      );

      const stock = Math.max(
        0,
        Number(product.stock_quantity || 0)
      );

      currentQuantity = minimum;
      currentImageIndex = 0;

      const images = getImages(product);
      const firstImage = images[0];

      const storeName = store.name || "Fournisseur GLOBEXA";
      const storeCountry = store.country || "Pays non renseigné";

      content.innerHTML = `
        <div class="gx-product-detail">

          <div class="gx-product-detail-grid">

            <section class="gx-product-gallery-column">
              <div id="gxProductGallery">
                ${
                  firstImage
                    ? `
                      <div class="gx-main-image">
                        <img
                          src="${escapeHTML(firstImage.url)}"
                          alt="${escapeHTML(product.name)}"
                        >
                      </div>
                    `
                    : `
                      <div class="gx-no-image">
                        Image du produit non disponible
                      </div>
                    `
                }
              </div>
            </section>

            <section class="gx-product-information">

              <div class="gx-product-category">
                ${escapeHTML(getCategory(product))}
              </div>

              <h2>${escapeHTML(product.name)}</h2>

              <div class="gx-product-price">
                ${escapeHTML(formatPrice(product.price, product.currency))}
              </div>

              <p class="gx-product-stock">
                ${
                  stock > 0
                    ? "Disponible : " + stock + " unité(s)"
                    : "Stock indisponible"
                }
              </p>

              <div class="gx-product-facts">

                <div>
                  <span>Commande minimale</span>
                  <strong>${minimum} unité(s)</strong>
                </div>

                <div>
                  <span>Devise</span>
                  <strong>${escapeHTML(product.currency || "USD")}</strong>
                </div>

                <div>
                  <span>Fournisseur</span>
                  <strong>${escapeHTML(storeName)}</strong>
                </div>

                <div>
                  <span>Pays du fournisseur</span>
                  <strong>${escapeHTML(storeCountry)}</strong>
                </div>

                <div>
                  <span>Catégorie</span>
                  <strong>${escapeHTML(getCategory(product))}</strong>
                </div>

                <div>
                  <span>Publié le</span>
                  <strong>${escapeHTML(formatDate(product.created_at))}</strong>
                </div>

              </div>

              <div class="gx-quantity-box">

                <label for="gxProductQuantity">
                  Quantité souhaitée
                </label>

                <div class="gx-quantity-controls">

                  <button
                    type="button"
                    data-quantity-action="minus"
                    aria-label="Diminuer la quantité"
                  >−</button>

                  <input
                    id="gxProductQuantity"
                    type="number"
                    min="${minimum}"
                    max="${stock}"
                    step="1"
                    value="${minimum}"
                    inputmode="numeric"
                  >

                  <button
                    type="button"
                    data-quantity-action="plus"
                    aria-label="Augmenter la quantité"
                  >+</button>

                </div>

                <p>
                  Quantité minimale : ${minimum}
                </p>

              </div>

              <div class="gx-total-price">
                <span>Total estimé</span>
                <strong id="gxProductTotal">
                  ${escapeHTML(formatPrice(
                    Number(product.price) * minimum,
                    product.currency
                  ))}
                </strong>
              </div>

              <div class="gx-product-actions">

                <button
                  type="button"
                  class="gx-add-cart-button"
                  id="gxDetailAddToCart"
                  ${stock < minimum ? "disabled" : ""}
                >
                  Ajouter au panier
                </button>

                <button
                  type="button"
                  class="gx-contact-supplier-button"
                  id="gxContactSupplier"
                >
                  Contacter le fournisseur
                </button>

                <button
                  type="button"
                  class="gx-rfq-button"
                  id="gxRequestQuote"
                >
                  Demander un devis
                </button>

              </div>

            </section>

          </div>

          <section class="gx-description-section">

            <h3>Description du produit</h3>

            <p>
              ${
                product.description
                  ? escapeHTML(product.description)
                  : "Aucune description n'a été fournie par le fournisseur."
              }
            </p>

          </section>

          <section class="gx-supplier-section">

            <h3>Informations du fournisseur</h3>

            <p>
              <strong>Entreprise :</strong>
              ${escapeHTML(storeName)}
            </p>

            <p>
              <strong>Pays :</strong>
              ${escapeHTML(storeCountry)}
            </p>

          </section>

          <p class="gx-security-notice">
            GLOBEXA facilite les échanges entre acheteurs et fournisseurs.
            Vérifiez les conditions de vente et de livraison avant de confirmer
            une commande.
          </p>

        </div>

        <style>
          .gx-product-detail {
            color: #25364a;
          }

          .gx-product-detail-grid {
            display: grid;
            grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
            gap: 25px;
          }

          .gx-main-image {
            width: 100%;
            min-height: 280px;
            background: #f4f6f9;
            border-radius: 9px;
            overflow: hidden;
            display: grid;
            place-items: center;
          }

          .gx-main-image img {
            display: block;
            width: 100%;
            max-height: 420px;
            object-fit: contain;
          }

          .gx-no-image {
            min-height: 250px;
            display: grid;
            place-items: center;
            background: #f1f4f7;
            color: #718096;
            border-radius: 8px;
            text-align: center;
            padding: 20px;
          }

          .gx-thumbnails {
            display: flex;
            gap: 8px;
            flex-wrap: wrap;
            margin-top: 12px;
          }

          .gx-thumbnail {
            width: 65px;
            height: 65px;
            padding: 3px;
            border: 1px solid #dce3eb;
            border-radius: 6px;
            background: white;
            overflow: hidden;
          }

          .gx-thumbnail.active {
            border: 2px solid #f28c28;
          }

          .gx-thumbnail img {
            width: 100%;
            height: 100%;
            object-fit: cover;
          }

          .gx-product-category {
            color: #df7412;
            font-size: 12px;
            font-weight: 700;
            text-transform: uppercase;
          }

          .gx-product-information h2 {
            margin: 8px 0;
            color: #092746;
            font-size: 23px;
            line-height: 1.35;
          }

          .gx-product-price {
            margin: 14px 0;
            color: #df7412;
            font-size: 26px;
            font-weight: 800;
          }

          .gx-product-stock {
            color: #16834b;
            font-weight: 700;
            font-size: 13px;
          }

          .gx-product-facts {
            margin: 18px 0;
            border-top: 1px solid #e1e7ee;
          }

          .gx-product-facts div {
            display: flex;
            justify-content: space-between;
            gap: 12px;
            padding: 9px 0;
            border-bottom: 1px solid #e1e7ee;
            font-size: 12px;
          }

          .gx-product-facts span {
            color: #718096;
          }

          .gx-product-facts strong {
            color: #092746;
            text-align: right;
          }

          .gx-quantity-box {
            margin-top: 17px;
          }

          .gx-quantity-box label {
            display: block;
            margin-bottom: 8px;
            font-size: 13px;
            font-weight: 700;
          }

          .gx-quantity-controls {
            display: flex;
            align-items: center;
            width: 165px;
            height: 42px;
            border: 1px solid #dce3eb;
            border-radius: 6px;
            overflow: hidden;
          }

          .gx-quantity-controls button {
            width: 42px;
            height: 100%;
            border: 0;
            background: #f1f4f7;
            color: #092746;
            font-size: 20px;
          }

          .gx-quantity-controls input {
            width: 80px;
            height: 100%;
            min-width: 0;
            text-align: center;
            border: 0;
            outline: 0;
            font-weight: 700;
          }

          .gx-quantity-box p {
            color: #718096;
            font-size: 11px;
          }

          .gx-total-price {
            display: flex;
            justify-content: space-between;
            gap: 10px;
            margin: 15px 0;
            padding: 13px;
            background: #fff7ed;
            border-radius: 6px;
            font-size: 13px;
          }

          .gx-total-price strong {
            color: #df7412;
            font-size: 17px;
          }

          .gx-product-actions {
            display: flex;
            flex-direction: column;
            gap: 9px;
          }

          .gx-product-actions button {
            min-height: 43px;
            padding: 10px 14px;
            border: 0;
            border-radius: 6px;
            font-weight: 700;
          }

          .gx-add-cart-button {
            background: #f28c28;
            color: white;
          }

          .gx-contact-supplier-button {
            background: #092746;
            color: white;
          }

          .gx-rfq-button {
            background: white;
            border: 1px solid #092746 !important;
            color: #092746;
          }

          .gx-product-actions button:disabled {
            opacity: .5;
            cursor: not-allowed;
          }

          .gx-description-section,
          .gx-supplier-section {
            margin-top: 25px;
            padding-top: 18px;
            border-top: 1px solid #e1e7ee;
          }

          .gx-description-section h3,
          .gx-supplier-section h3 {
            color: #092746;
            font-size: 17px;
          }

          .gx-description-section p,
          .gx-supplier-section p {
            font-size: 13px;
            line-height: 1.8;
            overflow-wrap: anywhere;
          }

          .gx-security-notice {
            margin-top: 20px;
            padding: 12px;
            background: #f1f5f9;
            color: #526579;
            border-radius: 6px;
            font-size: 11px;
          }

          @media (max-width: 600px) {
            .gx-product-detail-grid {
              grid-template-columns: 1fr;
              gap: 18px;
            }

            .gx-main-image {
              min-height: 210px;
            }

            .gx-product-information h2 {
              font-size: 20px;
            }

            .gx-product-price {
              font-size: 23px;
            }
          }
        </style>
      `;

      bindDetailEvents();
    }

    /* ======================================================
       4. QUANTITE ET TOTAL
       ====================================================== */

    function getMinimum() {
      return Math.max(
        1,
        Number(currentProduct?.minimum_order_quantity || 1)
      );
    }

    function getStock() {
      return Math.max(
        0,
        Number(currentProduct?.stock_quantity || 0)
      );
    }

    function updateQuantity(value) {
      const minimum = getMinimum();
      const stock = getStock();

      let quantity = Math.floor(Number(value));

      if (!Number.isFinite(quantity)) {
        quantity = minimum;
      }

      quantity = Math.max(minimum, quantity);

      if (stock > 0) {
        quantity = Math.min(quantity, stock);
      }

      currentQuantity = quantity;

      const input = document.getElementById("gxProductQuantity");

      if (input) {
        input.value = String(quantity);
      }

      updateTotal();
    }

    function updateTotal() {
      if (!currentProduct) return;

      const total = Number(currentProduct.price || 0) *
        currentQuantity;

      const totalElement = document.getElementById("gxProductTotal");

      if (totalElement) {
        totalElement.textContent = formatPrice(
          total,
          currentProduct.currency
        );
      }
    }

    /* ======================================================
       5. AJOUT AU PANIER
       ====================================================== */

    function addCurrentProductToCart() {
      if (!currentProduct) return;

      if (getStock() < currentQuantity) {
        notify("La quantité demandée dépasse le stock disponible.");
        return;
      }

      if (GX.cart && typeof GX.cart.add === "function") {
        GX.cart.add(currentProduct, currentQuantity);
      } else {
        dispatch("globexa:add-to-cart", {
          product: currentProduct,
          quantity: currentQuantity
        });
      }

      notify("Produit envoyé au panier.");
    }

    /* ======================================================
       6. CONTACTER LE FOURNISSEUR
       ====================================================== */

    function contactSupplier() {
      if (!currentProduct) return;

      const store = getStore(currentProduct);

      dispatch("globexa:contact-supplier", {
        product: currentProduct,
        store: store,
        sellerId: currentProduct.seller_id
      });

      if (
        GX.messages &&
        typeof GX.messages.contactSupplier === "function"
      ) {
        GX.messages.contactSupplier(currentProduct);
        return;
      }

      notify("La messagerie sera disponible après l'activation de son module.");
    }

    /* ======================================================
       7. DEMANDE DE DEVIS — CORRIGÉE
       ====================================================== */

    async function requestQuote() {
      if (!currentProduct) {
        notify("Veuillez d'abord ouvrir une fiche produit.");
        return;
      }

      if (isRequestingQuote) return;

      const button = document.getElementById("gxRequestQuote");

      if (!GX.rfq || typeof GX.rfq.openRequest !== "function") {
        notify("Le module de demande de devis n'est pas encore prêt. Rechargez la page et réessayez.");
        console.error("GLOBEXA : GX.rfq.openRequest est indisponible.");
        return;
      }

      isRequestingQuote = true;

      if (button) {
        button.disabled = true;
        button.textContent = "Ouverture en cours...";
      }

      try {
        dispatch("globexa:request-quote", {
          product: currentProduct,
          quantity: currentQuantity
        });

        await GX.rfq.openRequest(
          currentProduct,
          currentQuantity
        );

      } catch (error) {
        console.error("GLOBEXA demande de devis :", error);

        notify(
          error?.message ||
          "Impossible d'ouvrir la demande de devis. Veuillez réessayer."
        );

      } finally {
        isRequestingQuote = false;

        const currentButton = document.getElementById("gxRequestQuote");

        if (currentButton) {
          currentButton.disabled = false;
          currentButton.textContent = "Demander un devis";
        }
      }
    }

    /* ======================================================
       8. EVENEMENTS DE LA FICHE
       ====================================================== */

    function bindDetailEvents() {
      if (!content) return;

      const quantityInput = document.getElementById(
        "gxProductQuantity"
      );

      quantityInput?.addEventListener("change", function () {
        updateQuantity(this.value);
      });

      quantityInput?.addEventListener("input", function () {
        const value = Number(this.value);

        if (
          Number.isInteger(value) &&
          value >= getMinimum() &&
          value <= getStock()
        ) {
          currentQuantity = value;
          updateTotal();
        }
      });

      content.querySelectorAll("[data-quantity-action]")
        .forEach(function (button) {
          button.addEventListener("click", function () {
            const action = this.dataset.quantityAction;

            if (action === "minus") {
              updateQuantity(currentQuantity - 1);
            }

            if (action === "plus") {
              updateQuantity(currentQuantity + 1);
            }
          });
        });

      content.querySelectorAll("[data-image-index]")
        .forEach(function (button) {
          button.addEventListener("click", function () {
            currentImageIndex = Number(this.dataset.imageIndex);

            renderGallery();
            bindGalleryEvents();
          });
        });

      document.getElementById("gxDetailAddToCart")
        ?.addEventListener("click", addCurrentProductToCart);

      document.getElementById("gxContactSupplier")
        ?.addEventListener("click", contactSupplier);

      document.getElementById("gxRequestQuote")
        ?.addEventListener("click", requestQuote);
    }

    function bindGalleryEvents() {
      content?.querySelectorAll("[data-image-index]")
        .forEach(function (button) {
          button.addEventListener("click", function () {
            currentImageIndex = Number(this.dataset.imageIndex);

            renderGallery();
            bindGalleryEvents();
          });
        });
    }

    /* ======================================================
       9. OUVERTURE ET FERMETURE
       ====================================================== */

    async function openProductDetail(productOrId) {
      if (!modal || !content) {
        notify("La fenêtre de détail du produit est introuvable.");
        return;
      }

      if (isLoading) return;

      isLoading = true;

      modal.hidden = false;
      document.body.style.overflow = "hidden";

      content.innerHTML = `
        <p class="loading-text">Chargement des informations du produit...</p>
      `;

      try {
        let product = null;

        if (
          productOrId &&
          typeof productOrId === "object" &&
          productOrId.id
        ) {
          product = productOrId;
        } else if (
          GX.catalogue &&
          typeof GX.catalogue.getProduct === "function"
        ) {
          product = GX.catalogue.getProduct(productOrId);
        }

        if (!product && supabase) {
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
                status
              ),
              categories (
                name,
                slug
              )
            `)
            .eq("id", productOrId)
            .eq("status", "active")
            .eq("is_active", true)
            .single();

          if (error) throw error;

          product = data;
        }

        if (!product) {
          throw new Error("Produit introuvable.");
        }

        if (
          product.status !== "active" ||
          product.is_active !== true
        ) {
          throw new Error("Ce produit n'est plus disponible.");
        }

        currentProduct = product;

        renderProduct(product);

      } catch (error) {
        console.error("GLOBEXA fiche produit :", error);

        content.innerHTML = `
          <div class="message error">
            ${escapeHTML(
              error.message || "Impossible de charger ce produit."
            )}
          </div>
        `;

      } finally {
        isLoading = false;
      }
    }

    function closeProductDetail() {
      if (!modal) return;

      modal.hidden = true;
      document.body.style.overflow = "";

      currentProduct = null;
      currentQuantity = 1;
      currentImageIndex = 0;
      isRequestingQuote = false;
    }

    /* ======================================================
       10. EVENEMENTS GENERAUX
       ====================================================== */

    closeButton?.addEventListener(
      "click",
      closeProductDetail
    );

    modal?.addEventListener("click", function (event) {
      if (event.target === modal) {
        closeProductDetail();
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && modal && !modal.hidden) {
        closeProductDetail();
      }
    });

    /* ======================================================
       11. API PUBLIQUE
       ====================================================== */

    GX.openProductDetail = openProductDetail;

    GX.productDetail = {
      open: openProductDetail,
      close: closeProductDetail,
      getCurrentProduct: function () {
        return currentProduct;
      },
      getQuantity: function () {
        return currentQuantity;
      }
    };

    console.info("GLOBEXA : module fiches produits enregistré.");

  });

})();
