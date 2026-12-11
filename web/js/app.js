
// ===============================
// DOM ELEMENTS
// ===============================

const pageViews = {
    home: document.getElementById("home-view"),
    dashboard: document.getElementById("dashboard-view"),
    trips: document.getElementById("trips-view"),
    bookings: document.getElementById("bookings-view"),
    "booking-details": document.getElementById("booking-details-view"),
    profile: document.getElementById("profile-view"),
};

const navLinks = document.querySelectorAll(".nav-link");

const userName = document.getElementById("user-name");
const logoutButton = document.getElementById("logout-btn");

const dashboardName = document.getElementById("dashboard-name");
const profileName = document.getElementById("profile-name");
const profileEmail = document.getElementById("profile-email");
const profileRole = document.getElementById("profile-role");

const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const loginTab = document.getElementById("login-tab");
const registerTab = document.getElementById("register-tab");
const authMessage = document.getElementById("auth-message");

const searchForm = document.getElementById("search-form");
const originInput = document.getElementById("origin");
const destinationInput = document.getElementById("destination");
const maxFareInput = document.getElementById("max-fare");

const message = document.getElementById("message");
const tripList = document.getElementById("trip-list");
const bookingList = document.getElementById("booking-list");

let currentUser = null;
let currentFilters = {};

// ===============================
// NAVIGATION
// ===============================

function showView(viewName) {
    const token = localStorage.getItem("seatdesk_token");

    const protectedViews = [
        "dashboard",
        "bookings",
        "booking-details",
        "profile",
    ];

    if (protectedViews.includes(viewName) && (!token || !currentUser)) {
        showView("home");
        authMessage.textContent = "Please log in first.";
        return;
    }

    Object.values(pageViews).forEach((view) => {
        view.hidden = true;
    });

    if (pageViews[viewName]) {
        pageViews[viewName].hidden = false;
    }

    navLinks.forEach((link) => {
        link.classList.toggle(
            "active",
            link.dataset.view === viewName
        );
    });

    const urlView = viewName === "dashboard" ? "home" : viewName;
    history.replaceState(null, "", `#${urlView}`);
}

document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-view]");

    if (!link) return;

    event.preventDefault();

    showView(link.dataset.view);

    if (link.dataset.view === "bookings") {
        console.log("My Bookings clicked");
        loadBookings();
    }
});

// ===============================
// USER INTERFACE
// ===============================

function updateUserInterface(user) {
    currentUser = user;

    userName.textContent = user.full_name;
    dashboardName.textContent = user.full_name;

    profileName.textContent = user.full_name;
    profileEmail.textContent = user.email;
    profileRole.textContent = user.role;

    logoutButton.hidden = false;
}

function clearUserInterface() {
    currentUser = null;

    userName.textContent = "";
    dashboardName.textContent = "";

    profileName.textContent = "";
    profileEmail.textContent = "";
    profileRole.textContent = "";

    logoutButton.hidden = true;
}

// ===============================
// SESSION RESTORATION
// ===============================

async function restoreSession() {
    const token = localStorage.getItem("seatdesk_token");

    if (!token) {
        clearUserInterface();
        showView("home");
        return;
    }

    try {
        const response = await getCurrentUser(token);

        if (!response.ok) {
            throw new Error("Session expired. Please log in again.");
        }

        const user = await response.json();

        updateUserInterface(user);
        showView("dashboard");
        await loadDashboard();
    } catch (error) {
        localStorage.removeItem("seatdesk_token");
        clearUserInterface();
        showView("home");
        authMessage.textContent = error.message;
    }
}

// ===============================
// AUTHENTICATION
// ===============================

async function completeAuthentication(token, successMessage) {
    localStorage.setItem("seatdesk_token", token);

    try {
        const response = await getCurrentUser(token);

        if (!response.ok) {
            throw new Error("Could not load user profile.");
        }

        const user = await response.json();

        updateUserInterface(user);

        authMessage.textContent = successMessage;
        showView("dashboard");
        await loadDashboard();
    } catch (error) {
        localStorage.removeItem("seatdesk_token");
        clearUserInterface();
        authMessage.textContent = error.message;
    }
}

// Login
loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    authMessage.textContent = "Logging in...";

    try {
        const response = await login({ email, password });
        const data = await response.json();

        if (!response.ok) {
            authMessage.textContent = data.detail || "Login failed";
            return;
        }

        await completeAuthentication(
            data.access_token,
            `Logged in as ${email}`
        );
    } catch (error) {
        authMessage.textContent = "Could not reach SeatDesk";
    }
});

