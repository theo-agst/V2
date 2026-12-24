const GAP = 12;
const HERO_INTERVAL = 5500; // 5,5 secondes entre chaque diapositive

let allPhotos = [];
let collectionsList = [];
let saisonsList = [];
let heroSlides = [];

let activeView = "home"; // home | wall | collections | collection-detail | saisons | saison-detail
let activeFilter = "featured"; // featured | all | YYYY
let activeCollection = null;
let activeSeason = null;

let currentHeroIndex = 0;
let heroTimer = null;
let heroPaused = false;

let lightboxList = [];
let lightboxIndex = 0;

// Éléments du DOM
const homeView = document.getElementById("home-view");
const wallView = document.getElementById("wall-view");
const collectionsView = document.getElementById("collections-view");
const saisonsView = document.getElementById("saisons-view");

const heroEl = document.getElementById("hero");
const heroTrackEl = document.getElementById("hero-track");
const heroPrevBtn = document.getElementById("hero-prev");
const heroNextBtn = document.getElementById("hero-next");
const heroDotsEl = document.getElementById("hero-dots");

const homeCollectionsSection = document.getElementById("home-collections-section");
const homeCollectionsTrack = document.getElementById("home-collections-track");
const colScrollPrev = document.getElementById("col-scroll-prev");
const colScrollNext = document.getElementById("col-scroll-next");

const homePreviewGallery = document.getElementById("home-preview-gallery");
const homeDiscoverGalleryBtn = document.getElementById("home-discover-gallery");

const galleryEl = document.getElementById("gallery");
const yearFiltersEl = document.getElementById("year-filters");
const collectionsGridEl = document.getElementById("collections-grid");
const saisonsGridEl = document.getElementById("saisons-grid");

const collectionHeaderEl = document.getElementById("collection-header");
const backToParentBtn = document.getElementById("back-to-parent");
const collectionTitleEl = document.getElementById("collection-title");
const collectionMetaEl = document.getElementById("collection-meta");
const navBtns = document.querySelectorAll(".nav-btn");

// Lightbox
const lightboxEl = document.getElementById("lightbox");
const lbImg = document.getElementById("lb-img");
const lbTitle = document.getElementById("lb-title");
const lbDate = document.getElementById("lb-date");
const lbDetails = document.getElementById("lb-details");

document.getElementById("current-year").textContent = new Date().getFullYear();

/* =========================================================
   PRELOADER
   ========================================================= */
function hidePreloader() {
  const preloader = document.getElementById("preloader");
  if (!preloader || preloader.dataset.hidden === "true") return;
  preloader.dataset.hidden = "true";
  preloader.classList.add("is-hidden");
  setTimeout(() => {
    preloader.style.display = "none";
  }, 350);
}

async function waitForVisibleImages() {
  let selector = "#gallery img";
  if (activeView === "home") selector = "#hero img";
  else if (activeView === "collections") selector = "#collections-grid img";
  else if (activeView === "saisons") selector = "#saisons-grid img";

  const imgs = Array.from(document.querySelectorAll(selector)).slice(0, 6);
  const decodePromises = imgs.map((img) => {
    if (img.complete) {
      return (img.naturalWidth > 0 && img.decode)
        ? img.decode().catch(() => {})
        : Promise.resolve();
    }
    return new Promise((resolve) => {
      const done = () => {
        if (img.decode) img.decode().catch(() => {}).finally(resolve);
        else resolve();
      };
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", resolve, { once: true });
    });
  });

  await Promise.race([
    Promise.all(decodePromises),
    new Promise((r) => setTimeout(r, 800))
  ]);
}

/* =========================================================
   INITIALISATION & CHARGEMENT DES DONNÉES
   ========================================================= */
