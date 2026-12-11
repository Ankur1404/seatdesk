// SeatDesk — Passenger Client

const DESK_NOW = "2026-12-01 09:00:00";

const pageViews = {
    home: document.getElementById("home-view"),
    dashboard: document.getElementById("dashboard-view"),
    trips: document.getElementById("trips-view"),
    checkout: document.getElementById("checkout-view"),
    deskpay: document.getElementById("deskpay-view"),
    bookings: document.getElementById("bookings-view"),
    "booking-details": document.getElementById("booking-details-view"),
    profile: document.getElementById("profile-view"),
};

const navLinks = document.querySelectorAll(".nav-link");
const authOnlyNavItems = document.querySelectorAll("[data-auth-only]");

// Navbar Auth Controls
const openLoginBtn = document.getElementById("open-login-btn");
const openRegisterBtn = document.getElementById("open-register-btn");
const userNameEl = document.getElementById("user-name");
const logoutButton = document.getElementById("logout-btn");

// Dashboard & Profile Elements
const dashboardNameEl = document.getElementById("dashboard-name");
const profileNameEl = document.getElementById("profile-name");
const profileEmailEl = document.getElementById("profile-email");
const profileRoleEl = document.getElementById("profile-role");

// Auth Modal Elements
const authModal = document.getElementById("auth-modal");
const closeAuthModalBtn = document.getElementById("close-auth-modal");
const authModalTitle = document.getElementById("auth-modal-title");
const authModalSubtitle = document.getElementById("auth-modal-subtitle");
const authContextBanner = document.getElementById("auth-context-banner");
const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const loginTab = document.getElementById("login-tab");
const registerTab = document.getElementById("register-tab");
const loginSubmitBtn = document.getElementById("login-submit-btn");
const registerSubmitBtn = document.getElementById("register-submit-btn");
const authMessage = document.getElementById("auth-message");

// Confirm Modal Elements
const confirmModal = document.getElementById("confirm-modal");
const closeConfirmModalBtn = document.getElementById("close-confirm-modal");
const confirmModalTitle = document.getElementById("confirm-modal-title");
const confirmModalMessage = document.getElementById("confirm-modal-message");
const confirmCancelBtn = document.getElementById("confirm-cancel-btn");
const confirmProceedBtn = document.getElementById("confirm-proceed-btn");

// Search & Trips Elements
const searchForm = document.getElementById("search-form");
const searchSubmitBtn = document.getElementById("search-submit-btn");
const resetSearchBtn = document.getElementById("reset-search-btn");
const originInput = document.getElementById("origin");
const destinationInput = document.getElementById("destination");
const maxFareInput = document.getElementById("max-fare");
const message = document.getElementById("message");
const tripList = document.getElementById("trip-list");
const holdCheckoutBar = document.getElementById("hold-checkout-bar");
const holdCheckoutText = document.getElementById("hold-checkout-text");
const holdToCheckoutBtn = document.getElementById("hold-to-checkout-btn");
const holdToDeskpayBtn = document.getElementById("hold-to-deskpay-btn");
const tripPagination = document.getElementById("trip-pagination");
const paginationRange = document.getElementById("pagination-range");
const paginationStatus = document.getElementById("pagination-status");
const prevPageBtn = document.getElementById("prev-page-btn");
const nextPageBtn = document.getElementById("next-page-btn");

// Checkout & DeskPay Elements
const checkoutFeedback = document.getElementById("checkout-feedback");
const checkoutContent = document.getElementById("checkout-content");
const deskpayFeedback = document.getElementById("deskpay-feedback");
const deskpayContent = document.getElementById("deskpay-content");

// Bookings & Details Elements
const bookingList = document.getElementById("booking-list");
const bookingsFeedback = document.getElementById("bookings-feedback");
const bookingFilterBar = document.getElementById("booking-filters");
const refreshBookingsBtn = document.getElementById("refresh-bookings-btn");
const bookingDetailsEl = document.getElementById("booking-details");
const bookingDetailsFeedback = document.getElementById("booking-details-feedback");
const backToBookingsBtn = document.getElementById("back-to-bookings");

// State
let currentUser = null;
let currentFilters = {};
let currentPage = 1;
let totalPages = 0;
let currentView = "home";
let bookingFilterStatus = "all";
let pendingAction = null;
let activeBooking = null;
let selectedPaymentMethod = "upi";
let confirmResolver = null;

let tripsInFlight = false;
let bookingInFlight = false;
let paymentInFlight = false;
let cancelInFlight = false;
let authInFlight = false;

const tripCache = new Map();
let cachedBookings = [];

// Utility Helpers

function getToken() {
    return localStorage.getItem("seatdesk_token");
}

function setFeedback(element, text, tone = "info") {
    if (!element) return;
    element.classList.remove("is-error", "is-success", "is-warning");
    if (text && tone === "error") {
        element.classList.add("is-error");
    } else if (text && tone === "success") {
        element.classList.add("is-success");
    } else if (text && tone === "warning") {
        element.classList.add("is-warning");
    }
    element.textContent = text;
}

function createLoadingNode(label) {
    const wrapper = document.createElement("div");
    wrapper.className = "loading-state";

    const spinner = document.createElement("span");
    spinner.className = "spinner";
    spinner.setAttribute("aria-hidden", "true");

    const text = document.createElement("span");
    text.textContent = label;

    wrapper.append(spinner, text);
    return wrapper;
}

function createEmptyNode(text) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = text;
    return empty;
}

function createMetaItem(label, value) {
    const item = document.createElement("div");
    item.className = "meta-item";

    const labelEl = document.createElement("span");
    labelEl.className = "meta-label";
    labelEl.textContent = label;

    const valueEl = document.createElement("span");
    valueEl.className = "meta-value";
    valueEl.textContent = value;

    item.append(labelEl, valueEl);
    return item;
}

function createStatusBadge(statusValue) {
    const badge = document.createElement("span");
    badge.className = `booking-status ${statusValue}`;
    badge.textContent = statusValue;
    return badge;
}

function getPaymentLabel(statusValue) {
    switch (statusValue) {
        case "held":
            return "Payment pending (Seat held)";
        case "confirmed":
            return "Paid via DeskPay / Confirmed";
        case "boarded":
            return "Paid · Boarded";
        case "completed":
            return "Paid · Journey completed";
        case "cancelled":
            return "Cancelled";
        default:
            return statusValue;
    }
}

function formatDateTime(value) {
    if (!value) return "Unavailable";
    return value.replace(" ", " · ").slice(0, 18);
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function utf8ByteLength(str) {
    return new TextEncoder().encode(str).length;
}

function handleExpiredSession(notice = "Your session has expired. Please sign in again.") {
    localStorage.removeItem("seatdesk_token");
    clearUserInterface();
    showView("home");
    openAuthModal("login", notice);
}

async function fetchTripDetails(tripId) {
    if (tripCache.has(tripId)) {
        return tripCache.get(tripId);
    }

    try {
        const response = await getTripById(tripId);
        if (!response.ok) return null;
        const trip = await response.json();
        tripCache.set(tripId, trip);
        return trip;
    } catch (error) {
        return null;
    }
}

async function fetchAllBookingsWithTrips(token) {
    const allBookings = [];
    let page = 1;
    let total = 0;

    while (true) {
        const response = await getBookings(token, page);

        if (response.status === 401) {
            const err = new Error("Session expired. Please sign in again.");
            err.isUnauthorized = true;
            throw err;
        }

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Could not load bookings");
        }

        const items = data.items || [];
        total = data.total ?? items.length;
        allBookings.push(...items);

        if (items.length === 0 || allBookings.length >= total) {
            break;
        }

        page += 1;
    }

    const uniqueTripIds = [...new Set(allBookings.map((b) => b.trip_id))];
    await Promise.all(uniqueTripIds.map((id) => fetchTripDetails(id)));

    const enriched = allBookings.map((booking) => ({
        ...booking,
        trip: tripCache.get(booking.trip_id) || null,
    }));

    enriched.sort((a, b) => b.id - a.id);
    cachedBookings = enriched;

    return { bookings: enriched, total };
}

