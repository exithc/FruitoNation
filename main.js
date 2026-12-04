import { supabase } from "./supabase.js";
import { openAuth, signOut } from "./auth.js";

/* SAUVEGARDE */

const STORAGE_KEY = "animeDB";
const PROFILE_KEY = "animeDBProfile";

function readStorage(key) {
    try {
        return JSON.parse(localStorage.getItem(key)) || {};
    } catch (error) {
        return {};
    }
}

let savedData = readStorage(STORAGE_KEY);
let profileData = readStorage(PROFILE_KEY);

const searchInput = document.getElementById("searchInput");
const menuLinks = document.querySelectorAll(".sidebar nav a");
const pageTitle = document.querySelector(".catalog-header h1");
const catalog = document.querySelector(".catalog");
const profileButton = document.getElementById("profileButton");
const loginButton = document.getElementById("loginButton");
loginButton.addEventListener("click", openAuth);
// Récupère la session au chargement
async function checkSession() {
    const { data: { session } } = await supabase.auth.getSession();
    updateAuthUI(session?.user);
}

// Met à jour la topbar : bouton connexion / bouton profil + pseudo
function updateAuthUI(user) {
    if (user) {
        loginButton.hidden = true;
        profileButton.hidden = false;
        // Le pseudo est dans user.user_metadata.username (défini à l'inscription)
        const pseudo = user.user_metadata?.username || "Membre";
        profileButton.textContent = pseudo;
    } else {
        loginButton.hidden = false;
        profileButton.hidden = true;
        profileButton.textContent = "Mon profil";
    }
}

// Déconnexion
profileButton.addEventListener("click", async (event) => {
    // Si on est connecté, profileButton affiche le pseudo : clic = déconnexion
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
        event.preventDefault();
        await signOut();
        location.reload();
    }
    // Sinon, le comportement existant (ouvrir la page profil) prend le relais
});

// Au chargement
checkSession();

// Écoute les changements de session (connexion/déconnexion dans un autre onglet, etc.)
supabase.auth.onAuthStateChange((_event, session) => {
    updateAuthUI(session?.user);
});
const profilePage = document.getElementById("profilePage");
const genreList = document.getElementById("genreList");
const genreButtonText = document.getElementById("genreButtonText");
const sortSelect = document.getElementById("sortSelect");

let selectedView = "all";
let selectedType = "all";
let selectedGenres = new Set();
let genreMode = "OR";
let activeCard = null;

function getAnimeCards() {
    return [...document.querySelectorAll(".anime-card")];
}

/* LISTE DES GENRES */

// "let" et non "const" : la liste sera remplie plus tard, depuis Supabase.
// Une variable "const" ne peut pas être réassignée, une variable "let" si.
let genres = [];

const genreHeader = document.querySelector(".genre-panel-header");

const modeSelect = document.createElement("select");
modeSelect.id = "genreMode";
modeSelect.title = "Choisir comment combiner les genres";
modeSelect.innerHTML = `
    <option value="OR">OU</option>
    <option value="AND">ET</option>
`;

genreHeader.insertBefore(modeSelect, document.getElementById("clearGenres"));

modeSelect.addEventListener("change", () => {
    genreMode = modeSelect.value;
    updateAnimeDisplay();
});

function buildGenreMenu() {
    genreList.innerHTML = "";   // vide le menu avant de le remplir

    genres.forEach(genre => {
        // Une ligne du menu = un label qui contient une case + le nom du genre
        const label = document.createElement("label");
        label.className = "genre-option";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.value = genre[0];          // le slug, ex : "comedie"

        const text = document.createElement("span");
        text.textContent = genre[1];        // le nom affiché, ex : "Comédie"

        // Quand on coche ou décoche : on met à jour la sélection et la grille
        checkbox.addEventListener("change", () => {
            if (checkbox.checked) {
                selectedGenres.add(genre[0]);
            } else {
                selectedGenres.delete(genre[0]);
            }

            updateGenreButton();
            updateAnimeDisplay();
        });

        label.append(checkbox, text);
        genreList.appendChild(label);
    });
}

