let activeCategory = "All";
const cart = {};
const peso = amount => "₱" + Number(amount || 0).toFixed(2);
const $ = id => document.getElementById(id);
const productsElement = $("products"), filtersElement = $("filters"), searchElement = $("search");
const drawer = $("drawer"), overlay = $("overlay"), productModal = $("productModal"), modalContent = $("modalContent");
let currentUser = null, currentProfile = null, authMode = "login", liveProducts = [], selectedConversationId = null;
let unsubscribeProducts = null, unsubscribeConversations = null, unsubscribeMessages = null;

function showNotice(message) {
  const toast = $("toast"); toast.textContent = message; toast.classList.add("show");
  clearTimeout(window.ccToastTimer); window.ccToastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}
function firebaseReady() {
  return Boolean(
    window.campusCartFirebaseReady &&
    window.ccAuth &&
    window.ccDb
  );
}
function safeText(value) { return String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"}[char])); }
function allProducts() { return [...liveProducts]; }
function renderFilters() {
  const categories = ["All", ...new Set(allProducts().map(product => product.category).filter(Boolean))];
  filtersElement.innerHTML = categories.map(category => `<button class="filter ${activeCategory === category ? "active" : ""}" data-category="${safeText(category)}">${safeText(category)}</button>`).join("");
  filtersElement.querySelectorAll("[data-category]").forEach(button => button.addEventListener("click", () => { activeCategory = button.dataset.category; renderFilters(); renderProducts(); }));
}
function renderProducts() {
  const query = searchElement.value.trim().toLowerCase();
  const visible = allProducts().filter(product => {
    const categoryMatch = activeCategory === "All" || product.category === activeCategory;
    const searchMatch = [product.name, product.category, product.description].some(value => String(value || "").toLowerCase().includes(query));
    return categoryMatch && searchMatch;
  });
  productsElement.innerHTML = visible.length ? visible.map(product => `
    <article class="product">
      <button class="product-image-button" data-details="${safeText(product.id)}" aria-label="View ${safeText(product.name)} details"><img class="product-image" src="${safeText(product.image || "https://placehold.co/600x400/e8efe9/536159?text=CampusCart+Product")}" alt="${safeText(product.name)}" loading="lazy" onerror="this.src='https://placehold.co/600x400/e8efe9/536159?text=Product+Image'"></button>
      <div class="product-info"><div class="product-type">${safeText(product.category)}</div><h3>${safeText(product.name)}</h3>
      <div class="product-bottom"><span class="price">${peso(Number(product.price))}</span><button class="add" data-add="${safeText(product.id)}">Add to cart</button></div></div>
    </article>`).join("") : '<div class="empty">No products found. Try another search or category.</div>';
  productsElement.querySelectorAll("[data-add]").forEach(button => button.addEventListener("click", () => addToCart(button.dataset.add)));
  productsElement.querySelectorAll("[data-details]").forEach(button => button.addEventListener("click", () => openProductDetails(button.dataset.details)));
}


async function openProductDetails(id) {
  const product = findProduct(id);
  if (!product) return;

  productModal.classList.add("active");
  productModal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";

  modalContent.innerHTML = '<p class="empty">Loading product and seller information...</p>';

  let seller = null;

  if (product.ownerId && firebaseReady()) {
    try {
      const sellerDoc = await ccDb.collection("users").doc(product.ownerId).get();

      if (sellerDoc.exists) {
        const sellerData = sellerDoc.data();
        if (sellerData.role === "seller") {
          seller = sellerData;
        }
      }
    } catch (error) {
      console.error("Seller information error:", error);
    }
  }

  const sellerName = seller?.name || "Unavailable";
  const canMessage = seller && currentUser && product.ownerId !== currentUser.uid;

  modalContent.innerHTML = `
    <img
      class="modal-image"
      src="${safeText(product.image || "https://placehold.co/700x500?text=Product+Image")}"
      alt="${safeText(product.name)}"
    >

    <div class="modal-details">
      <div class="product-type">${safeText(product.category)}</div>
      <h2>${safeText(product.name)}</h2>
      <div class="modal-price">${peso(Number(product.price))}</div>
      <p>${safeText(product.description)}</p>

      <div class="seller-byline">
        <strong>Seller Information</strong>
        <p>Name: ${safeText(sellerName)}</p>
        <p>Program: ${safeText(seller?.program || "Not provided")}</p>
        <p>Section: ${safeText(seller?.section || "Not provided")}</p>
      </div>

      <div class="modal-actions">
        <button class="primary" id="modalAddToCart">Add to cart</button>
        ${
          canMessage
            ? '<button class="secondary-btn" id="messageSellerBtn">Message Seller</button>'
            : ''
        }
      </div>
    </div>
  `;

  $("modalAddToCart").addEventListener("click", () => {
    addToCart(id);
    closeProductDetails();
  });

  if ($("messageSellerBtn")) {
    $("messageSellerBtn").addEventListener("click", async () => {
      await startConversation({
        ...product,
        ownerName: sellerName
      });
      closeProductDetails();
    });
  }
}


  if ($("messageSellerBtn")) {
    $("messageSellerBtn").addEventListener("click", async () => {
      await startConversation({
        ...product,
        ownerName: sellerName
      });

      closeProductDetails();
    });
  }
}