async function init() {
  const safetyTimer = setTimeout(hidePreloader, 4000);

  try {
    const res = await fetch("photos.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("Erreur HTTP " + res.status);
    const data = await res.json();

    // Tri chronologique décroissant (plus récentes en premier)
    const sorted = [...data].sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    allPhotos = await Promise.all(
      sorted.map(async (photo) => {
        const ratio = (photo.w && photo.h)
          ? (photo.w / photo.h)
          : await getImageRatio(photo.src);
        const seasonInfo = getSeasonInfo(photo.date);
        return {
          ...photo,
          ratio: ratio || 1.5,
          year: photo.date ? photo.date.slice(0, 4) : "Autre",
          season: seasonInfo ? seasonInfo.name : null,
          seasonSortKey: seasonInfo ? seasonInfo.sortKey : 0,
          featured: Boolean(photo.featured),
          collections: Array.isArray(photo.collections) ? photo.collections : []
        };
      })
    );

    computeCollectionsAndSeasons();
    buildHero();
    buildHomeCollections();
    buildCollectionsPage();
    buildSaisonsPage();
    buildYearFilters();
    bindEvents();
    handleHashRoute();

    await waitForVisibleImages();
  } catch (err) {
    console.error(err);
    homeView.classList.add("hidden");
    wallView.classList.remove("hidden");
    galleryEl.innerHTML = `<p class="loading-msg">Impossible de charger photos.json.</p>`;
  } finally {
    clearTimeout(safetyTimer);
    requestAnimationFrame(hidePreloader);
  }
}

function getImageRatio(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth / img.naturalHeight);
    img.onerror = () => resolve(1.5);
    img.src = src;
  });
}

// Calcul automatique des saisons (changement le 21 de chaque mois)
function getSeasonInfo(dateStr) {
  if (!dateStr) return null;
  const parts = dateStr.split("-");
  if (parts.length !== 3) return null;

  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || !day) return null;

  if ((month === 3 && day >= 21) || month === 4 || month === 5 || (month === 6 && day <= 20)) {
    return { name: `Printemps ${year}`, sortKey: year * 10 + 1 };
  }
  if ((month === 6 && day >= 21) || month === 7 || month === 8 || (month === 9 && day <= 20)) {
    return { name: `Été ${year}`, sortKey: year * 10 + 2 };
  }
  if ((month === 9 && day >= 21) || month === 10 || month === 11 || (month === 12 && day <= 20)) {
    return { name: `Automne ${year}`, sortKey: year * 10 + 3 };
  }
  // Hiver : du 21 décembre au 20 mars de l'année suivante
  const startYear = month === 12 ? year : year - 1;
  return { name: `Hiver ${startYear}–${startYear + 1}`, sortKey: startYear * 10 + 4 };
}

function computeCollectionsAndSeasons() {
  // Collections (ordonnées automatiquement par date de photo la plus récente)
  const colMap = new Map();
  allPhotos.forEach((photo) => {
    photo.collections.forEach((name) => {
      if (!colMap.has(name)) {
        colMap.set(name, { name, photos: [] });
      }
      colMap.get(name).photos.push(photo);
    });
  });

  collectionsList = Array.from(colMap.values()).map((col) => {
    const coverPhoto = col.photos.find((p) => p.collectionCover) || col.photos[0];
    return {
      ...col,
      coverPhoto,
      latestDate: col.photos[0]?.date || ""
    };
  });

  // Saisons (ordonnées chronologiquement de la plus récente à la plus ancienne)
  const seasonMap = new Map();
  allPhotos.forEach((photo) => {
    if (!photo.season) return;
    if (!seasonMap.has(photo.season)) {
      seasonMap.set(photo.season, {
        name: photo.season,
        sortKey: photo.seasonSortKey,
        photos: []
      });
    }
    seasonMap.get(photo.season).photos.push(photo);
  });

  saisonsList = Array.from(seasonMap.values())
    .sort((a, b) => b.sortKey - a.sortKey)
    .map((s) => ({
      ...s,
      coverPhoto: s.photos[0]
    }));
}

/* =========================================================
   ACCUEIL — BANDEAU CARROUSEL (HERO)
   ========================================================= */