async function loadGenresFromSupabase() {
    const { data, error } = await supabase
        .from("genres")
        .select("slug, name")
        .order("name");

    if (error) {
        console.error("Erreur genres :", error.message);
        return;
    }

    // Chaque ligne { slug, name } devient [slug, name], le format que le reste du code attend
    genres = data.map(row => [row.slug, row.name]);
    buildGenreMenu();
}

function updateGenreButton() {
    genreButtonText.textContent = selectedGenres.size === 0
        ? "Genres"
        : "Genres (" + selectedGenres.size + ")";
}

document.getElementById("clearGenres").addEventListener("click", () => {
    selectedGenres.clear();

    genreList.querySelectorAll("input").forEach(input => {
        input.checked = false;
    });

    updateGenreButton();
    updateAnimeDisplay();
});

/* NORMALISATION DES GENRES */

function normalizeGenre(value) {
    const key = value.trim().toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    const aliases = {
        "fantaisie": "fantasy",
        "school": "ecole",
        "martial-arts": "arts-martiaux",
        "sci-fi": "science-fiction",
        "supernatural": "surnaturel",
        "comedy": "comedie",
        "mystery": "mystere",
        "horror": "horreur",
        "school-life": "ecole",
        "tranche-de-vie": "slice-of-life",
    };

    return aliases[key] || key;
}

/* SAUVEGARDER UN ANIME */

function saveAnime(card) {
    const name = card.querySelector("h3").textContent;
    const previous = savedData[name] || {};
    const ratingInput = card.querySelector(".rating-input");

    const animeData = {
        ...previous,
        status: card.dataset.status || previous.status || "plan-to-watch",
        favorite: card.dataset.favorite === "true",
        rating: ratingInput
            ? ratingInput.value.trim()
            : (previous.rating ?? ""),
        episodeProgress: previous.episodeProgress ?? 0,
        episodeTotal: previous.episodeTotal ?? "",
        review: previous.review ?? ""
    };

    if (card.dataset.custom === "true") {
        animeData.custom = true;
        animeData.poster = card.dataset.poster || "";
        animeData.genres = card.dataset.genres || "";
    }

    savedData[name] = animeData;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(savedData));
}

function updateFavoriteButton(button, card) {
    const favorite = card.dataset.favorite === "true";

    button.textContent = favorite ? "★" : "☆";
    button.classList.toggle("is-favorite", favorite);
}

/* CREER UNE CARTE */

function createAnimeCard(anime) {
    const card = document.createElement("article");
    card.className = "anime-card";
    card.dataset.genres = anime.genres || "";
    card.dataset.custom = "true";
    card.dataset.poster = anime.poster || "";

    const wrapper = document.createElement("div");
    wrapper.className = "poster-wrapper";

    const poster = document.createElement("img");
    poster.className = "anime-poster";
    poster.alt = anime.name;

    if (anime.poster) {
        poster.src = anime.poster;
    }

    const favorite = document.createElement("button");
    favorite.type = "button";
    favorite.className = "favorite-button poster-favorite";
    favorite.textContent = "☆";
    favorite.setAttribute("aria-label", "Ajouter aux favoris");

    const ratingBadge = document.createElement("div");
    ratingBadge.className = "poster-rating";

    const ratingStar = document.createElement("span");
    ratingStar.textContent = "★";

    const ratingInput = document.createElement("input");
    ratingInput.type = "text";
    ratingInput.inputMode = "decimal";
    ratingInput.maxLength = 4;
    ratingInput.placeholder = "—";
    ratingInput.className = "rating-input";
    ratingInput.setAttribute("aria-label", "Ma note sur 10");

    ratingBadge.append(ratingStar, ratingInput);
    wrapper.append(poster, favorite, ratingBadge);

    const title = document.createElement("h3");
    title.textContent = anime.name;

    const genreText = document.createElement("span");
    genreText.textContent = (anime.genres || "")
        .split(" ")
        .filter(Boolean)
        .map(key => genres.find(g => g[0] === key)?.[1] || key)
        .join(" • ");

    card.append(wrapper, title, genreText);
    document.querySelector(".anime-grid").appendChild(card);

    return card;
}