function closeProductDetails() { productModal.classList.remove("active"); productModal.setAttribute("aria-hidden", "true"); document.body.style.overflow = ""; }
function addToCart(id) { const product = findProduct(id); if (!product) return; cart[id] = (cart[id] || 0) + 1; renderCart(); showNotice("Added to your cart"); }
function renderCart() {
  const entries = Object.entries(cart).filter(([, qty]) => qty > 0);
  $("cartCount").textContent = entries.reduce((sum, [, qty]) => sum + qty, 0);
  const cartItems = $("cartItems");
  cartItems.innerHTML = entries.length ? entries.map(([id, qty]) => { const p = findProduct(id); if (!p) return ""; return `<div class="cart-row"><img class="cart-thumb" src="${safeText(p.image || "https://placehold.co/100x100")}" alt=""><div class="cart-row-info"><b>${safeText(p.name)}</b><small>${peso(Number(p.price))} each</small></div><div class="qty"><button data-dec="${safeText(id)}">−</button><span>${qty}</span><button data-inc="${safeText(id)}">+</button></div></div>`; }).join("") : '<p class="empty">Your cart is empty.</p>';
  const total = entries.reduce((sum, [id, qty]) => { const p = findProduct(id); return sum + (p ? Number(p.price) * qty : 0); }, 0); $("cartTotal").textContent = peso(total);
  cartItems.querySelectorAll("[data-dec]").forEach(btn => btn.addEventListener("click", () => { const id = btn.dataset.dec; cart[id]--; if (cart[id] <= 0) delete cart[id]; renderCart(); }));
  cartItems.querySelectorAll("[data-inc]").forEach(btn => btn.addEventListener("click", () => { cart[btn.dataset.inc]++; renderCart(); }));
}
function openCart() { drawer.classList.add("open"); overlay.classList.add("open"); }
function closeCart() { drawer.classList.remove("open"); overlay.classList.remove("open"); }
function showView(view) {
  const home = document.querySelector("main"), footer = document.querySelector("footer");
  home.hidden = view !== "home"; footer.hidden = view !== "home";
  $("sellerView").hidden = view !== "seller"; $("messagesView").hidden = view !== "messages";
  window.scrollTo({top:0, behavior:"smooth"});
  if (view === "seller") renderSellerProducts();
  if (view === "messages") loadConversations();
}

function openAuth(mode = "login") {
  authMode = mode;
  $("authNote").textContent = "";
  $("authBackdrop").hidden = false;
  updateAuthForm();
}