// Registration
registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const fullName = document.getElementById("name").value.trim();
    const email = document.getElementById("register-email").value.trim();
    const password = document.getElementById("register-password").value;
    const confirmPassword = document.getElementById("confirm-password").value;

    if (password !== confirmPassword) {
        authMessage.textContent = "Passwords do not match";
        return;
    }

    authMessage.textContent = "Creating your account...";

    try {
        const response = await register({
            full_name: fullName,
            email,
            password,
        });

        const data = await response.json();

        if (!response.ok) {
            authMessage.textContent = data.detail || "Registration failed";
            return;
        }

        await completeAuthentication(
            data.access_token,
            `Logged in as ${email}`
        );
    } catch (error) {
        authMessage.textContent = "Could not reach SeatDesk";
    }
});

// Login / Register tabs
loginTab.addEventListener("click", () => {
    loginForm.hidden = false;
    registerForm.hidden = true;

    loginTab.classList.add("active");
    registerTab.classList.remove("active");

    authMessage.textContent = "";
});

registerTab.addEventListener("click", () => {
    loginForm.hidden = true;
    registerForm.hidden = false;

    registerTab.classList.add("active");
    loginTab.classList.remove("active");

    authMessage.textContent = "";
});

// Logout
logoutButton.addEventListener("click", () => {
    localStorage.removeItem("seatdesk_token");

    clearUserInterface();

    authMessage.textContent = "You have been logged out.";
    message.textContent = "";

    showView("home");
});

// ===============================
// TRIP SEARCH AND DISPLAY
// ===============================

function renderTrips(trips) {
    tripList.replaceChildren();

    if (trips.length === 0) {
        const emptyMessage = document.createElement("p");
        emptyMessage.className = "empty";
        emptyMessage.textContent = "No trips found";

        tripList.appendChild(emptyMessage);
        return;
    }

    trips.forEach((trip) => {
        const card = document.createElement("article");
        card.className = "trip-card";

        const route = document.createElement("h3");
        route.textContent = `${trip.origin} → ${trip.destination}`;

        const operator = document.createElement("p");
        operator.textContent = `Operator: ${trip.operator}`;

        const busType = document.createElement("p");
        busType.textContent = `Bus: ${trip.bus_type}`;

        const departure = document.createElement("p");
        departure.textContent = `Departure: ${trip.departure_at}`;

        const fare = document.createElement("p");
        fare.textContent = `Fare: ₹${trip.fare_inr}`;

        const seats = document.createElement("p");
        seats.textContent = `Seats left: ${trip.seats_left}`;

        const tripId = document.createElement("p");
        tripId.textContent = `Trip ID: ${trip.id}`;

        const bookButton = document.createElement("button");
        bookButton.className = "book-btn";
        bookButton.dataset.tripId = trip.id;
        bookButton.textContent = "Book";

        card.append(
            route,
            operator,
            busType,
            departure,
            fare,
            seats,
            tripId,
            bookButton
        );

        tripList.appendChild(card);
    });
}

function loadTrips(filters = currentFilters, preserveMessage = false) {
    currentFilters = filters;

    return getTrips(filters)
        .then((response) => response.json())
        .then((data) => {
            renderTrips(data.items);

            if (!preserveMessage) {
                message.textContent = `${data.total} trips found`;
            }
        })
        .catch(() => {
            message.textContent = "Could not reach SeatDesk";
        });
}

// Search form
searchForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const maxFare = maxFareInput.value.trim();

    if (maxFare && !/^[1-9]\d*$/.test(maxFare)) {
        message.textContent = "Max fare must be a positive whole number";
        return;
    }

    const filters = {
        origin: originInput.value.trim(),
        destination: destinationInput.value.trim(),
        max_fare: maxFare,
    };

    loadTrips(filters);
});

// ===============================
// CREATE BOOKING
// ===============================

// Exactly one delegated click listener on trip-list
tripList.addEventListener("click", async (event) => {
    const bookButton = event.target.closest(".book-btn");

    if (!bookButton) return;

    const token = localStorage.getItem("seatdesk_token");

    if (!token) {
        message.textContent = "Please log in first";
        return;
    }

    const tripId = Number(bookButton.dataset.tripId);

    bookButton.disabled = true;

    try {
        const response = await createBooking(
            {
                trip_id: tripId,
                seats: 1,
            },
            token
        );

        const data = await response.json();

        if (!response.ok) {
            message.textContent = data.detail || "Booking failed";
            return;
        }

        message.textContent =
            `Seat held: booking #${data.id}, INR ${data.amount_inr}`;

        await loadTrips(currentFilters, true);
        await loadDashboard();
    } catch (error) {
        message.textContent = "Could not reach SeatDesk";
    } finally {
        bookButton.disabled = false;
    }
});
// ===============================
// PASSENGER DASHBOARD
// ===============================