function buildHero() {
  heroSlides = [];
  if (allPhotos.length === 0) return;

  // Slide 1 : Ma sélection
  const featuredPhotos = allPhotos.filter((p) => p.featured);
  const heroCover =
    allPhotos.find((p) => p.hero) ||
    featuredPhotos[0] ||
    allPhotos[0];

  heroSlides.push({
    kicker: "Portfolio",
    title: "Ma sélection",
    subtitle: "Un aperçu choisi de mes photographies",
    cta: "Découvrir",
    src: heroCover.src,
    mobileSrc: heroCover.mobileSrc || null,
    onAction: () => { window.location.hash = "galerie"; }
  });

  // Slides 2 & 3 : Les deux dernières collections
  collectionsList.slice(0, 2).forEach((col) => {
    const count = col.photos.length;
    const period = formatDate(col.latestDate);
    const meta = [period, `${count} ${count > 1 ? "photographies" : "photographie"}`]
      .filter(Boolean)
      .join(" · ");

    heroSlides.push({
      kicker: "Dernière collection",
      title: col.name,
      subtitle: meta,
      cta: "Découvrir",
      src: col.coverPhoto.src,
      mobileSrc: col.coverPhoto.mobileSrc || null,
      onAction: () => { window.location.hash = "collection/" + encodeURIComponent(col.name); }
    });
  });

  heroTrackEl.innerHTML = "";
  heroDotsEl.innerHTML = "";

  heroSlides.forEach((slide, idx) => {
    const slideEl = document.createElement("div");
    slideEl.className = "hero-slide" + (idx === 0 ? " is-current" : "");

    const picture = document.createElement("picture");
    if (slide.mobileSrc) {
      const source = document.createElement("source");
      source.media = "(max-width: 640px)";
      source.srcset = slide.mobileSrc;
      picture.appendChild(source);
    }
    const img = document.createElement("img");
    img.src = slide.src;
    img.alt = slide.title;
    if (idx === 0) img.fetchPriority = "high";
    picture.appendChild(img);
    slideEl.appendChild(picture);

    const overlay = document.createElement("div");
    overlay.className = "hero-overlay";

    const textBox = document.createElement("div");
    textBox.className = "hero-text";

    const kicker = document.createElement("span");
    kicker.className = "hero-kicker";
    kicker.textContent = slide.kicker;

    const h1 = document.createElement(idx === 0 ? "h1" : "h2");
    h1.className = "hero-title";
    h1.textContent = slide.title;

    const sub = document.createElement("p");
    sub.className = "hero-subtitle";
    sub.textContent = slide.subtitle;

    textBox.append(kicker, h1, sub);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hero-cta";
    btn.textContent = slide.cta;
    btn.addEventListener("click", slide.onAction);

    overlay.append(textBox, btn);
    slideEl.appendChild(overlay);
    heroTrackEl.appendChild(slideEl);

    // Point indicateur
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "hero-dot" + (idx === 0 ? " active" : "");
    dot.setAttribute("aria-label", `Afficher : ${slide.title}`);
    dot.addEventListener("click", () => goToHeroSlide(idx, true));
    heroDotsEl.appendChild(dot);
  });

  const hasMultiple = heroSlides.length > 1;
  heroPrevBtn.classList.toggle("hidden", !hasMultiple);
  heroNextBtn.classList.toggle("hidden", !hasMultiple);
  heroDotsEl.classList.toggle("hidden", !hasMultiple);
}

function goToHeroSlide(index, resetTimer = false) {
  if (heroSlides.length === 0) return;
  currentHeroIndex = (index + heroSlides.length) % heroSlides.length;
  heroTrackEl.style.transform = `translateX(-${currentHeroIndex * 100}%)`;

  heroTrackEl.querySelectorAll(".hero-slide").forEach((el, i) => {
    el.classList.toggle("is-current", i === currentHeroIndex);
  });

  heroDotsEl.querySelectorAll(".hero-dot").forEach((dot, i) => {
    dot.classList.remove("active");
    if (i === currentHeroIndex) {
      // Relance proprement l'animation de progression du point actif
      void dot.offsetWidth;
      dot.classList.add("active");
    }
  });

  if (resetTimer) startHeroAutoplay();
}