async function refreshBookingFromBackend(bookingId) {
    const token = getToken();
    if (!token) return null;

    const { bookings } = await fetchAllBookingsWithTrips(token);
    return bookings.find((b) => b.id === Number(bookingId)) || null;
}

// Confirmation Dialog

function openConfirmDialog({ title, messageText, confirmLabel = "Confirm", cancelLabel = "Keep booking" }) {
    confirmModalTitle.textContent = title;
    confirmModalMessage.textContent = messageText;
    confirmProceedBtn.textContent = confirmLabel;
    confirmCancelBtn.textContent = cancelLabel;
    confirmProceedBtn.disabled = false;
    confirmCancelBtn.disabled = false;

    confirmModal.hidden = false;

    return new Promise((resolve) => {
        confirmResolver = resolve;
    });
}

function closeConfirmDialog(result) {
    confirmModal.hidden = true;
    if (confirmResolver) {
        const resolve = confirmResolver;
        confirmResolver = null;
        resolve(result);
    }
}

closeConfirmModalBtn.addEventListener("click", () => closeConfirmDialog(false));
confirmCancelBtn.addEventListener("click", () => closeConfirmDialog(false));
confirmProceedBtn.addEventListener("click", () => closeConfirmDialog(true));
confirmModal.addEventListener("click", (event) => {
    if (event.target === confirmModal) {
        closeConfirmDialog(false);
    }
});

// Authentication Modal

function switchAuthTab(mode) {
    const isLogin = mode === "login";

    loginForm.hidden = !isLogin;
    registerForm.hidden = isLogin;

    loginTab.classList.toggle("active", isLogin);
    registerTab.classList.toggle("active", !isLogin);

    loginTab.setAttribute("aria-selected", String(isLogin));
    registerTab.setAttribute("aria-selected", String(!isLogin));

    authModalTitle.textContent = isLogin ? "Sign in to continue" : "Create your SeatDesk account";
    authModalSubtitle.textContent = isLogin
        ? "Access your bookings and complete ticket reservations."
        : "Register as a passenger to book intercity trips.";

    setFeedback(authMessage, "");
}

function openAuthModal(mode = "login", contextNote = "") {
    switchAuthTab(mode);

    if (contextNote) {
        authContextBanner.textContent = contextNote;
        authContextBanner.hidden = false;
    } else {
        authContextBanner.textContent = "";
        authContextBanner.hidden = true;
    }

    authModal.hidden = false;

    if (mode === "login") {
        document.getElementById("email").focus();
    } else {
        document.getElementById("name").focus();
    }
}

function closeAuthModal(clearPending = true) {
    authModal.hidden = true;
    authContextBanner.textContent = "";
    authContextBanner.hidden = true;
    setFeedback(authMessage, "");

    if (clearPending) {
        pendingAction = null;
    }
}

openLoginBtn.addEventListener("click", () => {
    pendingAction = null;
    openAuthModal("login");
});

openRegisterBtn.addEventListener("click", () => {
    pendingAction = null;
    openAuthModal("register");
});

closeAuthModalBtn.addEventListener("click", () => closeAuthModal(true));

authModal.addEventListener("click", (event) => {
    if (event.target === authModal) {
        closeAuthModal(true);
    }
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        if (!confirmModal.hidden) {
            closeConfirmDialog(false);
        } else if (!authModal.hidden) {
            closeAuthModal(true);
        }
    }
});

loginTab.addEventListener("click", () => switchAuthTab("login"));
registerTab.addEventListener("click", () => switchAuthTab("register"));

// Navigation

function showView(viewName, hashOverride = "") {
    const token = getToken();
    const protectedViews = [
        "dashboard",
        "checkout",
        "deskpay",
        "bookings",
        "booking-details",
        "profile",
    ];

    if (protectedViews.includes(viewName) && (!token || !currentUser)) {
        pendingAction = { type: "view", viewName };
        showView("home");
        openAuthModal("login", "Please sign in to access your passenger account.");
        return;
    }

    currentView = viewName;

    Object.values(pageViews).forEach((view) => {
        view.hidden = true;
    });

    if (viewName === "home") {
        pageViews.home.hidden = false;
        pageViews.trips.hidden = false;
    } else if (pageViews[viewName]) {
        pageViews[viewName].hidden = false;
    }

    navLinks.forEach((link) => {
        const target = link.dataset.view;
        const isBookingsGroup =
            target === "bookings" && viewName === "booking-details";
        link.classList.toggle("active", target === viewName || isBookingsGroup);
    });

    userNameEl.classList.toggle("active", viewName === "profile");

    const nextHash = hashOverride || viewName;
    history.replaceState(null, "", `#${nextHash}`);
    window.scrollTo(0, 0);
}

document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-view]");
    if (!link) return;

    event.preventDefault();
    const viewName = link.dataset.view;

    if (viewName === "bookings") {
        showView("bookings");
        if (currentUser && getToken()) {
            loadBookings();
        }
        return;
    }

    if (viewName === "dashboard") {
        showView("dashboard");
        if (currentUser && getToken()) {
            loadDashboard();
        }
        return;
    }

    showView(viewName);
});

// User Interface Auth State

function updateUserInterface(user) {
    currentUser = user;

    userNameEl.textContent = user.full_name;
    userNameEl.hidden = false;
    logoutButton.hidden = false;

    openLoginBtn.hidden = true;
    openRegisterBtn.hidden = true;

    authOnlyNavItems.forEach((el) => {
        el.hidden = false;
    });

    dashboardNameEl.textContent = user.full_name;
    profileNameEl.textContent = user.full_name;
    profileEmailEl.textContent = user.email;
    profileRoleEl.textContent = user.role;
}

function clearUserInterface() {
    currentUser = null;
    activeBooking = null;
    cachedBookings = [];

    userNameEl.textContent = "";
    userNameEl.hidden = true;
    logoutButton.hidden = true;

    openLoginBtn.hidden = false;
    openRegisterBtn.hidden = false;

    authOnlyNavItems.forEach((el) => {
        el.hidden = true;
    });

    dashboardNameEl.textContent = "Passenger";
    profileNameEl.textContent = "-";
    profileEmailEl.textContent = "-";
    profileRoleEl.textContent = "-";
    if (holdCheckoutBar) {
        holdCheckoutBar.hidden = true;
    }
}

// Session Restoration & Auth Completion

