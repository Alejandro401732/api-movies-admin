// ================== Sesión ==================
const STORAGE_KEY = "apimovies_session";

const session = {
    get() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
        } catch {
            return null;
        }
    },
    set(data) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    },
    clear() {
        localStorage.removeItem(STORAGE_KEY);
    },
    isAlive() {
        const s = session.get();
        if (!s || !s.token || !s.expiresAt) return false;
        return new Date(s.expiresAt).getTime() > Date.now();
    },
};

// ================== API client ==================
class ApiError extends Error {
    constructor(message, status, data) {
        super(message);
        this.status = status;
        this.data = data;
    }
}

const api = {
    async request(path, options = {}, { auth = true } = {}) {
        const url = `${API_BASE_URL}${path}`;
        const headers = { "Content-Type": "application/json", ...(options.headers || {}) };

        if (auth) {
            const s = session.get();
            if (s && s.token) headers["Authorization"] = `Bearer ${s.token}`;
        }

        const res = await fetch(url, { ...options, headers });

        if (res.status === 401) {
            if (session.isAlive()) {
                showToast("Tu sesión caducó. Inicia sesión de nuevo.", "warn");
            }
            logoutAndRedirect();
            throw new ApiError("No autorizado", 401);
        }

        if (res.status === 204) return null;

        let data = null;
        const text = await res.text();
        if (text) {
            try { data = JSON.parse(text); } catch { data = text; }
        }

        if (!res.ok) {
            const msg = (data && (data.Message || data.message || data.title)) || res.statusText;
            throw new ApiError(msg, res.status, data);
        }
        return data;
    },

    // Auth
    register(dto)             { return api.request("/Auth/register", { method: "POST", body: JSON.stringify(dto) }, { auth: false }); },
    login(dto)                { return api.request("/Auth/login",    { method: "POST", body: JSON.stringify(dto) }, { auth: false }); },
    me()                      { return api.request("/Auth/me"); },

    // Categorías
    getCategories()           { return api.request("/Categories"); },
    createCategory(dto)       { return api.request("/Categories",  { method: "POST",   body: JSON.stringify(dto) }); },
    updateCategory(id, dto)   { return api.request(`/Categories/${id}`, { method: "PUT",    body: JSON.stringify(dto) }); },
    deleteCategory(id)        { return api.request(`/Categories/${id}`, { method: "DELETE" }); },

    // Películas
    getMovies()               { return api.request("/Movies"); },
    getMoviesByCategory(cid)  { return api.request(`/Movies/byCategory/${cid}`); },
    searchMovies(term)        { return api.request(`/Movies/search?term=${encodeURIComponent(term)}`); },
    createMovie(dto)          { return api.request("/Movies", { method: "POST",   body: JSON.stringify(dto) }); },
    updateMovie(id, dto)      { return api.request(`/Movies/${id}`, { method: "PUT",    body: JSON.stringify(dto) }); },
    deleteMovie(id)           { return api.request(`/Movies/${id}`, { method: "DELETE" }); },

};

// ================== Estado ==================
const state = {
    categories: [],
    movies: [],
    pendingDelete: null,
};

// ================== Utilidades ==================
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function showToast(message, type = "success") {
    const stack = $("#toast-stack");
    if (!stack) return alert(message);
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
        el.style.opacity = "0";
        el.style.transform = "translateX(30px)";
        setTimeout(() => el.remove(), 250);
    }, 3200);
}

function formatDate(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (isNaN(d)) return "—";
    return d.toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });
}