function startHeroAutoplay() {
  stopHeroAutoplay();
  if (heroSlides.length <= 1 || activeView !== "home" || heroPaused) return;
  heroTimer = setTimeout(() => {
    goToHeroSlide(currentHeroIndex + 1, true);
  }, HERO_INTERVAL);
}

function stopHeroAutoplay() {
  if (heroTimer) {
    clearTimeout(heroTimer);
    heroTimer = null;
  }
}

/* =========================================================
   CARTES ÉDITORIALES (Accueil, Collections, Saisons)
   ========================================================= */
function createEditorialCard({ title, count, coverSrc, onClick }) {
  const card = document.createElement("article");
  card.className = "editorial-card";

  const img = document.createElement("img");
  img.src = coverSrc;
  img.alt = title;
  img.loading = "lazy";

  const content = document.createElement("div");
  content.className = "editorial-card-content";

  const titleEl = document.createElement("h3");
  titleEl.className = "editorial-card-title";
  titleEl.textContent = title;

  const metaEl = document.createElement("span");
  metaEl.className = "editorial-card-meta";
  metaEl.textContent = `${count} ${count > 1 ? "photos" : "photo"}`;

  const btnEl = document.createElement("span");
  btnEl.className = "editorial-card-btn";
  btnEl.textContent = "Découvrir";

  content.append(titleEl, metaEl, btnEl);
  card.append(img, content);
  card.addEventListener("click", onClick);
  return card;
}

function buildHomeCollections() {
  homeCollectionsTrack.innerHTML = "";
  if (collectionsList.length === 0) {
    homeCollectionsSection.classList.add("hidden");
    return;
  }

  homeCollectionsSection.classList.remove("hidden");
  homeCollectionsTrack.classList.add("reveal");

  collectionsList.forEach((col) => {
    const card = createEditorialCard({
      title: col.name,
      count: col.photos.length,
      coverSrc: col.coverPhoto.src,
      onClick: () => { window.location.hash = "collection/" + encodeURIComponent(col.name); }
    });
    const img = card.querySelector("img");
    if (img) img.loading = "eager";
    homeCollectionsTrack.appendChild(card);
  });

  updateCarouselArrows();
  updateMobileCenteredCard();
}

function updateCarouselArrows() {
  const maxScroll = homeCollectionsTrack.scrollWidth - homeCollectionsTrack.clientWidth;
  colScrollPrev.disabled = homeCollectionsTrack.scrollLeft <= 4;
  colScrollNext.disabled = maxScroll <= 4 || homeCollectionsTrack.scrollLeft >= maxScroll - 4;
}

// Sur écran tactile, révèle automatiquement "Découvrir" sur la carte centrée
function updateMobileCenteredCard() {
  if (!window.matchMedia("(hover: none)").matches) return;
  const cards = Array.from(homeCollectionsTrack.querySelectorAll(".editorial-card"));
  if (cards.length === 0) return;

  const trackRect = homeCollectionsTrack.getBoundingClientRect();
  const centerX = trackRect.left + trackRect.width / 2;

  let closestCard = null;
  let minDist = Infinity;
  cards.forEach((card) => {
    const rect = card.getBoundingClientRect();
    const dist = Math.abs(rect.left + rect.width / 2 - centerX);
    if (dist < minDist) {
      minDist = dist;
      closestCard = card;
    }
  });

  cards.forEach((card) => card.classList.toggle("is-active", card === closestCard));
}