async function loadDashboard() {
    const token = localStorage.getItem("seatdesk_token");

    if (!token) return;

    const recentBookings = document.getElementById("recent-bookings");
    const totalBookings = document.getElementById("total-bookings");
    const upcomingBookings = document.getElementById("upcoming-bookings");

    recentBookings.textContent = "Loading your dashboard...";

    try {
        const response = await getBookings(token);

        if (!response.ok) {
            throw new Error("Could not load dashboard bookings");
        }

        const data = await response.json();
        const bookings = data.items || [];

        // Fetch trip details for each booking
        const bookingsWithTrips = await Promise.all(
            bookings.map(async (booking) => {
                try {
                    const tripResponse = await getTripById(booking.trip_id);

                    if (!tripResponse.ok) {
                        return { ...booking, trip: null };
                    }

                    const trip = await tripResponse.json();

                    return { ...booking, trip };
                } catch (error) {
                    return { ...booking, trip: null };
                }
            })
        );

        console.table(
            bookingsWithTrips.map((booking) => ({
                bookingId: booking.id,
                departure: booking.trip?.departure_at,
                status: booking.status,
                isUpcoming: booking.trip
                    ? new Date(booking.trip.departure_at) > new Date()
                    : false
            }))
        );

        // Total bookings
        totalBookings.textContent = data.total;

        // Count upcoming journeys
        const now = new Date();

        const upcomingCount = bookingsWithTrips.filter((booking) => {
            if (!booking.trip || booking.status === "cancelled") {
                return false;
            }

            return new Date(booking.trip.departure_at) > now;
        }).length;

        upcomingBookings.textContent = upcomingCount;

        // Show the three latest bookings first
        const latestBookings = [...bookingsWithTrips]
            .sort((a, b) => b.id - a.id)
            .slice(0, 3);

        recentBookings.replaceChildren();

        if (latestBookings.length === 0) {
            const empty = document.createElement("p");
            empty.className = "empty";
            empty.textContent = "You haven't made any bookings yet.";

            recentBookings.appendChild(empty);
            return;
        }

        latestBookings.forEach((booking) => {
            const card = document.createElement("article");
            card.className = "booking-card";

            const route = document.createElement("h3");
            route.textContent = booking.trip
                ? `${booking.trip.origin} → ${booking.trip.destination}`
                : `Trip #${booking.trip_id}`;

            const bookingId = document.createElement("p");
            bookingId.textContent = `Booking #${booking.id}`;

            const fare = document.createElement("p");
            fare.textContent = `Amount: ₹${booking.amount_inr}`;

            const status = document.createElement("p");
            status.className = `booking-status ${booking.status}`;
            status.textContent = booking.status;

            card.append(route, bookingId, fare, status);
            recentBookings.appendChild(card);
        });
    } catch (error) {
        recentBookings.textContent =
            error.message || "Could not load dashboard";
    }
}
// ===============================
// MY BOOKINGS
// ===============================

async function loadBookings() {
    console.log("loadBookings started");
    const token = localStorage.getItem("seatdesk_token");

    if (!token) {
        bookingList.textContent = "Please log in first.";
        return;
    }

    bookingList.textContent = "Loading your bookings...";

    try {
        const response = await getBookings(token);
        const data = await response.json();
        console.log("Bookings API status:", response.status);
        console.log("Bookings API response:", data);

        if (!response.ok) {
            throw new Error(data.detail || "Could not load bookings");
        }

        bookingList.replaceChildren();

        if (data.items.length === 0) {
            const empty = document.createElement("p");
            empty.className = "empty";
            empty.textContent = "You haven't made any bookings yet.";

            bookingList.appendChild(empty);
            return;
        }

        for (const booking of data.items) {
            const card = document.createElement("article");
            card.className = "booking-card";

            const title = document.createElement("h3");
            const bookingId = document.createElement("p");
            const departure = document.createElement("p");
            const seats = document.createElement("p");
            const amount = document.createElement("p");
            const status = document.createElement("p");

            bookingId.textContent = `Booking #${booking.id}`;
            seats.textContent = `Tickets: ${booking.seats}`;
            amount.textContent = `Amount: ₹${booking.amount_inr}`;
            status.className = `booking-status ${booking.status}`;
            status.textContent = booking.status;

            try {
                const tripResponse = await getTripById(booking.trip_id);

                if (tripResponse.ok) {
                    const trip = await tripResponse.json();

                    title.textContent =
                        `${trip.origin} → ${trip.destination}`;

                    departure.textContent =
                        `Departure: ${trip.departure_at}`;
                } else {
                    title.textContent = `Trip #${booking.trip_id}`;
                    departure.textContent = "";
                }
            } catch (error) {
                title.textContent = `Trip #${booking.trip_id}`;
                departure.textContent = "";
            }

            card.append(
                title,
                bookingId,
                departure,
                seats,
                amount,
                status
            );

            bookingList.appendChild(card);
        }
    } catch (error) {
        bookingList.textContent =
            error.message || "Could not load bookings";
    }
}

// ===============================
// INITIAL LOAD
// ===============================

loadTrips();
restoreSession();