function updateAuthForm() {
  const registering = authMode === "register";

  $("authTitle").textContent = registering
    ? "Create your account"
    : "Login to your account";

  $("authSubmit").textContent = registering
    ? "Create account"
    : "Login";

  $("authNameWrap").hidden = !registering;
  $("authProgramWrap").hidden = !registering;
  $("authSectionWrap").hidden = !registering;
  $("authRoleWrap").hidden = !registering;

  $("authName").required = registering;
  $("authProgram").required = registering;
  $("authSection").required = registering;
  $("authRole").required = registering;

  $("authPassword").autocomplete = registering
    ? "new-password"
    : "current-password";

  $("authSwitch").innerHTML = registering
    ? 'Already registered? <button type="button" id="switchAuthMode">Login</button>'
    : 'No account yet? <button type="button" id="switchAuthMode">Register</button>';

  $("switchAuthMode").addEventListener("click", () => {
    authMode = registering ? "login" : "register";
    updateAuthForm();
  });
}

function closeAuth() {
  $("authBackdrop").hidden = true;
}


function closeAuth() { $("authBackdrop").hidden = true; }
function updateAuthForm() {
  const registering = authMode === "register";
  $("authTitle").textContent = registering ? "Create your account" : "Login to your account";
  $("authSubmit").textContent = registering ? "Create account" : "Login";
  $("authNameWrap").hidden = !registering; $("authRoleWrap").hidden = !registering;
  $("authName").required = registering; $("authRole").required = registering;
  $("authPassword").autocomplete = registering ? "new-password" : "current-password";
  $("authSwitch").innerHTML = registering ? 'Already registered? <button type="button" id="switchAuthMode">Login</button>' : 'No account yet? <button type="button" id="switchAuthMode">Register</button>';
  $("switchAuthMode").addEventListener("click", () => { authMode = registering ? "login" : "register"; updateAuthForm(); });
}