async function restoreSession() {
    const token = getToken();
    const rawHash = window.location.hash.replace(/^#/, "");

    if (!token) {
        clearUserInterface();
        if (rawHash === "trips") {
            showView("trips");
        } else {
            showView("home");
        }
        return;
    }

    try {
        const response = await getCurrentUser(token);

        if (!response.ok) {
            throw new Error("Session expired. Please log in again.");
        }

        const user = await response.json();
        updateUserInterface(user);

        if (rawHash.startsWith("checkout-")) {
            const id = Number(rawHash.replace("checkout-", ""));
            const booking = await refreshBookingFromBackend(id);
            if (booking) {
                openCheckout(booking);
                return;
            }
        } else if (rawHash.startsWith("deskpay-")) {
            const id = Number(rawHash.replace("deskpay-", ""));
            const booking = await refreshBookingFromBackend(id);
            if (booking) {
                openDeskPay(booking);
                return;
            }
        } else if (rawHash.startsWith("booking-")) {
            const id = Number(rawHash.replace("booking-", ""));
            const booking = await refreshBookingFromBackend(id);
            if (booking) {
                openBookingDetails(booking);
                return;
            }
        } else if (rawHash === "bookings") {
            showView("bookings");
            await loadBookings();
            return;
        } else if (rawHash === "dashboard") {
            showView("dashboard");
            await loadDashboard();
            return;
        } else if (rawHash === "profile") {
            showView("profile");
            return;
        } else if (rawHash === "trips") {
            showView("trips");
            return;
        }

        showView("home");
        await loadDashboard();
    } catch (error) {
        localStorage.removeItem("seatdesk_token");
        clearUserInterface();
        showView("home");
    }
}

async function completeAuthentication(token) {
    localStorage.setItem("seatdesk_token", token);

    const response = await getCurrentUser(token);

    if (!response.ok) {
        localStorage.removeItem("seatdesk_token");
        clearUserInterface();
        throw new Error("Could not verify your account.");
    }

    const user = await response.json();
    updateUserInterface(user);

    const actionToContinue = pendingAction;
    closeAuthModal(true);

    if (actionToContinue && actionToContinue.type === "book") {
        await executeBooking(actionToContinue.tripId, actionToContinue.seats);
        return;
    }

    if (actionToContinue && actionToContinue.type === "view") {
        showView(actionToContinue.viewName);
        if (actionToContinue.viewName === "bookings") {
            await loadBookings();
        } else if (actionToContinue.viewName === "dashboard") {
            await loadDashboard();
        }
        return;
    }

    showView("dashboard");
    await loadDashboard();
}

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (authInFlight) return;

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    if (!email || !isValidEmail(email)) {
        setFeedback(authMessage, "Please enter a valid email address.", "error");
        return;
    }

    if (!password) {
        setFeedback(authMessage, "Please enter your password.", "error");
        return;
    }

    authInFlight = true;
    loginSubmitBtn.disabled = true;
    loginSubmitBtn.textContent = "Signing in...";
    setFeedback(authMessage, "Signing in...");

    try {
        const response = await login({ email, password });
        const data = await response.json();

        if (!response.ok) {
            setFeedback(authMessage, data.detail || "Login failed", "error");
            return;
        }

        await completeAuthentication(data.access_token);
    } catch (error) {
        setFeedback(
            authMessage,
            error.message && error.message !== "Failed to fetch"
                ? error.message
                : "Could not reach SeatDesk",
            "error"
        );
    } finally {
        authInFlight = false;
        loginSubmitBtn.disabled = false;
        loginSubmitBtn.textContent = "Sign in";
    }
});

registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (authInFlight) return;

    const fullName = document.getElementById("name").value.trim();
    const email = document.getElementById("register-email").value.trim();
    const password = document.getElementById("register-password").value;
    const confirmPassword = document.getElementById("confirm-password").value;

    if (fullName.length < 2) {
        setFeedback(authMessage, "Please enter your full name.", "error");
        return;
    }

    if (!email || !isValidEmail(email)) {
        setFeedback(authMessage, "Please enter a valid email address.", "error");
        return;
    }

    if (password.length < 8) {
        setFeedback(authMessage, "Password must be at least 8 characters.", "error");
        return;
    }

    if (utf8ByteLength(password) > 72) {
        setFeedback(authMessage, "Password must not exceed 72 bytes.", "error");
        return;
    }

    if (password !== confirmPassword) {
        setFeedback(authMessage, "Passwords do not match.", "error");
        return;
    }

    authInFlight = true;
    registerSubmitBtn.disabled = true;
    registerSubmitBtn.textContent = "Creating account...";
    setFeedback(authMessage, "Creating your account...");

    try {
        const response = await register({
            full_name: fullName,
            email,
            password,
        });

        const data = await response.json();

        if (!response.ok) {
            setFeedback(authMessage, data.detail || "Registration failed", "error");
            return;
        }

        await completeAuthentication(data.access_token);
    } catch (error) {
        setFeedback(
            authMessage,
            error.message && error.message !== "Failed to fetch"
                ? error.message
                : "Could not reach SeatDesk",
            "error"
        );
    } finally {
        authInFlight = false;
        registerSubmitBtn.disabled = false;
        registerSubmitBtn.textContent = "Create account";
    }
});

logoutButton.addEventListener("click", () => {
    localStorage.removeItem("seatdesk_token");
    pendingAction = null;
    clearUserInterface();
    setFeedback(message, "");
    showView("home");
});

// Trip Search & Listing

function renderTrips(trips) {
    tripList.replaceChildren();

    if (!trips || trips.length === 0) {
        tripList.appendChild(
            createEmptyNode("No trips found")
        );
        return;
    }

    trips.forEach((trip) => {
        tripCache.set(trip.id, trip);

        const card = document.createElement("article");
        card.className = "trip-card";

        const route = document.createElement("h3");
        route.textContent = `${trip.origin} → ${trip.destination}`;

        const tripIdMeta = document.createElement("p");
        tripIdMeta.className = "trip-id-meta";
        tripIdMeta.textContent = `Trip ID: #${trip.id}`;

        const metaList = document.createElement("div");
        metaList.className = "trip-meta-list";

        const operator = document.createElement("p");
        operator.textContent = `Operator: ${trip.operator}`;

        const busType = document.createElement("p");
        busType.textContent = `Bus: ${trip.bus_type}`;

        const departure = document.createElement("p");
        departure.textContent = `Departure: ${formatDateTime(trip.departure_at)}`;

        const seats = document.createElement("p");
        seats.className = "trip-seats";
        if (trip.seats_left <= 0) {
            seats.classList.add("is-sold-out");
            seats.textContent = "Sold out";
        } else if (trip.seats_left <= 5) {
            seats.classList.add("is-low");
            seats.textContent = `Only ${trip.seats_left} seats left`;
        } else {
            seats.textContent = `Seats left: ${trip.seats_left}`;
        }

        const fare = document.createElement("p");
        fare.className = "trip-fare";
        fare.textContent = `₹${trip.fare_inr}`;

        metaList.append(operator, busType, departure, seats, fare);

        const footer = document.createElement("div");
        footer.className = "trip-card-footer";

        const maxSelectable = Math.min(6, Math.max(0, trip.seats_left));

        if (maxSelectable > 0) {
            const seatPicker = document.createElement("div");
            seatPicker.className = "seat-picker";

            const seatLabel = document.createElement("label");
            const selectId = `seats-trip-${trip.id}`;
            seatLabel.setAttribute("for", selectId);
            seatLabel.textContent = "Seats";

            const seatSelect = document.createElement("select");
            seatSelect.id = selectId;
            seatSelect.className = "seat-select";

            for (let count = 1; count <= maxSelectable; count += 1) {
                const option = document.createElement("option");
                option.value = String(count);
                option.textContent = `${count} ${count === 1 ? "seat" : "seats"}`;
                if (count === 1) {
                    option.selected = true;
                }
                seatSelect.appendChild(option);
            }
            seatSelect.value = "1";

            seatPicker.append(seatLabel, seatSelect);
            footer.appendChild(seatPicker);
        }

        const bookButton = document.createElement("button");
        bookButton.type = "button";
        bookButton.className = "book-btn";
        bookButton.dataset.tripId = String(trip.id);

        if (trip.seats_left <= 0) {
            bookButton.disabled = true;
            bookButton.textContent = "Sold out";
        } else {
            bookButton.textContent = "Book";
        }

        footer.appendChild(bookButton);
        card.append(route, tripIdMeta, metaList, footer);
        tripList.appendChild(card);
    });
}