function buildCollectionsPage() {
  collectionsGridEl.innerHTML = "";
  if (collectionsList.length === 0) {
    collectionsGridEl.innerHTML = `<p class="loading-msg">Aucune collection définie pour le moment.</p>`;
    return;
  }
  collectionsList.forEach((col) => {
    const card = createEditorialCard({
      title: col.name,
      count: col.photos.length,
      coverSrc: col.coverPhoto.src,
      onClick: () => { window.location.hash = "collection/" + encodeURIComponent(col.name); }
    });
    collectionsGridEl.appendChild(card);
  });
}

function buildSaisonsPage() {
  saisonsGridEl.innerHTML = "";
  if (saisonsList.length === 0) {
    saisonsGridEl.innerHTML = `<p class="loading-msg">Aucune saison détectée pour le moment.</p>`;
    return;
  }
  saisonsList.forEach((s) => {
    const card = createEditorialCard({
      title: s.name,
      count: s.photos.length,
      coverSrc: s.coverPhoto.src,
      onClick: () => { window.location.hash = "saison/" + encodeURIComponent(s.name); }
    });
    saisonsGridEl.appendChild(card);
  });
}

/* =========================================================
   GRILLE JUSTIFIÉE (0 % RECADRAGE) — PARTAGÉE ACCUEIL & GALERIE
   ========================================================= */
function renderJustifiedGrid(container, photos, options = {}) {
  const { maxRows = Infinity, mobileLimit = Infinity, reveal = false, lightboxSource = photos } = options;
  container.innerHTML = "";

  if (photos.length === 0) {
    container.innerHTML = `<p class="loading-msg">Aucune photo pour cette sélection.</p>`;
    return;
  }

  const containerWidth = container.clientWidth;
  if (containerWidth <= 0) return;

  // Mobile : 1 colonne plein format
  if (containerWidth < 520) {
    const subset = photos.slice(0, mobileLimit);
    subset.forEach((photo, idx) => {
      const row = document.createElement("div");
      row.className = "gallery-row";
      row.appendChild(createPhotoTile(photo, idx, { flex: "1 1 100%" }, { reveal, lightboxSource }));
      container.appendChild(row);
    });
    if (reveal) observeReveals(container);
    return;
  }

  const targetHeight = containerWidth >= 1100 ? 370 : 280;
  let currentRow = [];
  let sumRatio = 0;
  let rowsRendered = 0;

  const flushRow = (items, totalRatio, isLastRow) => {
    if (rowsRendered >= maxRows) return;
    rowsRendered += 1;

    const rowEl = document.createElement("div");
    rowEl.className = "gallery-row";

    const rowHeight = (containerWidth - (items.length - 1) * GAP) / totalRatio;
    const justify = !isLastRow || rowHeight <= targetHeight * 1.25;

    items.forEach(({ photo, idx }) => {
      const styleObj = justify
        ? { flex: `${photo.ratio} 1 0%` }
        : { flex: `0 0 ${Math.round(targetHeight * photo.ratio)}px` };
      rowEl.appendChild(createPhotoTile(photo, idx, styleObj, { reveal, lightboxSource }));
    });

    container.appendChild(rowEl);
  };

  for (let idx = 0; idx < photos.length; idx++) {
    if (rowsRendered >= maxRows) break;
    const photo = photos[idx];
    currentRow.push({ photo, idx });
    sumRatio += photo.ratio;

    const estHeight = (containerWidth - (currentRow.length - 1) * GAP) / sumRatio;
    if (estHeight <= targetHeight) {
      flushRow(currentRow, sumRatio, false);
      currentRow = [];
      sumRatio = 0;
    }
  }

  if (currentRow.length > 0 && rowsRendered < maxRows) {
    flushRow(currentRow, sumRatio, true);
  }

  if (reveal) observeReveals(container);
}

function createPhotoTile(photo, idx, styleObj, { reveal, lightboxSource }) {
  const item = document.createElement("div");
  item.className = "gallery-item" + (reveal ? " reveal" : "");
  Object.assign(item.style, styleObj, {
    aspectRatio: String(photo.ratio),
    minWidth: "0"
  });
  if (reveal) {
    item.style.transitionDelay = `${(idx % 5) * 65}ms`;
  }

  const img = document.createElement("img");
  img.src = photo.src;
  img.alt = photo.title || "Photographie";
  if (idx >= 8) img.loading = "lazy";

  item.appendChild(img);
  item.addEventListener("click", () => openLightbox(idx, lightboxSource));
  return item;
}