function escapeHtml(str) {
    if (str == null) return "";
    return String(str)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

function handleError(err) {
    console.error(err);
    if (err instanceof ApiError && err.status === 401) return; // ya manejado
    const msg = err instanceof ApiError
        ? `${err.message}${err.status ? ` (HTTP ${err.status})` : ""}`
        : "No fue posible conectar con la API. ¿Está corriendo?";
    showToast(msg, "error");
}

// ================== Modal helpers ==================
function openModal(id) {
    $(`#${id}`).classList.add("open");
    $(`#${id}`).setAttribute("aria-hidden", "false");
}
function closeModal(id) {
    $(`#${id}`).classList.remove("open");
    $(`#${id}`).setAttribute("aria-hidden", "true");
}
function bindModalCloses() {
    document.addEventListener("click", (e) => {
        if (e.target.matches("[data-close]")) {
            const modal = e.target.closest(".modal");
            if (modal) closeModal(modal.id);
        }
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            $$(".modal.open").forEach(m => closeModal(m.id));
        }
    });
}

// ================== Auth UI ==================
function showAuthScreen() {
    $("#auth-screen").classList.remove("hidden");
    $("#app").classList.add("app-hidden");
}

function showApp() {
    $("#auth-screen").classList.add("hidden");
    $("#app").classList.remove("app-hidden");

    const s = session.get();
    if (s && s.user) {
        const name = s.user.fullName || s.user.username;
        $("#user-greet").innerHTML = `Hola, <strong>${escapeHtml(name)}</strong>`;
    }
}

function logoutAndRedirect() {
    session.clear();
    state.categories = [];
    state.movies = [];
    showAuthScreen();
}

function isAdmin(user) {
    return user && user.role === "Admin";
}

async function onLogin(e) {
    e.preventDefault();
    const dto = {
        usernameOrEmail: $("#login-user").value.trim(),
        password: $("#login-password").value,
    };
    try {
        const res = await api.login(dto);
        if (!isAdmin(res.user)) {
            showToast("Este panel es solo para administradores.", "error");
            return;
        }
        session.set(res);
        showToast(`Bienvenido, ${res.user.username}.`, "success");
        await onAuthenticated();
    } catch (err) {
        handleError(err);
    }
}

async function onAuthenticated() {
    showApp();
    $("#form-login").reset();
    await loadCategories();
    await loadMovies();
}

// ================== Tabs ==================
function bindTabs() {
    $$(".tab").forEach(btn => {
        btn.addEventListener("click", () => {
            $$(".tab").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            const view = btn.dataset.view;
            $$(".view").forEach(v => v.classList.remove("active"));
            $(`#view-${view}`).classList.add("active");
        });
    });
}

// ================== Categorías ==================
async function loadCategories() {
    try {
        state.categories = await api.getCategories();
        renderCategoriesTable();
        populateCategorySelects();
    } catch (err) {
        handleError(err);
        $("#categories-tbody").innerHTML = `<tr><td colspan="5" class="empty">Error al cargar</td></tr>`;
    }
}

function renderCategoriesTable() {
    const tbody = $("#categories-tbody");
    if (!state.categories.length) {
        tbody.innerHTML = `<tr><td colspan="5" class="empty">Aún no hay categorías.</td></tr>`;
        return;
    }
    tbody.innerHTML = state.categories.map(c => `
        <tr>
            <td>${c.id}</td>
            <td><strong>${escapeHtml(c.name)}</strong></td>
            <td>${formatDate(c.createdDate)}</td>
            <td>${formatDate(c.modifiedDate)}</td>
            <td class="col-actions">
                <div class="row-actions">
                    <button class="btn btn-ghost btn-sm" data-edit-category="${c.id}">Editar</button>
                    <button class="btn btn-danger btn-sm" data-delete-category="${c.id}">Eliminar</button>
                </div>
            </td>
        </tr>
    `).join("");
}