function renderPagination(total, page, limit) {
    const safeTotal = Number(total) || 0;
    const safeLimit = Number(limit) || 10;

    if (safeTotal <= 0) {
        currentPage = 1;
        totalPages = 0;
        tripPagination.hidden = true;
        paginationRange.textContent = "";
        paginationStatus.textContent = "";
        prevPageBtn.disabled = true;
        nextPageBtn.disabled = true;
        return;
    }

    totalPages = Math.ceil(safeTotal / safeLimit);
    currentPage = Math.min(Math.max(1, Number(page) || 1), totalPages);

    const start = (currentPage - 1) * safeLimit + 1;
    const end = Math.min(currentPage * safeLimit, safeTotal);

    paginationRange.textContent =
        `Showing ${start}–${end} of ${safeTotal} ${safeTotal === 1 ? "trip" : "trips"}`;
    paginationStatus.textContent = `Page ${currentPage} of ${totalPages}`;

    prevPageBtn.disabled = currentPage <= 1;
    nextPageBtn.disabled = currentPage >= totalPages;
    tripPagination.hidden = false;
}

function loadTrips(filters = currentFilters, preserveMessage = false, page = currentPage) {
    if (tripsInFlight) {
        return Promise.resolve();
    }

    tripsInFlight = true;
    currentFilters = filters;
    currentPage = Math.max(1, Number(page) || 1);

    tripList.replaceChildren(createLoadingNode("Loading available trips..."));
    searchSubmitBtn.disabled = true;
    prevPageBtn.disabled = true;
    nextPageBtn.disabled = true;

    return getTrips({ ...filters, page: currentPage, limit: 10 })
        .then(async (response) => {
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.detail || "Could not load trips");
            }

            const items = data.items || [];
            const total = data.total ?? items.length;
            const respPage = data.page ?? currentPage;
            const respLimit = data.limit ?? 10;

            renderTrips(items);
            renderPagination(total, respPage, respLimit);

            if (!preserveMessage) {
                setFeedback(
                    message,
                    `${total} ${total === 1 ? "trip" : "trips"} found`
                );
            }
        })
        .catch(() => {
            tripList.replaceChildren(
                createEmptyNode("Trips could not be loaded right now.")
            );
            renderPagination(0, 1, 10);
            setFeedback(message, "Could not reach SeatDesk", "error");
        })
        .finally(() => {
            tripsInFlight = false;
            searchSubmitBtn.disabled = false;
            prevPageBtn.disabled = currentPage <= 1;
            nextPageBtn.disabled = totalPages === 0 || currentPage >= totalPages;
        });
}

searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (tripsInFlight) return;

    const maxFare = maxFareInput.value.trim();

    if (maxFare && !/^[1-9]\d*$/.test(maxFare)) {
        setFeedback(message, "Max fare must be a positive whole number", "error");
        return;
    }

    const filters = {
        origin: originInput.value.trim(),
        destination: destinationInput.value.trim(),
        max_fare: maxFare,
    };

    currentPage = 1;
    holdCheckoutBar.hidden = true;
    loadTrips(filters, false, 1);
});

resetSearchBtn.addEventListener("click", () => {
    if (tripsInFlight) return;
    originInput.value = "";
    destinationInput.value = "";
    maxFareInput.value = "";
    currentPage = 1;
    holdCheckoutBar.hidden = true;
    loadTrips({}, false, 1);
});

prevPageBtn.addEventListener("click", () => {
    if (tripsInFlight || currentPage <= 1) return;
    loadTrips(currentFilters, false, currentPage - 1);
});

nextPageBtn.addEventListener("click", () => {
    if (tripsInFlight || totalPages === 0 || currentPage >= totalPages) return;
    loadTrips(currentFilters, false, currentPage + 1);
});

// Create Booking (single delegated listener on #trip-list)

async function executeBooking(tripId, seats = 1) {
    if (bookingInFlight) return;

    const token = getToken();
    if (!token || !currentUser) {
        const cachedTrip = tripCache.get(tripId);
        const contextText = cachedTrip
            ? `Sign in or register to reserve ${seats} ${seats === 1 ? "seat" : "seats"} on ${cachedTrip.origin} → ${cachedTrip.destination} (₹${cachedTrip.fare_inr * seats}).`
            : "Sign in or register to continue your booking.";
        pendingAction = { type: "book", tripId, seats };
        setFeedback(message, "Please log in first", "warning");
        openAuthModal("login", contextText);
        return;
    }

    bookingInFlight = true;
    const bookButton = tripList.querySelector(`.book-btn[data-trip-id="${tripId}"]`);
    if (bookButton) {
        bookButton.disabled = true;
        bookButton.textContent = "Holding seat...";
    }

    setFeedback(message, "Creating your seat hold...");

    try {
        const response = await createBooking(
            {
                trip_id: tripId,
                seats,
            },
            token
        );

        if (response.status === 401) {
            pendingAction = { type: "book", tripId, seats };
            handleExpiredSession("Your session expired. Sign in again to complete your booking.");
            return;
        }

        const data = await response.json();

        if (!response.ok) {
            setFeedback(message, data.detail || "Booking failed", "error");
            return;
        }

        setFeedback(
            message,
            `Seat held: booking #${data.id}, INR ${data.amount_inr}`,
            "success"
        );

        const trip = await fetchTripDetails(data.trip_id);
        activeBooking = { ...data, trip };

        await loadTrips(currentFilters, true, currentPage);

        const routeLabel = trip
            ? `${trip.origin} → ${trip.destination}`
            : `Trip #${data.trip_id}`;
        const resolvedTripId = trip?.id ?? data.trip_id;
        holdCheckoutText.textContent =
            `Booking #${data.id} · Trip #${resolvedTripId} held for ${routeLabel} (${data.seats} ${data.seats === 1 ? "seat" : "seats"} · ₹${data.amount_inr}).`;
        holdCheckoutBar.hidden = false;
    } catch (error) {
        setFeedback(message, "Could not reach SeatDesk", "error");
    } finally {
        bookingInFlight = false;
        if (bookButton) {
            bookButton.disabled = false;
            bookButton.textContent = "Book";
        }
    }
}

tripList.addEventListener("click", async (event) => {
    const bookButton = event.target.closest(".book-btn");
    if (!bookButton || bookButton.disabled) return;

    const tripId = Number(bookButton.dataset.tripId);
    const seatSelect = document.getElementById(`seats-trip-${tripId}`);
    const parsedSeats = seatSelect ? Number(seatSelect.value) : 1;
    const seats = parsedSeats >= 1 ? parsedSeats : 1;

    await executeBooking(tripId, seats);
});

holdToCheckoutBtn.addEventListener("click", () => {
    if (!activeBooking) return;
    holdCheckoutBar.hidden = true;
    openCheckout(activeBooking);
});

holdToDeskpayBtn.addEventListener("click", () => {
    if (!activeBooking) return;
    holdCheckoutBar.hidden = true;
    openDeskPay(activeBooking);
});

// Checkout View

function openCheckout(booking) {
    activeBooking = booking;
    setFeedback(checkoutFeedback, "");
    renderCheckout(booking);
    showView("checkout", `checkout-${booking.id}`);
}

