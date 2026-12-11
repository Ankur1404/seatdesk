const API_BASE_URL = "http://127.0.0.1:8000";

// Authentication

function register(userData) {
    return fetch(`${API_BASE_URL}/auth/register`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(userData)
    });
}

function login(credentials) {
    return fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(credentials)
    });
}

function getCurrentUser(token) {
    return fetch(`${API_BASE_URL}/auth/me`, {
        headers: {
            "Authorization": `Bearer ${token}`
        }
    });
}

// Trips

function getTrips(filters = {}) {
    const params = [];

    if (filters.origin) {
        params.push(`origin=${encodeURIComponent(filters.origin)}`);
    }

    if (filters.destination) {
        params.push(`destination=${encodeURIComponent(filters.destination)}`);
    }

    if (filters.bus_type) {
        params.push(`bus_type=${encodeURIComponent(filters.bus_type)}`);
    }

    if (filters.max_fare !== "" && filters.max_fare != null) {
        params.push(`max_fare=${encodeURIComponent(filters.max_fare)}`);
    }

    if (filters.page != null) {
        params.push(`page=${encodeURIComponent(filters.page)}`);
    }

    if (filters.limit != null) {
        params.push(`limit=${encodeURIComponent(filters.limit)}`);
    }

    const query = params.length ? `?${params.join("&")}` : "";

    return fetch(`${API_BASE_URL}/trips${query}`);
}

function getTripById(tripId) {
    return fetch(`${API_BASE_URL}/trips/${tripId}`);
}

// Bookings

function createBooking(data, token) {
    return fetch(`${API_BASE_URL}/bookings`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(data)
    });
}

function getBookings(token, page = 1, status = "") {
    const params = ["limit=50"];

    if (page > 1) {
        params.push(`page=${encodeURIComponent(page)}`);
    }

    if (status) {
        params.push(`status=${encodeURIComponent(status)}`);
    }

    return fetch(`${API_BASE_URL}/bookings?${params.join("&")}`, {
        headers: {
            "Authorization": `Bearer ${token}`
        }
    });
}

function payBooking(bookingId, token) {
    return fetch(`${API_BASE_URL}/bookings/${bookingId}/pay`, {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`
        }
    });
}

function cancelBooking(bookingId, token) {
    return fetch(`${API_BASE_URL}/bookings/${bookingId}/cancel`, {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`
        }
    });
}