function populateCategorySelects() {
    const formSelect = $("#movie-category");
    const filterSelect = $("#movie-filter-category");
    const options = state.categories
        .map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`)
        .join("");
    formSelect.innerHTML = `<option value="">Selecciona...</option>` + options;
    const prev = filterSelect.value;
    filterSelect.innerHTML = `<option value="">Todas las categorías</option>` + options;
    filterSelect.value = prev;
}

function openCategoryModal(category = null) {
    $("#category-id").value = category ? category.id : "";
    $("#category-name").value = category ? category.name : "";
    $("#modal-category-title").textContent = category ? "Editar categoría" : "Nueva categoría";
    openModal("modal-category");
    setTimeout(() => $("#category-name").focus(), 50);
}

async function onSubmitCategory(e) {
    e.preventDefault();
    const id = $("#category-id").value;
    const dto = { name: $("#category-name").value.trim() };

    if (!dto.name) return showToast("El nombre es obligatorio.", "warn");

    try {
        if (id) {
            await api.updateCategory(id, dto);
            showToast("Categoría actualizada.", "success");
        } else {
            await api.createCategory(dto);
            showToast("Categoría creada.", "success");
        }
        closeModal("modal-category");
        await loadCategories();
    } catch (err) {
        handleError(err);
    }
}

// ================== Películas ==================
async function loadMovies() {
    try {
        const term = $("#movie-search").value.trim();
        const categoryId = $("#movie-filter-category").value;

        if (categoryId) {
            state.movies = await api.getMoviesByCategory(categoryId);
            if (term) {
                const t = term.toLowerCase();
                state.movies = state.movies.filter(m =>
                    m.name.toLowerCase().includes(t) ||
                    (m.description && m.description.toLowerCase().includes(t))
                );
            }
        } else if (term) {
            state.movies = await api.searchMovies(term);
        } else {
            state.movies = await api.getMovies();
        }
        renderMoviesTable();
    } catch (err) {
        handleError(err);
        $("#movies-tbody").innerHTML = `<tr><td colspan="8" class="empty">Error al cargar</td></tr>`;
    }
}

function renderMoviesTable() {
    const tbody = $("#movies-tbody");
    if (!state.movies.length) {
        tbody.innerHTML = `<tr><td colspan="8" class="empty">No hay películas que mostrar.</td></tr>`;
        return;
    }
    tbody.innerHTML = state.movies.map(m => {
        const avg = (m.averageRating ?? 0).toFixed(1);
        const count = m.ratingCount ?? 0;
        return `
        <tr>
            <td>${m.id}</td>
            <td><strong>${escapeHtml(m.name)}</strong></td>
            <td><span class="badge">${escapeHtml(m.categoryName || "—")}</span></td>
            <td>${m.duration} min</td>
            <td>${escapeHtml(m.clasification)}</td>
            <td>${count > 0 ? `★ ${avg} <span class="muted-inline">(${count})</span>` : `<span class="muted-inline">Sin votos</span>`}</td>
            <td>${m.commentCount ?? 0}</td>
            <td class="col-actions">
                <div class="row-actions">
                    <button class="btn btn-ghost btn-sm" data-edit-movie="${m.id}">Editar</button>
                    <button class="btn btn-danger btn-sm" data-delete-movie="${m.id}">Eliminar</button>
                </div>
            </td>
        </tr>
    `}).join("");
}

function openMovieModal(movie = null) {
    $("#movie-id").value = movie ? movie.id : "";
    $("#movie-name").value = movie ? movie.name : "";
    $("#movie-duration").value = movie ? movie.duration : "";
    $("#movie-clasification").value = movie ? movie.clasification : "";
    $("#movie-description").value = movie ? (movie.description || "") : "";
    $("#movie-category").value = movie ? movie.categoryId : "";
    $("#modal-movie-title").textContent = movie ? "Editar película" : "Nueva película";
    openModal("modal-movie");
    setTimeout(() => $("#movie-name").focus(), 50);
}

async function onSubmitMovie(e) {
    e.preventDefault();
    const id = $("#movie-id").value;
    const dto = {
        name: $("#movie-name").value.trim(),
        duration: parseInt($("#movie-duration").value, 10),
        description: $("#movie-description").value.trim() || null,
        clasification: $("#movie-clasification").value.trim(),
        categoryId: parseInt($("#movie-category").value, 10),
    };

    if (!dto.name || !dto.clasification || !dto.categoryId || !dto.duration) {
        return showToast("Completa los campos requeridos.", "warn");
    }

    try {
        if (id) {
            await api.updateMovie(id, dto);
            showToast("Película actualizada.", "success");
        } else {
            await api.createMovie(dto);
            showToast("Película creada.", "success");
        }
        closeModal("modal-movie");
        await loadMovies();
    } catch (err) {
        handleError(err);
    }
}

// ================== Eliminar (modal confirmación) ==================
function askDelete(kind, id, label) {
    state.pendingDelete = { kind, id, label };
    const type = kind === "movie" ? "la película" : "la categoría";
    $("#confirm-message").textContent = `¿Seguro que deseas eliminar ${type} "${label}"? Esta acción no se puede deshacer.`;
    openModal("modal-confirm");
}

async function confirmDelete() {
    if (!state.pendingDelete) return;
    const { kind, id } = state.pendingDelete;
    try {
        if (kind === "movie") {
            await api.deleteMovie(id);
            showToast("Película eliminada.", "success");
            closeModal("modal-confirm");
            await loadMovies();
        } else {
            await api.deleteCategory(id);
            showToast("Categoría eliminada.", "success");
            closeModal("modal-confirm");
            await loadCategories();
            await loadMovies();
        }
    } catch (err) {
        handleError(err);
    } finally {
        state.pendingDelete = null;
    }
}

// ================== Delegación de eventos ==================
function bindDelegatedActions() {
    document.addEventListener("click", (e) => {
        const editCat = e.target.closest("[data-edit-category]");
        const delCat  = e.target.closest("[data-delete-category]");
        const editMov = e.target.closest("[data-edit-movie]");
        const delMov  = e.target.closest("[data-delete-movie]");

        if (editCat) {
            const id = +editCat.dataset.editCategory;
            const category = state.categories.find(c => c.id === id);
            if (category) openCategoryModal(category);
        } else if (delCat) {
            const id = +delCat.dataset.deleteCategory;
            const category = state.categories.find(c => c.id === id);
            if (category) askDelete("category", id, category.name);
        } else if (editMov) {
            const id = +editMov.dataset.editMovie;
            const movie = state.movies.find(m => m.id === id);
            if (movie) openMovieModal(movie);
        } else if (delMov) {
            const id = +delMov.dataset.deleteMovie;
            const movie = state.movies.find(m => m.id === id);
            if (movie) askDelete("movie", id, movie.name);
        }
    });
}

// ================== Init ==================
function debounce(fn, ms) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function init() {
    bindTabs();
    bindModalCloses();
    bindDelegatedActions();

    $("#btn-logout").addEventListener("click", () => {
        logoutAndRedirect();
        showToast("Sesión cerrada.", "success");
    });

    $("#form-login").addEventListener("submit", onLogin);

    // Si hay sesión previa pero NO es admin, la limpia
    const cur = session.get();
    if (cur && !isAdmin(cur.user)) session.clear();

    $("#btn-new-category").addEventListener("click", () => openCategoryModal());
    $("#btn-new-movie").addEventListener("click", () => {
        if (!state.categories.length) {
            showToast("Primero crea al menos una categoría.", "warn");
            return;
        }
        openMovieModal();
    });

    $("#form-category").addEventListener("submit", onSubmitCategory);
    $("#form-movie").addEventListener("submit", onSubmitMovie);
    $("#btn-confirm-delete").addEventListener("click", confirmDelete);

    $("#movie-search").addEventListener("input", debounce(loadMovies, 350));
    $("#movie-filter-category").addEventListener("change", loadMovies);

    // Bootstrap: ¿sesión viva?
    if (session.isAlive()) {
        onAuthenticated();
    } else {
        session.clear();
        showAuthScreen();
    }
}

document.addEventListener("DOMContentLoaded", init);