/* INITIALISER LES CARTES */

function initializeCard(card) {
    const name = card.querySelector("h3").textContent;
    const favoriteButton = card.querySelector(".favorite-button");
    const ratingInput = card.querySelector(".rating-input");
    const savedAnime = savedData[name] || {};

    card.dataset.status = savedAnime.status || "plan-to-watch";
    card.dataset.favorite = savedAnime.favorite === true ? "true" : "false";

    updateFavoriteButton(favoriteButton, card);

    if (ratingInput) {
        ratingInput.value = savedAnime.rating ?? "";

        ratingInput.addEventListener("click", event => {
            event.stopPropagation();
        });

        ratingInput.addEventListener("change", () => {
            const value = ratingInput.value.trim().replace(",", ".");

            if (value === "") {
                ratingInput.value = "";
                saveAnime(card);
                updateAnimeDisplay();
                return;
            }

            const rating = Number(value);

            if (!Number.isFinite(rating) ||
                rating < 0 ||
                rating > 10 ||
                rating * 2 % 1 !== 0) {

                alert("La note doit être comprise entre 0 et 10, par demi-point.");
                ratingInput.value = savedData[name]?.rating ?? "";
                return;
            }

            ratingInput.value = String(rating);
            saveAnime(card);
            updateAnimeDisplay();
        });
    }

    favoriteButton.addEventListener("click", event => {
        event.stopPropagation();

        card.dataset.favorite =
            card.dataset.favorite === "true" ? "false" : "true";

        updateFavoriteButton(favoriteButton, card);
        saveAnime(card);
        updateAnimeDisplay();
        updateProfileStats();
    });

    card.addEventListener("click", event => {
        if (event.target.closest("button, input, select, a")) {
            return;
        }

        openDetails(card);
    });
}

/* CHARGEMENT DES CARTES */

getAnimeCards().forEach(initializeCard);

Object.entries(savedData).forEach(([name, anime]) => {
    if (anime && anime.custom === true) {
        const exists = getAnimeCards().some(card =>
            card.querySelector("h3").textContent === name
        );

        if (!exists) {
            const card = createAnimeCard({
                name,
                poster: anime.poster,
                genres: anime.genres
            });

            initializeCard(card);
        }
    }
});

/* FICHE DETAILLEE */

const detailsModal = document.getElementById("detailsModal");
const detailsTitle = document.getElementById("detailsTitle");
const detailsPoster = document.getElementById("detailsPoster");
const detailsGenres = document.getElementById("detailsGenres");
const detailsStatus = document.getElementById("detailsStatus");
const detailsRating = document.getElementById("detailsRating");
const episodeProgress = document.getElementById("episodeProgress");
const episodeTotal = document.getElementById("episodeTotal");
const detailsReview = document.getElementById("detailsReview");
const detailsMessage = document.getElementById("detailsMessage");

function openDetails(card) {
    activeCard = card;

    const name = card.querySelector("h3").textContent;
    const poster = card.querySelector(".anime-poster");
    const data = savedData[name] || {};

    detailsTitle.textContent = name;
    detailsPoster.src = poster?.src || "";

    detailsGenres.textContent = card.dataset.genres
        .split(" ")
        .filter(Boolean)
        .map(key => genres.find(g => g[0] === key)?.[1] || key)
        .join(" • ");

    detailsStatus.value = data.status || card.dataset.status || "plan-to-watch";
    detailsRating.value = data.rating ?? card.querySelector(".rating-input")?.value ?? "";
    episodeProgress.value = data.episodeProgress ?? 0;
    episodeTotal.value = data.episodeTotal ?? "";
    detailsReview.value = data.review || "";
    detailsMessage.textContent = "";

    detailsModal.hidden = false;
    document.body.classList.add("modal-open");
}