function renderCheckout(booking) {
    checkoutContent.replaceChildren();

    if (!booking) {
        checkoutContent.appendChild(createEmptyNode("No booking selected for checkout."));
        return;
    }

    const trip = booking.trip;
    const resolvedTripId = trip?.id ?? booking.trip_id;

    const detailsCard = document.createElement("article");
    detailsCard.className = "checkout-card";

    const topRow = document.createElement("div");
    topRow.className = "booking-card-top";

    const headingGroup = document.createElement("div");
    const routeHeading = document.createElement("h2");
    routeHeading.textContent = trip
        ? `${trip.origin} → ${trip.destination}`
        : `Trip #${resolvedTripId}`;

    const refText = document.createElement("p");
    refText.className = "booking-ref";
    refText.textContent = `Booking #${booking.id} · Trip #${resolvedTripId}`;

    headingGroup.append(routeHeading, refText);
    topRow.append(headingGroup, createStatusBadge(booking.status));

    const metaGrid = document.createElement("div");
    metaGrid.className = "booking-meta-grid";

    metaGrid.append(
        createMetaItem("Booking ID", `#${booking.id}`),
        createMetaItem("Trip ID", `#${resolvedTripId}`),
        createMetaItem("Departure", trip ? formatDateTime(trip.departure_at) : "Unavailable"),
        createMetaItem("Operator", trip ? trip.operator : "Unavailable"),
        createMetaItem("Bus Type", trip ? trip.bus_type : "Unavailable"),
        createMetaItem("Seats", `${booking.seats} ${booking.seats === 1 ? "seat" : "seats"}`),
        createMetaItem("Passenger", currentUser ? currentUser.full_name : "Passenger"),
        createMetaItem("Reserved At", formatDateTime(booking.created_at))
    );

    const policyNote = document.createElement("p");
    policyNote.className = "policy-note";
    policyNote.textContent = booking.status === "held"
        ? "Your seat is currently held. Complete simulated payment via DeskPay to confirm this reservation."
        : `Current status is "${booking.status}". Only held bookings can proceed to payment.`;

    detailsCard.append(topRow, metaGrid, policyNote);

    const summaryBox = document.createElement("aside");
    summaryBox.className = "checkout-summary-box";

    const summaryTitle = document.createElement("h3");
    summaryTitle.textContent = "Fare Summary";

    const perSeatLine = document.createElement("div");
    perSeatLine.className = "summary-line";
    const perSeatLabel = document.createElement("span");
    perSeatLabel.textContent = trip
        ? `${booking.seats} × ₹${trip.fare_inr}`
        : `Seats (${booking.seats})`;
    const perSeatVal = document.createElement("span");
    perSeatVal.textContent = `₹${booking.amount_inr}`;
    perSeatLine.append(perSeatLabel, perSeatVal);

    const statusLine = document.createElement("div");
    statusLine.className = "summary-line";
    const statusLabel = document.createElement("span");
    statusLabel.textContent = "Booking Status";
    const statusVal = document.createElement("span");
    statusVal.textContent = booking.status.toUpperCase();
    statusLine.append(statusLabel, statusVal);

    const totalLine = document.createElement("div");
    totalLine.className = "summary-line summary-total";
    const totalLabel = document.createElement("span");
    totalLabel.textContent = "Amount Payable";
    const totalVal = document.createElement("span");
    totalVal.textContent = `₹${booking.amount_inr}`;
    totalLine.append(totalLabel, totalVal);

    const actions = document.createElement("div");
    actions.className = "checkout-actions";

    if (booking.status === "held") {
        const payNowBtn = document.createElement("button");
        payNowBtn.type = "button";
        payNowBtn.id = "continue-to-deskpay-btn";
        payNowBtn.className = "primary-button";
        payNowBtn.textContent = "Continue to DeskPay";
        payNowBtn.addEventListener("click", () => openDeskPay(booking));

        const saveLaterBtn = document.createElement("button");
        saveLaterBtn.type = "button";
        saveLaterBtn.className = "secondary-button";
        saveLaterBtn.textContent = "Pay later (My Bookings)";
        saveLaterBtn.addEventListener("click", async () => {
            showView("bookings");
            await loadBookings();
        });

        const cancelHoldBtn = document.createElement("button");
        cancelHoldBtn.type = "button";
        cancelHoldBtn.className = "secondary-button danger-outline-button";
        cancelHoldBtn.textContent = "Cancel hold";
        cancelHoldBtn.addEventListener("click", () => handleCancelAction(booking, checkoutFeedback, () => {
            renderCheckout(activeBooking);
        }));

        actions.append(payNowBtn, saveLaterBtn, cancelHoldBtn);
    } else {
        const myBookingsBtn = document.createElement("button");
        myBookingsBtn.type = "button";
        myBookingsBtn.className = "primary-button";
        myBookingsBtn.textContent = "View My Bookings";
        myBookingsBtn.addEventListener("click", async () => {
            showView("bookings");
            await loadBookings();
        });

        const detailsBtn = document.createElement("button");
        detailsBtn.type = "button";
        detailsBtn.className = "secondary-button";
        detailsBtn.textContent = "View Booking Details";
        detailsBtn.addEventListener("click", () => openBookingDetails(booking));

        actions.append(myBookingsBtn, detailsBtn);
    }

    summaryBox.append(summaryTitle, perSeatLine, statusLine, totalLine, actions);
    checkoutContent.append(detailsCard, summaryBox);
}

// DeskPay Simulated Payment Gateway

function openDeskPay(booking, outcomeState = null) {
    activeBooking = booking;
    setFeedback(deskpayFeedback, "");
    renderDeskPay(booking, outcomeState);
    showView("deskpay", `deskpay-${booking.id}`);
}

function getMethodDetailText(methodKey) {
    switch (methodKey) {
        case "upi":
            return "Simulated UPI instant approval (demo@deskpay-upi). No UPI PIN or external app is invoked.";
        case "card":
            return "Simulated domestic card authorization (Demo Visa •••• 4242). No card number, expiry, or CVV is requested.";
        case "netbanking":
            return "Simulated bank gateway redirect (Demo Bank Portal). No bank login credentials or OTPs are collected.";
        default:
            return "Simulated payment method selected.";
    }
}