function renderHomePreview(withReveal = true) {
  renderJustifiedGrid(homePreviewGallery, allPhotos, {
    maxRows: 2,
    mobileLimit: 4,
    reveal: withReveal,
    lightboxSource: allPhotos
  });
}

/* =========================================================
   FILTRES & RENDU DE LA VUE GALERIE
   ========================================================= */
function buildYearFilters() {
  const years = [...new Set(allPhotos.map((p) => p.year))].sort((a, b) => b.localeCompare(a));
  yearFiltersEl.innerHTML = "";

  const createBtn = (label, value) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "filter-btn" + (activeFilter === value ? " active" : "");
    btn.textContent = label;
    btn.addEventListener("click", () => {
      activeFilter = value;
      yearFiltersEl.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderWall();
    });
    return btn;
  };

  yearFiltersEl.appendChild(createBtn("Ma sélection", "featured"));
  yearFiltersEl.appendChild(createBtn("Tout", "all"));
  years.forEach((y) => yearFiltersEl.appendChild(createBtn(y, y)));
}

function renderWall() {
  let photosToShow = [];

  if (activeView === "collection-detail" && activeCollection) {
    photosToShow = allPhotos.filter((p) => p.collections.includes(activeCollection));
  } else if (activeView === "saison-detail" && activeSeason) {
    photosToShow = allPhotos.filter((p) => p.season === activeSeason);
  } else if (activeFilter === "featured") {
    photosToShow = allPhotos.filter((p) => p.featured);
  } else if (activeFilter === "all") {
    photosToShow = allPhotos;
  } else {
    photosToShow = allPhotos.filter((p) => p.year === activeFilter);
  }

  renderJustifiedGrid(galleryEl, photosToShow, { lightboxSource: photosToShow });
}

/* =========================================================
   OBSERVATEUR D'APPARITIONS EN FONDU (UNE SEULE FOIS)
   ========================================================= */
let revealObserver = null;

function observeReveals(root = document) {
  const targets = root.querySelectorAll(".reveal:not(.is-visible)");
  if (targets.length === 0) return;

  if (!("IntersectionObserver" in window)) {
    targets.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  if (!revealObserver) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
    );
  }

  targets.forEach((el) => revealObserver.observe(el));
}

/* =========================================================
   NAVIGATION & ROUTES URL
   ========================================================= */
function switchView(view, param = null) {
  activeView = view;
  activeCollection = view === "collection-detail" ? param : null;
  activeSeason = view === "saison-detail" ? param : null;

  navBtns.forEach((btn) => {
    const v = btn.dataset.view;
    const isMatch =
      (v === "wall" && view === "wall") ||
      (v === "collections" && (view === "collections" || view === "collection-detail")) ||
      (v === "saisons" && (view === "saisons" || view === "saison-detail"));
    btn.classList.toggle("active", isMatch);
  });

  homeView.classList.toggle("hidden", view !== "home");
  collectionsView.classList.toggle("hidden", view !== "collections");
  saisonsView.classList.toggle("hidden", view !== "saisons");
  wallView.classList.toggle(
    "hidden",
    view !== "wall" && view !== "collection-detail" && view !== "saison-detail"
  );

  if (view === "home") {
    renderHomePreview(true);
    observeReveals(homeView);
    updateCarouselArrows();
    updateMobileCenteredCard();
    startHeroAutoplay();
  } else {
    stopHeroAutoplay();
  }

  if (view === "wall" || view === "collection-detail" || view === "saison-detail") {
    if (view === "collection-detail" && param) {
      yearFiltersEl.classList.add("hidden");
      collectionHeaderEl.classList.remove("hidden");
      backToParentBtn.textContent = "← Collections";
      backToParentBtn.dataset.target = "collections";
      collectionTitleEl.textContent = param;
      const count = allPhotos.filter((p) => p.collections.includes(param)).length;
      collectionMetaEl.textContent = `${count} ${count > 1 ? "photographies" : "photographie"}`;
    } else if (view === "saison-detail" && param) {
      yearFiltersEl.classList.add("hidden");
      collectionHeaderEl.classList.remove("hidden");
      backToParentBtn.textContent = "← Saisons";
      backToParentBtn.dataset.target = "saisons";
      collectionTitleEl.textContent = param;
      const count = allPhotos.filter((p) => p.season === param).length;
      collectionMetaEl.textContent = `${count} ${count > 1 ? "photographies" : "photographie"}`;
    } else {
      collectionHeaderEl.classList.add("hidden");
      yearFiltersEl.classList.remove("hidden");
    }
    renderWall();
  }

  window.scrollTo({ top: 0, behavior: "instant" });
}