function closeDetails() {
    detailsModal.hidden = true;
    document.body.classList.remove("modal-open");
    activeCard = null;
}

document.getElementById("closeDetails").addEventListener("click", closeDetails);

detailsModal.addEventListener("click", event => {
    if (event.target === detailsModal) {
        closeDetails();
        const authModal = document.getElementById("authModal");

authModal.addEventListener("click", event => {
    if (event.target === authModal) {
        authModal.hidden = true;
    }
});
    }
});
document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        if (!detailsModal.hidden) {
            closeDetails();
        }

        if (!document.getElementById("addAnimeModal").hidden) {
            document.getElementById("addAnimeModal").hidden = true;
        }
    }
});

/* BOUTONS EPISODES */

document.getElementById("episodeMinus").addEventListener("click", () => {
    episodeProgress.value = Math.max(
        0,
        Number(episodeProgress.value || 0) - 1
    );
});

document.getElementById("episodePlus").addEventListener("click", () => {
    const total = Number(episodeTotal.value);
    const current = Number(episodeProgress.value || 0);

    episodeProgress.value = episodeTotal.value && total > 0
        ? Math.min(current + 1, total)
        : current + 1;
});

/* ENREGISTRER LA FICHE */

document.getElementById("saveDetails").addEventListener("click", () => {
    if (!activeCard) return;

    const progress = Number(episodeProgress.value || 0);
    const total = episodeTotal.value === ""
        ? ""
        : Number(episodeTotal.value);

    if (!Number.isInteger(progress) || progress < 0) {
        alert("La progression doit être un nombre entier positif.");
        return;
    }

    if (total !== "" &&
        (!Number.isInteger(total) || total < 0 || progress > total)) {
        alert("Le nombre total doit être supérieur ou égal aux épisodes vus.");
        return;
    }

    const ratingValue = detailsRating.value.trim().replace(",", ".");
    const rating = ratingValue === "" ? "" : Number(ratingValue);

    if (ratingValue !== "" &&
        (!Number.isFinite(rating) ||
         rating < 0 ||
         rating > 10 ||
         rating * 2 % 1 !== 0)) {
        alert("La note doit être comprise entre 0 et 10, par demi-point.");
        return;
    }

    const name = activeCard.querySelector("h3").textContent;
    const posterRating = activeCard.querySelector(".rating-input");

    if (posterRating) {
        posterRating.value = rating === "" ? "" : String(rating);
    }

    const previous = savedData[name] || {};

    savedData[name] = {
        ...previous,
        status: detailsStatus.value,
        favorite: activeCard.dataset.favorite === "true",
        rating: rating === "" ? "" : String(rating),
        episodeProgress: progress,
        episodeTotal: total,
        review: detailsReview.value.trim()
    };

    activeCard.dataset.status = detailsStatus.value;

    saveAnime(activeCard);
    updateAnimeDisplay();
    updateProfileStats();

    detailsMessage.textContent = "Modifications enregistrées !";
});

/* AJOUTER UN ANIME */

const addAnimeModal = document.getElementById("addAnimeModal");

document.querySelector(".add-button").addEventListener("click", () => {
    addAnimeModal.hidden = false;
});

document.getElementById("closeAddAnime").addEventListener("click", () => {
    addAnimeModal.hidden = true;
});

document.getElementById("confirmAddAnime").addEventListener("click", () => {
    const name = document.getElementById("animeName").value.trim();
    const poster = document.getElementById("animePoster").value.trim();
    const genresInput = document.getElementById("animeGenres").value;

    if (!name) {
        alert("Entre le nom de l'anime.");
        return;
    }

    const duplicate = getAnimeCards().some(card =>
        card.querySelector("h3").textContent.toLowerCase() === name.toLowerCase()
    );

    if (duplicate) {
        alert("Cet anime est déjà dans ta bibliothèque.");
        return;
    }

    if (poster) {
        try {
            const url = new URL(poster);

            if (!["http:", "https:"].includes(url.protocol)) {
                throw new Error();
            }
        } catch {
            alert("L'adresse de l'affiche doit être une URL valide.");
            return;
        }
    }

    const genreKeys = [...new Set(
        genresInput.split(/[,;]+/).map(normalizeGenre).filter(Boolean)
    )];

    const card = createAnimeCard({
        name,
        poster,
        genres: genreKeys.join(" ")
    });

    initializeCard(card);
    saveAnime(card);

    document.getElementById("animeName").value = "";
    document.getElementById("animePoster").value = "";
    document.getElementById("animeGenres").value = "";

    addAnimeModal.hidden = true;

    updateAnimeDisplay();
    updateProfileStats();
});