function renderDeskPay(booking, outcomeState = null) {
    deskpayContent.replaceChildren();

    if (!booking) {
        deskpayContent.appendChild(createEmptyNode("No active booking found for DeskPay."));
        return;
    }

    const trip = booking.trip;
    const resolvedTripId = trip?.id ?? booking.trip_id;

    const orderCard = document.createElement("div");
    orderCard.className = "deskpay-order-card";

    const orderTop = document.createElement("div");
    orderTop.className = "booking-card-top";

    const orderHeading = document.createElement("div");
    const orderRoute = document.createElement("h3");
    orderRoute.textContent = trip
        ? `${trip.origin} → ${trip.destination}`
        : `Trip #${resolvedTripId}`;
    const orderRef = document.createElement("p");
    orderRef.className = "booking-ref";
    orderRef.textContent = `Booking #${booking.id} · Trip #${resolvedTripId} · ${booking.seats} ${booking.seats === 1 ? "seat" : "seats"}`;
    orderHeading.append(orderRoute, orderRef);

    orderTop.append(orderHeading, createStatusBadge(booking.status));

    const orderMeta = document.createElement("div");
    orderMeta.className = "booking-meta-grid";
    orderMeta.append(
        createMetaItem("Booking ID", `#${booking.id}`),
        createMetaItem("Trip ID", `#${resolvedTripId}`),
        createMetaItem("Departure", trip ? formatDateTime(trip.departure_at) : "Unavailable"),
        createMetaItem("Operator", trip ? `${trip.operator} (${trip.bus_type})` : "Unavailable"),
        createMetaItem("Passenger", currentUser ? `${currentUser.full_name} (${currentUser.email})` : "Passenger")
    );

    const amountBanner = document.createElement("div");
    amountBanner.className = "deskpay-amount-banner";
    const amountLabel = document.createElement("span");
    amountLabel.textContent = "Amount Payable (INR)";
    const amountValue = document.createElement("span");
    amountValue.className = "deskpay-amount-value";
    amountValue.textContent = `₹${booking.amount_inr}`;
    amountBanner.append(amountLabel, amountValue);

    orderCard.append(orderTop, orderMeta, amountBanner);
    deskpayContent.appendChild(orderCard);

    // If an outcome (success, failure, cancelled) is present, render result view
    if (outcomeState) {
        const resultBox = document.createElement("div");
        resultBox.className = `deskpay-result ${outcomeState.kind === "success" ? "success" : "failed"}`;

        const badge = document.createElement("p");
        badge.className = "deskpay-result-badge";
        badge.textContent = outcomeState.badgeText;

        const title = document.createElement("h2");
        title.textContent = outcomeState.title;

        const desc = document.createElement("p");
        desc.textContent = outcomeState.description;

        const resultMeta = document.createElement("div");
        resultMeta.className = "booking-meta-grid";
        resultMeta.append(
            createMetaItem("Booking ID", `#${booking.id}`),
            createMetaItem("Trip ID", `#${resolvedTripId}`),
            createMetaItem("Amount", `₹${booking.amount_inr}`),
            createMetaItem("Backend Status", booking.status.toUpperCase()),
            createMetaItem("Simulation Method", selectedPaymentMethod.toUpperCase())
        );

        const resultActions = document.createElement("div");
        resultActions.className = "deskpay-actions";

        if (outcomeState.kind !== "success" && booking.status === "held") {
            const retryBtn = document.createElement("button");
            retryBtn.type = "button";
            retryBtn.id = "deskpay-retry-btn";
            retryBtn.className = "primary-button";
            retryBtn.textContent = "Retry Payment";
            retryBtn.addEventListener("click", () => openDeskPay(booking, null));
            resultActions.appendChild(retryBtn);
        }

        const myBookingsBtn = document.createElement("button");
        myBookingsBtn.type = "button";
        myBookingsBtn.id = "deskpay-my-bookings-btn";
        myBookingsBtn.className = outcomeState.kind === "success" ? "primary-button" : "secondary-button";
        myBookingsBtn.textContent = "View My Bookings";
        myBookingsBtn.addEventListener("click", async () => {
            showView("bookings");
            await loadBookings();
        });

        const detailsBtn = document.createElement("button");
        detailsBtn.type = "button";
        detailsBtn.className = "secondary-button";
        detailsBtn.textContent = "Booking Details";
        detailsBtn.addEventListener("click", () => openBookingDetails(booking));

        resultActions.append(myBookingsBtn, detailsBtn);
        resultBox.append(badge, title, desc, resultMeta, resultActions);
        deskpayContent.appendChild(resultBox);
        return;
    }

    // If booking is no longer held, block payment truthfully
    if (booking.status !== "held") {
        const blockedBox = document.createElement("div");
        blockedBox.className = "deskpay-result failed";

        const title = document.createElement("h3");
        title.textContent = "Payment not available for this booking";

        const desc = document.createElement("p");
        desc.textContent = `This booking currently has status "${booking.status}". Only held bookings can be paid.`;

        const actions = document.createElement("div");
        actions.className = "deskpay-actions";

        const myBookingsBtn = document.createElement("button");
        myBookingsBtn.type = "button";
        myBookingsBtn.className = "primary-button";
        myBookingsBtn.textContent = "View My Bookings";
        myBookingsBtn.addEventListener("click", async () => {
            showView("bookings");
            await loadBookings();
        });

        actions.appendChild(myBookingsBtn);
        blockedBox.append(title, desc, actions);
        deskpayContent.appendChild(blockedBox);
        return;
    }

    // Method selection
    const methodHeading = document.createElement("h3");
    methodHeading.textContent = "Select Demo Payment Method";

    const methodGrid = document.createElement("div");
    methodGrid.className = "payment-methods-grid";

    const methods = [
        { key: "upi", title: "UPI (Demo)", desc: "Instant simulated UPI approval" },
        { key: "card", title: "Card (Demo)", desc: "Simulated debit/credit card" },
        { key: "netbanking", title: "Net Banking (Demo)", desc: "Simulated bank transfer" },
    ];

    const methodPanel = document.createElement("div");
    methodPanel.className = "deskpay-method-panel";

    const methodPanelText = document.createElement("p");
    methodPanelText.textContent = getMethodDetailText(selectedPaymentMethod);
    methodPanel.appendChild(methodPanelText);

    methods.forEach((method) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `method-option${selectedPaymentMethod === method.key ? " selected" : ""}`;
        btn.dataset.method = method.key;

        const titleSpan = document.createElement("span");
        titleSpan.className = "method-option-title";
        titleSpan.textContent = method.title;

        const descSpan = document.createElement("span");
        descSpan.className = "method-option-desc";
        descSpan.textContent = method.desc;

        btn.append(titleSpan, descSpan);

        btn.addEventListener("click", () => {
            if (paymentInFlight) return;
            selectedPaymentMethod = method.key;
            methodGrid.querySelectorAll(".method-option").forEach((el) => {
                el.classList.toggle("selected", el.dataset.method === method.key);
            });
            methodPanelText.textContent = getMethodDetailText(method.key);
        });

        methodGrid.appendChild(btn);
    });

    const actions = document.createElement("div");
    actions.className = "deskpay-actions";

    const paySuccessBtn = document.createElement("button");
    paySuccessBtn.type = "button";
    paySuccessBtn.id = "deskpay-pay-success-btn";
    paySuccessBtn.className = "primary-button";
    paySuccessBtn.textContent = `Pay ₹${booking.amount_inr} (Demo Success)`;

    const failBtn = document.createElement("button");
    failBtn.type = "button";
    failBtn.id = "deskpay-fail-btn";
    failBtn.className = "secondary-button";
    failBtn.textContent = "Simulate Payment Failure";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.id = "deskpay-cancel-btn";
    cancelBtn.className = "secondary-button danger-outline-button";
    cancelBtn.textContent = "Cancel Payment";

    paySuccessBtn.addEventListener("click", () => handleDeskPaySuccess(booking));
    failBtn.addEventListener("click", () => handleDeskPayNonSuccess(booking, "failed"));
    cancelBtn.addEventListener("click", () => handleDeskPayNonSuccess(booking, "cancelled"));

    actions.append(paySuccessBtn, failBtn, cancelBtn);
    deskpayContent.append(methodHeading, methodGrid, methodPanel, actions);
}