async function handleAuthSubmit(event) {
  event.preventDefault();

  if (!firebaseReady()) {
    showNotice("Add your Firebase configuration first.");
    return;
  }

  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;

  $("authSubmit").disabled = true;

  try {
    if (authMode === "register") {
      const name = $("authName").value.trim();
      const program = $("authProgram").value.trim();
      const section = $("authSection").value.trim();
      const role = $("authRole").value;

      const credential = await ccAuth.createUserWithEmailAndPassword(
        email,
        password
      );

      await ccDb.collection("users").doc(credential.user.uid).set({
        uid: credential.user.uid,
        name,
        program,
        section,
        email,
        role,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      showNotice("Account created successfully.");
    } else {
      await ccAuth.signInWithEmailAndPassword(email, password);
      showNotice("Welcome back!");
    }

    closeAuth();
    $("authForm").reset();

  } catch (error) {
    $("authNote").textContent = authErrorMessage(error);
  } finally {
    $("authSubmit").disabled = false;
  }
}

function authErrorMessage(error) {
  const messages = {"auth/email-already-in-use":"This email is already registered.","auth/invalid-email":"Please enter a valid email address.","auth/weak-password":"Use a stronger password with at least 6 characters.","auth/user-not-found":"No account was found for this email.","auth/wrong-password":"Incorrect email or password.","auth/invalid-credential":"Incorrect email or password.","auth/too-many-requests":"Too many attempts. Please try again later."};
  return messages[error.code] || error.message || "Something went wrong. Please try again.";
}
function updateAccountUI() {
  $("accountNav").textContent = currentUser ? `Logout (${currentProfile?.name || currentUser.email})` : "Login / Register";
  $("sellerNav").hidden = !currentUser || currentProfile?.role !== "seller";
  $("messagesNav").textContent = currentUser ? "Messages" : "Messages (login)";
}
async function handleAuthState(user) {
  currentUser = user; currentProfile = null;
  if (unsubscribeProducts) unsubscribeProducts(); unsubscribeProducts = null;
  if (unsubscribeConversations) unsubscribeConversations(); unsubscribeConversations = null;
  if (unsubscribeMessages) unsubscribeMessages(); unsubscribeMessages = null;
  if (user && firebaseReady()) {
    try { const doc = await ccDb.collection("users").doc(user.uid).get(); currentProfile = doc.exists ? doc.data() : {name:user.email, role:"buyer"}; }
    catch (error) { console.error(error); showNotice("Could not load your profile. Check Firestore rules."); }
  }
  if (firebaseReady()) subscribeProducts();
  else { liveProducts = []; renderFilters(); renderProducts(); }
  updateAccountUI(); renderCart();
}
function subscribeProducts() {
  if (!firebaseReady()) return;
  unsubscribeProducts = ccDb.collection("products").onSnapshot(snapshot => {
    liveProducts = snapshot.docs.map(doc => ({ id:doc.id, ...doc.data() })); renderFilters(); renderProducts(); renderCart();
  }, error => { console.error(error); showNotice("Could not load seller products. Check Firestore rules."); });
}
function requireSeller() {
  if (!currentUser) { openAuth("login"); showNotice("Please log in as a seller first."); return false; }
  if (currentProfile?.role !== "seller") { showNotice("This page is only available to seller accounts."); return false; }
  return true;
}
function renderSellerProducts() {
  if (!currentUser || currentProfile?.role !== "seller") return;
  const mine = liveProducts.filter(product => product.ownerId === currentUser.uid);
  $("sellerStats").innerHTML = `<div class="stat-card"><span>Listed products</span><b>${mine.length}</b></div><div class="stat-card"><span>Account</span><b>${safeText(currentProfile.name || "Seller")}</b></div>`;
  $("sellerProducts").innerHTML = mine.length ? mine.map(p => `<article class="seller-product"><img src="${safeText(p.image || "https://placehold.co/100x100")}" alt=""><div class="seller-product-info"><b>${safeText(p.name)}</b><span>${safeText(p.category)} · ${peso(Number(p.price))}</span></div><button class="secondary-btn" data-edit="${safeText(p.id)}">Edit</button><button class="danger-btn" data-delete="${safeText(p.id)}">Delete</button></article>`).join("") : '<p class="empty">You have not listed any products yet. Use the form above to add your first product.</p>';
  $("sellerProducts").querySelectorAll("[data-edit]").forEach(btn => btn.addEventListener("click", () => editProduct(btn.dataset.edit)));
  $("sellerProducts").querySelectorAll("[data-delete]").forEach(btn => btn.addEventListener("click", () => deleteProduct(btn.dataset.delete)));
}

function showImagePreview(src) {
  const preview = $("productImagePreview");
  preview.src = src || "";
  preview.hidden = !src;
}

function editProduct(id) {
  const p = liveProducts.find(
    item => item.id === id && item.ownerId === currentUser?.uid
  );

  if (!p) return;

  $("editProductId").value = p.id;
  $("productName").value = p.name || "";
  $("productCategory").value = p.category || "Books";
  $("productPrice").value = p.price || "";
  $("productDescription").value = p.description || "";

  $("productImageFile").value = "";
  showImagePreview(p.image || "");

  $("productFormTitle").textContent = "Edit product";
  $("saveProductBtn").textContent = "Update product";
  $("cancelEditProduct").hidden = false;
  $("productForm").scrollIntoView({ behavior: "smooth" });
}

function resetProductForm() {
  $("productForm").reset();
  $("editProductId").value = "";
  showImagePreview("");

  $("productFormTitle").textContent = "Add a product";
  $("saveProductBtn").textContent = "Save product";
  $("cancelEditProduct").hidden = true;
}

$("productImageFile").addEventListener("change", function () {
  const file = this.files[0];

  if (!file) {
    showImagePreview("");
    return;
  }

  if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
    showNotice("Please select a JPG, PNG, WEBP, or GIF image.");
    this.value = "";
    showImagePreview("");
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    showNotice("Image must not exceed 5 MB.");
    this.value = "";
    showImagePreview("");
    return;
  }

  const reader = new FileReader();

  reader.onload = event => showImagePreview(event.target.result);
  reader.readAsDataURL(file);
});

async function saveProduct(event) {
  event.preventDefault();

  if (!requireSeller() || !firebaseReady()) return;

  const id = $("editProductId").value;
  const file = $("productImageFile").files[0];
  const existingProduct = id
    ? liveProducts.find(item => item.id === id)
    : null;

  const data = {
    name: $("productName").value.trim(),
    category: $("productCategory").value,
    price: Number($("productPrice").value),
    description: $("productDescription").value.trim(),
    ownerId: currentUser.uid,
    ownerName: currentProfile.name || currentUser.email,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  };

  if (!data.name || !data.description || !Number.isFinite(data.price) || data.price <= 0) {
    showNotice("Please enter valid product details.");
    return;
  }

  if (!file && !existingProduct) {
    showNotice("Please choose a product picture.");
    return;
  }

  try {
    let imageUrl = existingProduct?.image || "";

    if (file) {
      if (!window.ccStorage) {
        showNotice("Firebase Storage is not configured yet.");
        return;
      }

      const extension = file.name.split(".").pop().toLowerCase();
      const imagePath = `products/${currentUser.uid}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;

      const imageRef = window.ccStorage.ref().child(imagePath);

      await imageRef.put(file);
      imageUrl = await imageRef.getDownloadURL();

      data.imagePath = imagePath;
    }

    data.image = imageUrl;

    if (id) {
      await ccDb.collection("products").doc(id).update(data);
    } else {
      await ccDb.collection("products").add({
        ...data,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    }

    resetProductForm();
    showNotice(id ? "Product updated." : "Product published.");

  } catch (error) {
    console.error(error);
    showNotice("Could not save product. Check Firebase Storage and Firestore rules.");
  }
}

async function deleteProduct(id) {
  if (!requireSeller() || !confirm("Delete this product listing?")) return;
  try { await ccDb.collection("products").doc(id).delete(); showNotice("Product deleted."); }
  catch (error) { console.error(error); showNotice("Could not delete product. Check Firestore rules."); }
}
function conversationIdFor(a, b) { return [a,b].sort().join("_"); }
async function startConversation(product) {
  if (!currentUser) { openAuth("login"); showNotice("Log in before messaging a seller."); return; }
  if (!product.ownerId) { showNotice("This product has no seller account attached."); return; }
  if (product.ownerId === currentUser.uid) { showNotice("This is your own product listing."); return; }
  if (!firebaseReady()) return;
  const id = conversationIdFor(currentUser.uid, product.ownerId);
  const participants = [currentUser.uid, product.ownerId];
  const data = { participants, participantNames: { [currentUser.uid]:currentProfile?.name || currentUser.email, [product.ownerId]:product.ownerName || "Seller" }, productId:String(product.id), productName:product.name, updatedAt:firebase.firestore.FieldValue.serverTimestamp() };
  try {
    await ccDb.collection("conversations").doc(id).set(data, {merge:true});
    selectedConversationId = id; showView("messages"); showNotice("Conversation opened.");
  } catch (error) { console.error(error); showNotice("Could not start conversation. Check Firestore rules."); }
}
function loadConversations() {
  if (!currentUser || !firebaseReady()) { $("conversationList").innerHTML = '<p class="empty">Log in to view your conversations.</p>'; return; }
  if (unsubscribeConversations) unsubscribeConversations();
  unsubscribeConversations = ccDb.collection("conversations").where("participants", "array-contains", currentUser.uid).onSnapshot(snapshot => {
    const docs = snapshot.docs.map(doc => ({id:doc.id,...doc.data()}));
    $("conversationList").innerHTML = docs.length ? docs.map(c => {
      const otherId = (c.participants || []).find(uid => uid !== currentUser.uid);
      const otherName = c.participantNames?.[otherId] || "CampusCart user";
      return `<button class="conversation-item ${selectedConversationId === c.id ? "selected" : ""}" data-conversation="${safeText(c.id)}"><b>${safeText(otherName)}</b><span>${safeText(c.productName || "Product inquiry")}</span></button>`;
    }).join("") : '<p class="empty">No conversations yet. Open a seller-listed product and select Message seller.</p>';
    $("conversationList").querySelectorAll("[data-conversation]").forEach(btn => btn.addEventListener("click", () => { selectedConversationId = btn.dataset.conversation; loadConversations(); openConversation(selectedConversationId); }));
    if (selectedConversationId && docs.some(c => c.id === selectedConversationId)) openConversation(selectedConversationId);
  }, error => { console.error(error); $("conversationList").innerHTML = '<p class="empty">Unable to load conversations. Check Firestore rules.</p>'; });
}
async function openConversation(id) {
  if (unsubscribeMessages) unsubscribeMessages();
  const conversation = await ccDb.collection("conversations").doc(id).get(); if (!conversation.exists) return;
  const data = conversation.data(), otherId = data.participants.find(uid => uid !== currentUser.uid);
  $("chatHeading").textContent = `${data.participantNames?.[otherId] || "CampusCart user"} · ${data.productName || "Product inquiry"}`;
  $("messageInput").disabled = false; $("sendMessageBtn").disabled = false;
  unsubscribeMessages = ccDb.collection("conversations").doc(id).collection("messages").orderBy("createdAt", "asc").onSnapshot(snapshot => {
    const msgs = snapshot.docs.map(doc => doc.data());
    $("chatMessages").innerHTML = msgs.length ? msgs.map(m => `<div class="message-bubble ${m.senderId === currentUser.uid ? "mine" : "theirs"}"><p>${safeText(m.text)}</p><small>${m.createdAt?.toDate ? m.createdAt.toDate().toLocaleString() : "Sending..."}</small></div>`).join("") : '<p class="empty">Say hello and ask about this product.</p>';
    $("chatMessages").scrollTop = $("chatMessages").scrollHeight;
  }, error => { console.error(error); showNotice("Could not load messages. Check Firestore rules."); });
}
async function sendMessage(event) {
  event.preventDefault(); const text = $("messageInput").value.trim(); if (!text || !selectedConversationId || !currentUser) return;
  $("sendMessageBtn").disabled = true;
  try {
    const ref = ccDb.collection("conversations").doc(selectedConversationId);
    await ref.collection("messages").add({text, senderId:currentUser.uid, createdAt:firebase.firestore.FieldValue.serverTimestamp()});
    await ref.update({updatedAt:firebase.firestore.FieldValue.serverTimestamp()}); $("messageInput").value = "";
  } catch (error) { console.error(error); showNotice("Message could not be sent. Check Firestore rules."); }
  finally { $("sendMessageBtn").disabled = false; }
}

// Navigation and form events
document.getElementById("openCart").addEventListener("click", openCart);
document.getElementById("closeCart").addEventListener("click", closeCart);
overlay.addEventListener("click", closeCart);
searchElement.addEventListener("input", renderProducts);
document.getElementById("checkout").addEventListener("click", () => showNotice("Demo only — checkout and payments are not connected."));
document.getElementById("year").textContent = new Date().getFullYear();
document.getElementById("closeProductModal").addEventListener("click", closeProductDetails);
productModal.addEventListener("click", event => { if (event.target === productModal) closeProductDetails(); });
document.addEventListener("keydown", event => { if (event.key === "Escape") { closeProductDetails(); closeCart(); closeAuth(); } });
$("accountNav").addEventListener("click", () => { if (currentUser) { if (confirm("Log out of CampusCart?")) ccAuth.signOut(); } else openAuth("login"); });
$("messagesNav").addEventListener("click", () => { if (!currentUser) openAuth("login"); else showView("messages"); });
$("sellerNav").addEventListener("click", () => { if (requireSeller()) showView("seller"); });
$("backHomeFromSeller").addEventListener("click", () => showView("home"));
$("backHomeFromMessages").addEventListener("click", () => showView("home"));
$("authForm").addEventListener("submit", handleAuthSubmit);
$("closeAuth").addEventListener("click", closeAuth);
$("authBackdrop").addEventListener("click", event => { if (event.target === $("authBackdrop")) closeAuth(); });
$("productForm").addEventListener("submit", saveProduct);
$("cancelEditProduct").addEventListener("click", resetProductForm);
$("messageForm").addEventListener("submit", sendMessage);

const revealObserver = new IntersectionObserver(entries => { entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add("in"); revealObserver.unobserve(entry.target); } }); }, {threshold:0.12});
document.querySelectorAll(".reveal").forEach(element => revealObserver.observe(element));
renderFilters(); renderProducts(); renderCart(); updateAccountUI();
if (firebaseReady()) ccAuth.onAuthStateChanged(handleAuthState);
else { $("authNote").textContent = "Firebase setup required: edit firebase-config.js and enable Email/Password Authentication."; }