/* RECHERCHE, FILTRES ET TRI */

function updateAnimeDisplay() {
    const searchText = searchInput.value.toLowerCase().trim();
    const grid = document.querySelector(".anime-grid");
    const cards = getAnimeCards();
    const sortMode = sortSelect.value;

    cards.sort((a, b) => {
        const nameA = a.querySelector("h3").textContent;
        const nameB = b.querySelector("h3").textContent;

        const dataA = savedData[nameA] || {};
        const dataB = savedData[nameB] || {};

        const ratingA = dataA.rating === "" || dataA.rating == null
            ? null
            : Number(dataA.rating);

        const ratingB = dataB.rating === "" || dataB.rating == null
            ? null
            : Number(dataB.rating);

        if (sortMode === "rating-desc" || sortMode === "rating-asc") {
            if (ratingA === null && ratingB !== null) return 1;
            if (ratingA !== null && ratingB === null) return -1;
            if (ratingA === null && ratingB === null) return 0;

            return sortMode === "rating-desc"
                ? ratingB - ratingA
                : ratingA - ratingB;
        }

        if (sortMode === "name-asc") {
            return nameA.localeCompare(nameB, "fr");
        }

        if (sortMode === "name-desc") {
            return nameB.localeCompare(nameA, "fr");
        }

        return 0;
    });

    cards.forEach(card => grid.appendChild(card));

    cards.forEach(card => {
        const name = card.querySelector("h3").textContent.toLowerCase();

        // CHANGEMENT 1 : on normalise les genres de la carte (Comédie -> comedie)
        const cardGenres = card.dataset.genres
            .split(" ")
            .filter(Boolean)
            .map(normalizeGenre);

        const matchesSearch = name.includes(searchText);

        const matchesGenre = selectedGenres.size === 0 ||
            (genreMode === "AND"
                ? [...selectedGenres].every(genre => cardGenres.includes(genre))
                : [...selectedGenres].some(genre => cardGenres.includes(genre)));

        const matchesView =
            selectedView === "all" ||
            (selectedView === "favorites" && card.dataset.favorite === "true") ||
            card.dataset.status === selectedView;

        // CHANGEMENT 2 : le filtre Animes / Films
        const cardType = card.dataset.type || "anime";
        const matchesType = selectedType === "all" || cardType === selectedType;

        card.style.display =
            matchesSearch && matchesGenre && matchesView && matchesType ? "" : "none";
    });
}

/* NAVIGATION */

menuLinks.forEach(link => {
    link.addEventListener("click", event => {
        event.preventDefault();

        profilePage.hidden = true;
        catalog.hidden = false;
        profileButton.textContent = "Mon profil";

        selectedView = link.dataset.view;

        menuLinks.forEach(item => item.classList.remove("active"));
        link.classList.add("active");

        const titles = {
            all: "Ma bibliothèque",
            favorites: "Mes favoris",
            "plan-to-watch": "À regarder",
            watching: "Animes en cours",
            completed: "Animes terminés"
        };

        pageTitle.textContent = titles[selectedView];
        updateAnimeDisplay();
    });
});

/* PROFIL */

const profileName = document.getElementById("profileName");
const profileDisplayName = document.getElementById("profileDisplayName");
const profileAvatar = document.getElementById("profileAvatar");
const profileFavoriteAnime = document.getElementById("profileFavoriteAnime");
const profileMessage = document.getElementById("profileMessage");