async function handleDeskPaySuccess(booking) {
    if (paymentInFlight) return;

    const token = getToken();
    if (!token || !currentUser) {
        handleExpiredSession("Please sign in again to complete payment.");
        return;
    }

    paymentInFlight = true;
    setFeedback(deskpayFeedback, "");
    deskpayContent.replaceChildren(
        createLoadingNode("Processing simulated DeskPay payment with SeatDesk...")
    );

    try {
        const response = await payBooking(booking.id, token);

        if (response.status === 401) {
            handleExpiredSession("Your session expired before payment completed.");
            return;
        }

        const data = await response.json();

        if (!response.ok) {
            const latest = (await refreshBookingFromBackend(booking.id).catch(() => null)) || booking;
            activeBooking = latest;
            setFeedback(deskpayFeedback, data.detail || "Payment could not be completed", "error");
            renderDeskPay(latest, {
                kind: "failed",
                badgeText: "Payment Not Completed",
                title: "SeatDesk could not confirm payment",
                description: data.detail || "The backend rejected this payment request. No confirmation was issued.",
            });
            return;
        }

        const trip = booking.trip || (await fetchTripDetails(data.trip_id));
        const confirmedBooking = { ...data, trip };
        activeBooking = confirmedBooking;

        await Promise.all([
            loadTrips(currentFilters, true),
            fetchAllBookingsWithTrips(token).catch(() => null),
        ]);

        setFeedback(
            deskpayFeedback,
            `Payment confirmed for booking #${confirmedBooking.id} (₹${confirmedBooking.amount_inr}).`,
            "success"
        );

        renderDeskPay(confirmedBooking, {
            kind: "success",
            badgeText: "DeskPay Simulation Complete",
            title: "Payment Successful · Booking Confirmed",
            description: "Your simulated payment succeeded and SeatDesk has confirmed your reservation.",
        });
    } catch (error) {
        setFeedback(deskpayFeedback, "Could not reach SeatDesk", "error");
        renderDeskPay(booking, {
            kind: "failed",
            badgeText: "Connection Error",
            title: "Could not reach SeatDesk",
            description: "Unable to verify payment with the backend. Your booking hold has been preserved; you can retry.",
        });
    } finally {
        paymentInFlight = false;
    }
}

async function handleDeskPayNonSuccess(booking, reason) {
    if (paymentInFlight) return;

    paymentInFlight = true;
    deskpayContent.replaceChildren(
        createLoadingNode("Checking booking status with SeatDesk...")
    );

    try {
        const latest = (await refreshBookingFromBackend(booking.id).catch(() => null)) || booking;
        activeBooking = latest;

        if (reason === "failed") {
            setFeedback(
                deskpayFeedback,
                "Simulated payment failed. Booking remains held.",
                "error"
            );
            renderDeskPay(latest, {
                kind: "failed",
                badgeText: "Simulated Failure",
                title: "Payment Failed (Demo)",
                description: `No simulated charge was completed. Booking #${latest.id} retains its backend status "${latest.status}".`,
            });
        } else {
            setFeedback(
                deskpayFeedback,
                "Payment cancelled. Booking remains held.",
                "warning"
            );
            renderDeskPay(latest, {
                kind: "failed",
                badgeText: "Payment Cancelled",
                title: "Checkout Cancelled",
                description: `You cancelled DeskPay checkout. Booking #${latest.id} retains its backend status "${latest.status}".`,
            });
        }
    } finally {
        paymentInFlight = false;
    }
}

// Cancel Booking Helper

async function handleCancelAction(booking, feedbackElement, onAfterCancel) {
    if (cancelInFlight) return;

    const token = getToken();
    if (!token || !currentUser) {
        handleExpiredSession("Please sign in to manage your booking.");
        return;
    }

    const isConfirmed = booking.status === "confirmed";
    const confirmed = await openConfirmDialog({
        title: isConfirmed ? `Cancel Booking #${booking.id}?` : `Release Hold #${booking.id}?`,
        messageText: isConfirmed
            ? "Cancelling a confirmed booking applies SeatDesk's refund policy (90% if ≥24h before departure, 50% if 12–24h, 0% if <12h). This action cannot be undone."
            : "Cancelling this held booking will immediately release your reserved seat(s).",
        confirmLabel: isConfirmed ? "Cancel booking" : "Release hold",
        cancelLabel: "Keep booking",
    });

    if (!confirmed) return;

    cancelInFlight = true;
    setFeedback(feedbackElement, "Cancelling booking...");

    try {
        const response = await cancelBooking(booking.id, token);

        if (response.status === 401) {
            handleExpiredSession("Your session expired. Sign in again to manage bookings.");
            return;
        }

        const data = await response.json();

        if (!response.ok) {
            setFeedback(feedbackElement, data.detail || "Could not cancel booking", "error");
            return;
        }

        const updatedBooking = {
            ...booking,
            status: data.status,
            refund_inr: data.refund_inr,
        };
        activeBooking = updatedBooking;

        const refundText = data.refund_inr > 0
            ? ` Refund credited: ₹${data.refund_inr}.`
            : " No refund applicable.";

        setFeedback(
            feedbackElement,
            `Booking #${data.id} cancelled.${isConfirmed ? refundText : ""}`,
            "success"
        );

        await loadTrips(currentFilters, true);

        if (onAfterCancel) {
            await onAfterCancel(updatedBooking);
        }
    } catch (error) {
        setFeedback(feedbackElement, "Could not reach SeatDesk", "error");
    } finally {
        cancelInFlight = false;
    }
}

// Passenger Dashboard

function buildBookingCard(booking, { compact = false, feedbackTarget = bookingsFeedback, onUpdate = null } = {}) {
    const trip = booking.trip;
    const resolvedTripId = trip?.id ?? booking.trip_id;
    const card = document.createElement("article");
    card.className = "booking-card";

    const topRow = document.createElement("div");
    topRow.className = "booking-card-top";

    const titleGroup = document.createElement("div");
    const route = document.createElement("h3");
    route.textContent = trip
        ? `${trip.origin} → ${trip.destination}`
        : `Trip #${resolvedTripId}`;

    const ref = document.createElement("p");
    ref.className = "booking-ref";
    ref.textContent = getPaymentLabel(booking.status);

    titleGroup.append(route, ref);
    topRow.append(titleGroup, createStatusBadge(booking.status));

    const metaGrid = document.createElement("div");
    metaGrid.className = "booking-meta-grid";
    metaGrid.append(
        createMetaItem("Booking ID", `#${booking.id}`),
        createMetaItem("Trip ID", `#${resolvedTripId}`),
        createMetaItem("Departure", trip ? formatDateTime(trip.departure_at) : "Unavailable"),
        createMetaItem("Seats", `${booking.seats} ${booking.seats === 1 ? "seat" : "seats"}`),
        createMetaItem("Total Amount", `₹${booking.amount_inr}`)
    );

    if (!compact) {
        metaGrid.append(
            createMetaItem("Operator", trip ? trip.operator : "Unavailable"),
            createMetaItem("Bus Type", trip ? trip.bus_type : "Unavailable")
        );
    }

    const actions = document.createElement("div");
    actions.className = "booking-card-actions";

    const detailsBtn = document.createElement("button");
    detailsBtn.type = "button";
    detailsBtn.className = "secondary-button";
    detailsBtn.textContent = "View Details";
    detailsBtn.addEventListener("click", () => openBookingDetails(booking));
    actions.appendChild(detailsBtn);

    if (booking.status === "held") {
        const payBtn = document.createElement("button");
        payBtn.type = "button";
        payBtn.className = "primary-button";
        payBtn.textContent = "Complete Payment";
        payBtn.addEventListener("click", () => openCheckout(booking));
        actions.appendChild(payBtn);
    }

    if (!compact && (booking.status === "held" || booking.status === "confirmed")) {
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "secondary-button danger-outline-button";
        cancelBtn.textContent = booking.status === "held" ? "Cancel Hold" : "Cancel Booking";
        cancelBtn.addEventListener("click", () => {
            handleCancelAction(booking, feedbackTarget, onUpdate);
        });
        actions.appendChild(cancelBtn);
    }

    card.append(topRow, metaGrid, actions);
    return card;
}