function handleHashRoute() {
  const hash = window.location.hash.replace(/^#/, "");

  if (hash === "" || hash === "accueil") {
    switchView("home");
  } else if (hash === "galerie") {
    activeFilter = "featured";
    buildYearFilters();
    switchView("wall");
  } else if (hash === "galerie/tout") {
    activeFilter = "all";
    buildYearFilters();
    switchView("wall");
  } else if (hash === "collections") {
    switchView("collections");
  } else if (hash.startsWith("collection/")) {
    switchView("collection-detail", decodeURIComponent(hash.slice("collection/".length)));
  } else if (hash === "saisons") {
    switchView("saisons");
  } else if (hash.startsWith("saison/")) {
    switchView("saison-detail", decodeURIComponent(hash.slice("saison/".length)));
  } else {
    switchView("home");
  }
}

/* =========================================================
   VISIONNEUSE PLEIN ÉCRAN (LIGHTBOX)
   ========================================================= */
function openLightbox(idx, sourceList) {
  lightboxList = sourceList || allPhotos;
  lightboxIndex = idx;
  updateLightbox();
  lightboxEl.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  stopHeroAutoplay();
}

function closeLightbox() {
  lightboxEl.classList.add("hidden");
  document.body.style.overflow = "";
  if (activeView === "home") startHeroAutoplay();
}

function stepLightbox(delta) {
  if (lightboxList.length === 0) return;
  lightboxIndex = (lightboxIndex + delta + lightboxList.length) % lightboxList.length;
  updateLightbox();
}

function updateLightbox() {
  const photo = lightboxList[lightboxIndex];
  if (!photo) return;

  lbImg.src = photo.src;
  lbImg.alt = photo.title || "";
  lbTitle.textContent = photo.title || "";
  lbDate.textContent = formatDate(photo.date);

  const metaParts = [];
  if (photo.location) metaParts.push(photo.location);
  if (photo.specs) metaParts.push(photo.specs);
  lbDetails.textContent = metaParts.join(" · ");
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return date.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
}

/* =========================================================
   ÉVÉNEMENTS
   ========================================================= */
function bindEvents() {
  // Navigation principale
  navBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.view;
      if (target === "wall") {
        if (window.location.hash === "#galerie") {
          activeFilter = "featured";
          buildYearFilters();
          switchView("wall");
        } else {
          window.location.hash = "galerie";
        }
      } else {
        window.location.hash = target;
      }
    });
  });

  // Clic sur le logo -> Accueil
  document.getElementById("brand-link").addEventListener("click", (e) => {
    e.preventDefault();
    if (!window.location.hash || window.location.hash === "#") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      window.location.hash = "";
    }
  });

  // Bouton Découvrir la galerie (bas de l'accueil -> Galerie complète)
  homeDiscoverGalleryBtn.addEventListener("click", () => {
    window.location.hash = "galerie/tout";
  });

  // Bouton Retour (Collections ou Saisons)
  backToParentBtn.addEventListener("click", () => {
    window.location.hash = backToParentBtn.dataset.target || "collections";
  });

  window.addEventListener("hashchange", handleHashRoute);

  // Contrôles Hero Carrousel
  heroPrevBtn.addEventListener("click", () => goToHeroSlide(currentHeroIndex - 1, true));
  heroNextBtn.addEventListener("click", () => goToHeroSlide(currentHeroIndex + 1, true));

  heroEl.addEventListener("mouseenter", () => {
    heroPaused = true;
    heroEl.classList.add("is-paused");
    stopHeroAutoplay();
  });

  heroEl.addEventListener("mouseleave", () => {
    heroPaused = false;
    heroEl.classList.remove("is-paused");
    startHeroAutoplay();
  });

  // Swipe tactile sur le Hero
  let heroTouchX = 0;
  let heroTouchY = 0;
  heroEl.addEventListener("touchstart", (e) => {
    heroTouchX = e.changedTouches[0].clientX;
    heroTouchY = e.changedTouches[0].clientY;
    heroPaused = true;
    heroEl.classList.add("is-paused");
    stopHeroAutoplay();
  }, { passive: true });

  heroEl.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - heroTouchX;
    const dy = e.changedTouches[0].clientY - heroTouchY;
    heroPaused = false;
    heroEl.classList.remove("is-paused");
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      goToHeroSlide(currentHeroIndex + (dx < 0 ? 1 : -1), true);
    } else {
      startHeroAutoplay();
    }
  }, { passive: true });

  // Flèches de défilement de la rangée Collections sur l'accueil
  const scrollCollectionsBy = (dir) => {
    const card = homeCollectionsTrack.querySelector(".editorial-card");
    const step = card ? card.offsetWidth + 18 : 340;
    homeCollectionsTrack.scrollBy({ left: dir * step, behavior: "smooth" });
  };
  colScrollPrev.addEventListener("click", () => scrollCollectionsBy(-1));
  colScrollNext.addEventListener("click", () => scrollCollectionsBy(1));

  let scrollCheckTimer;
  homeCollectionsTrack.addEventListener("scroll", () => {
    updateCarouselArrows();
    clearTimeout(scrollCheckTimer);
    scrollCheckTimer = setTimeout(updateMobileCenteredCard, 60);
  }, { passive: true });

  // Recalcul uniquement si la largeur de fenêtre change (évite tout saut sur mobile)
  let lastWindowWidth = window.innerWidth;
  let resizeTimer;
  window.addEventListener("resize", () => {
    if (window.innerWidth === lastWindowWidth) return;
    lastWindowWidth = window.innerWidth;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (activeView === "home") {
        renderHomePreview(false);
        updateCarouselArrows();
        updateMobileCenteredCard();
      } else if (activeView === "wall" || activeView === "collection-detail" || activeView === "saison-detail") {
        renderWall();
      }
    }, 150);
  });

  // Contrôles Lightbox
  document.getElementById("lb-close").addEventListener("click", closeLightbox);
  document.getElementById("lb-prev").addEventListener("click", () => stepLightbox(-1));
  document.getElementById("lb-next").addEventListener("click", () => stepLightbox(1));

  lightboxEl.addEventListener("click", (e) => {
    if (e.target === lightboxEl) closeLightbox();
  });

  document.addEventListener("keydown", (e) => {
    if (lightboxEl.classList.contains("hidden")) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") stepLightbox(-1);
    if (e.key === "ArrowRight") stepLightbox(1);
  });

  let lbTouchX = 0;
  lightboxEl.addEventListener("touchstart", (e) => {
    lbTouchX = e.changedTouches[0].screenX;
  }, { passive: true });

  lightboxEl.addEventListener("touchend", (e) => {
    const diff = e.changedTouches[0].screenX - lbTouchX;
    if (Math.abs(diff) > 45) stepLightbox(diff > 0 ? -1 : 1);
  }, { passive: true });
}

init();