function updateProfileStats() {
    let watching = 0;
    let completed = 0;
    let plan = 0;
    let favorites = 0;

    const cards = getAnimeCards();

    cards.forEach(card => {
        if (card.dataset.status === "watching") watching++;
        if (card.dataset.status === "completed") completed++;
        if (card.dataset.status === "plan-to-watch") plan++;
        if (card.dataset.favorite === "true") favorites++;
    });

    document.getElementById("statTotal").textContent = cards.length;
    document.getElementById("statWatching").textContent = watching;
    document.getElementById("statCompleted").textContent = completed;
    document.getElementById("statPlan").textContent = plan;
    document.getElementById("statFavorites").textContent = favorites;
}

function loadProfile() {
    profileName.value = profileData.name || "";
    profileDisplayName.textContent = profileData.name || "Mon profil";
    profileAvatar.textContent = (profileData.name || "A").charAt(0).toUpperCase();

    profileFavoriteAnime.innerHTML = "";

    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = "Choisir un anime";
    profileFavoriteAnime.appendChild(defaultOption);

    getAnimeCards().forEach(card => {
        const option = document.createElement("option");
        option.value = card.querySelector("h3").textContent;
        option.textContent = option.value;
        profileFavoriteAnime.appendChild(option);
    });

    profileFavoriteAnime.value = profileData.favoriteAnime || "";
    updateProfileStats();
}

profileButton.addEventListener("click", () => {
    if (!profilePage.hidden) {
        profilePage.hidden = true;
        catalog.hidden = false;
        profileButton.textContent = "Mon profil";
    } else {
        loadProfile();
        catalog.hidden = true;
        profilePage.hidden = false;
        profileButton.textContent = "Retour bibliothèque";
    }
});

document.getElementById("saveProfile").addEventListener("click", () => {
    profileData.name = profileName.value.trim();
    profileData.favoriteAnime = profileFavoriteAnime.value;

    localStorage.setItem(PROFILE_KEY, JSON.stringify(profileData));

    loadProfile();
    profileMessage.textContent = "Profil enregistré !";
});

/* DEMARRAGE */

updateAnimeDisplay();
updateProfileStats();
/* CHARGER LES ANIMES DEPUIS SUPABASE */

// "async" : cette fonction attend la réponse du serveur avant de continuer
async function loadAnimeFromSupabase() {
    // On demande à la table "anime" uniquement les colonnes dont on a besoin
    const { data, error } = await supabase
        .from("anime")
        .select("id, title, type, poster_url, episodes_total, anime_genres(genres(slug))")
        .order("title");

    // Si Supabase renvoie une erreur, on l'affiche et on s'arrête
    if (error) {
        console.error("Erreur Supabase :", error.message);
        return;
    }

    console.log("Animes reçus depuis Supabase :", data);

    data.forEach(row => {
        // On n'ajoute pas un anime déjà présent dans la page (même titre)
        const exists = getAnimeCards().some(card =>
            card.querySelector("h3").textContent.toLowerCase() === row.title.toLowerCase()
        );
        if (exists) return;

        const card = createAnimeCard({
            name: row.title,
            poster: row.poster_url,
            genres: row.anime_genres.map(link => link.genres.slug).join(" ")
        });

        // IMPORTANT : createAnimeCard marque la carte "custom" (ajout manuel).
        // On retire ce marqueur, sinon la carte serait aussi copiée dans le
        // localStorage et apparaîtrait en double au prochain chargement.
        delete card.dataset.custom;

        card.dataset.id = row.id;           // identifiant unique de la base
        card.dataset.type = row.type;       // "anime" ou "film" (filtre Animes/Films)
        card.dataset.fromDb = "true";       // preuve que la carte vient de Supabase

        initializeCard(card);
    });

    updateAnimeDisplay();
    updateProfileStats();
}

// Les genres d'abord, les animés ensuite (les fiches utilisent les noms des genres)
async function startApp() {
    await loadGenresFromSupabase();
    await loadAnimeFromSupabase();
}

startApp();