async function loadDashboard() {
    const token = getToken();
    if (!token) return;

    const recentBookings = document.getElementById("recent-bookings");
    const totalBookingsEl = document.getElementById("total-bookings");
    const upcomingBookingsEl = document.getElementById("upcoming-bookings");
    const heldBookingsEl = document.getElementById("held-bookings");
    const confirmedBookingsEl = document.getElementById("confirmed-bookings");

    recentBookings.replaceChildren(createLoadingNode("Loading your dashboard..."));

    try {
        const { bookings, total } = await fetchAllBookingsWithTrips(token);

        totalBookingsEl.textContent = String(total);

        const upcomingCount = bookings.filter((booking) => {
            if (booking.status === "cancelled" || booking.status === "completed") {
                return false;
            }
            if (booking.trip) {
                return booking.trip.departure_at >= DESK_NOW;
            }
            return true;
        }).length;

        const heldCount = bookings.filter((b) => b.status === "held").length;
        const confirmedCount = bookings.filter(
            (b) => b.status === "confirmed" || b.status === "boarded"
        ).length;

        upcomingBookingsEl.textContent = String(upcomingCount);
        heldBookingsEl.textContent = String(heldCount);
        confirmedBookingsEl.textContent = String(confirmedCount);

        const latestBookings = bookings.slice(0, 3);
        recentBookings.replaceChildren();

        if (latestBookings.length === 0) {
            recentBookings.appendChild(
                createEmptyNode("You haven't made any bookings yet. Search trips to get started.")
            );
            return;
        }

        latestBookings.forEach((booking) => {
            recentBookings.appendChild(
                buildBookingCard(booking, {
                    compact: true,
                    onUpdate: () => loadDashboard(),
                })
            );
        });
    } catch (error) {
        if (error.isUnauthorized) {
            handleExpiredSession();
            return;
        }
        recentBookings.replaceChildren(
            createEmptyNode(error.message || "Could not load dashboard")
        );
    }
}

// My Bookings

function renderFilteredBookings() {
    bookingList.replaceChildren();

    const filtered = bookingFilterStatus === "all"
        ? cachedBookings
        : cachedBookings.filter((b) => b.status === bookingFilterStatus);

    if (filtered.length === 0) {
        const emptyText = bookingFilterStatus === "all"
            ? "You haven't made any bookings yet."
            : `No ${bookingFilterStatus} bookings found.`;
        bookingList.appendChild(createEmptyNode(emptyText));
        return;
    }

    filtered.forEach((booking) => {
        bookingList.appendChild(
            buildBookingCard(booking, {
                compact: false,
                feedbackTarget: bookingsFeedback,
                onUpdate: () => loadBookings(),
            })
        );
    });
}

async function loadBookings() {
    const token = getToken();

    if (!token || !currentUser) {
        bookingList.replaceChildren(createEmptyNode("Please sign in to view your bookings."));
        return;
    }

    bookingList.replaceChildren(createLoadingNode("Loading your bookings..."));
    refreshBookingsBtn.disabled = true;

    try {
        await fetchAllBookingsWithTrips(token);
        renderFilteredBookings();
    } catch (error) {
        if (error.isUnauthorized) {
            handleExpiredSession();
            return;
        }
        bookingList.replaceChildren(
            createEmptyNode(error.message || "Could not load bookings")
        );
        setFeedback(bookingsFeedback, "Could not reach SeatDesk", "error");
    } finally {
        refreshBookingsBtn.disabled = false;
    }
}

bookingFilterBar.addEventListener("click", (event) => {
    const pill = event.target.closest(".filter-pill");
    if (!pill) return;

    bookingFilterStatus = pill.dataset.statusFilter || "all";
    bookingFilterBar.querySelectorAll(".filter-pill").forEach((el) => {
        el.classList.toggle("active", el === pill);
    });
    renderFilteredBookings();
});

refreshBookingsBtn.addEventListener("click", () => {
    setFeedback(bookingsFeedback, "");
    loadBookings();
});

// Booking Details

function openBookingDetails(booking) {
    activeBooking = booking;
    setFeedback(bookingDetailsFeedback, "");
    renderBookingDetails(booking);
    showView("booking-details", `booking-${booking.id}`);
}

function renderBookingDetails(booking) {
    bookingDetailsEl.replaceChildren();

    if (!booking) {
        bookingDetailsEl.appendChild(createEmptyNode("Booking not found."));
        return;
    }

    const trip = booking.trip;
    const resolvedTripId = trip?.id ?? booking.trip_id;
    const card = document.createElement("article");
    card.className = "details-card";

    const topRow = document.createElement("div");
    topRow.className = "booking-card-top";

    const headingGroup = document.createElement("div");
    const route = document.createElement("h2");
    route.textContent = trip
        ? `${trip.origin} → ${trip.destination}`
        : `Trip #${resolvedTripId}`;

    const ref = document.createElement("p");
    ref.className = "booking-ref";
    ref.textContent = `Booking #${booking.id} · Trip #${resolvedTripId}`;

    headingGroup.append(route, ref);
    topRow.append(headingGroup, createStatusBadge(booking.status));

    const metaGrid = document.createElement("div");
    metaGrid.className = "booking-meta-grid";
    metaGrid.append(
        createMetaItem("Booking ID", `#${booking.id}`),
        createMetaItem("Trip ID", `#${resolvedTripId}`),
        createMetaItem("Status", booking.status.toUpperCase()),
        createMetaItem("Payment State", getPaymentLabel(booking.status)),
        createMetaItem("Departure", trip ? formatDateTime(trip.departure_at) : "Unavailable"),
        createMetaItem("Operator", trip ? trip.operator : "Unavailable"),
        createMetaItem("Bus Type", trip ? trip.bus_type : "Unavailable"),
        createMetaItem("Seats", `${booking.seats} ${booking.seats === 1 ? "seat" : "seats"}`),
        createMetaItem("Total Amount", `₹${booking.amount_inr}`),
        createMetaItem("Created At", formatDateTime(booking.created_at))
    );

    if (booking.refund_inr != null && booking.status === "cancelled") {
        metaGrid.append(createMetaItem("Refund Amount", `₹${booking.refund_inr}`));
    }

    const actions = document.createElement("div");
    actions.className = "details-actions";

    if (booking.status === "held") {
        const payBtn = document.createElement("button");
        payBtn.type = "button";
        payBtn.className = "primary-button";
        payBtn.textContent = "Continue to DeskPay";
        payBtn.addEventListener("click", () => openDeskPay(booking));
        actions.appendChild(payBtn);
    }

    if (booking.status === "held" || booking.status === "confirmed") {
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "secondary-button danger-outline-button";
        cancelBtn.textContent = booking.status === "held" ? "Cancel Hold" : "Cancel Booking";
        cancelBtn.addEventListener("click", () => {
            handleCancelAction(booking, bookingDetailsFeedback, async (updated) => {
                renderBookingDetails(updated);
            });
        });
        actions.appendChild(cancelBtn);
    }

    card.append(topRow, metaGrid);
    if (actions.children.length > 0) {
        card.appendChild(actions);
    }

    bookingDetailsEl.appendChild(card);
}

backToBookingsBtn.addEventListener("click", async () => {
    showView("bookings");
    await loadBookings();
});

// Initial Load

loadTrips();
restoreSession();
