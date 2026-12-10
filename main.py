from fastapi import FastAPI,Request,Depends, HTTPException, status,Query,BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
import time
from db import get_db
from sqlalchemy import func
from sqlalchemy.orm import Session
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import jwt
from models import User,Trip, Route, Booking, Ledger
from security import decode_access_token,hash_password, create_access_token,verify_password
from schemas import ReleaseStaleHoldsResponse,OperatorSummaryResponse,BookingCancelResponse,BookingStatusUpdateRequest,RegisterRequest, TokenResponse,LoginRequest,UserResponse,TripResponse, TripListResponse, BookingCreateRequest, BookingResponse,BookingListResponse
from seed_data import DESK_NOW
from datetime import datetime
from algo import merge_sorted
from schemas import TripQuery, AISearchRequest
from llm_client import extract_trip_query
from advisory_search import search_advisories

def hours_until(departure_at: str, now: str) -> float:
    departure = datetime.strptime(departure_at, "%Y-%m-%d %H:%M:%S")
    current = datetime.strptime(now, "%Y-%m-%d %H:%M:%S")

    return (departure - current).total_seconds() / 3600




app = FastAPI(
    title="SeatDesk API",
    description="API for managing bus tickets and bookings",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5500"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    )

@app.middleware("http")
async def add_process_time_header(request: Request, call_next):
    start_time = time.perf_counter()
    response = await call_next(request)
    process_time = time.perf_counter() - start_time
    response.headers["X-Process-Time"] = str(process_time)

    print(f"Request: {request.method} {request.url} - Process Time: {process_time:.4f} seconds")
    return response


bearer_scheme = HTTPBearer(auto_error=False)

# To get the user identity:-

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload["sub"])

    except (jwt.InvalidTokenError, KeyError, ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.id == user_id).first()

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return user

# Role Authorization check :-
def require_role(*allowed_roles: str):
    def role_checker(
        current_user: User = Depends(get_current_user),
    ):
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action",
            )

        return current_user

    return role_checker



# ENDPOINTS :-

@app.get("/health")
def health_check():
    return {"status": "ok"}



# User Signup Endpoint :-
@app.post(
    "/auth/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_user(
    user_data: RegisterRequest,
    db: Session = Depends(get_db),
):
    # Check whether the email is already registered
    existing_user = db.query(User).filter(
        User.email == user_data.email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    # bcrypt supports a maximum of 72 password bytes
    if len(user_data.password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must not exceed 72 bytes",
        )

    # Hash the password before storing it
    new_user = User(
        email=user_data.email,
        password_hash=hash_password(user_data.password),
        full_name=user_data.full_name,
        role="passenger",
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    # Generate an access token for the newly registered user
    access_token = create_access_token(
        user_id=new_user.id,
        role=new_user.role,
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
    }

# User Login Endpoint :-

@app.post("/auth/login", response_model=TokenResponse)
def login_user(
    user_data: LoginRequest,
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(
        User.email == user_data.email
    ).first()

    # Return the same error for unknown email and wrong password
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Wrong email or password",
        )

    # bcrypt supports a maximum of 72 password bytes
    if len(user_data.password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Wrong email or password",
        )

    if not verify_password(user_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Wrong email or password",
        )

    access_token = create_access_token(
        user_id=user.id,
        role=user.role,
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
    }

# User Profile Endpoint :-

@app.get("/auth/me", response_model=UserResponse)
def get_current_user_profile(
    current_user: User = Depends(get_current_user),
):
    return {
        "id": current_user.id,
        "email": current_user.email,
        "full_name": current_user.full_name,
        "role": current_user.role,
    }


# ALL Trips Endpoint :-


@app.get("/trips", response_model=TripListResponse)
def get_trips(
    origin: str | None = Query(default=None),
    destination: str | None = Query(default=None),
    bus_type: str | None = Query(default=None),
    max_fare: int | None = Query(default=None, gt=0),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
):

    booked_seats = (
        db.query(
            Booking.trip_id.label("trip_id"),
            func.sum(Booking.seats).label("seats_booked"),
        )
        .filter(Booking.status != "cancelled")
        .group_by(Booking.trip_id)
        .subquery()
    )

    query = (
        db.query(
            Trip,
            Route,
            func.coalesce(booked_seats.c.seats_booked, 0).label(
                "seats_booked"
            ),
        )
        .join(Route, Trip.route_id == Route.id)
        .outerjoin(booked_seats, booked_seats.c.trip_id == Trip.id)
        .filter(Trip.departure_at >= DESK_NOW)
    )

    if origin:
        query = query.filter(func.lower(Route.origin) == origin.lower())

    if destination:
        query = query.filter(
            func.lower(Route.destination) == destination.lower()
        )

    if bus_type:
        query = query.filter(func.lower(Trip.bus_type) == bus_type.lower())

    if max_fare is not None:
        query = query.filter(Trip.fare_inr <= max_fare)

    total = query.count()
    results = (
        query.order_by(Trip.id.asc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    items = []

    for trip, route, seats_booked in results:
        items.append({
            "id": trip.id,
            "origin": route.origin,
            "destination": route.destination,
            "operator": trip.operator,
            "departure_at": trip.departure_at,
            "bus_type": trip.bus_type,
            "fare_inr": trip.fare_inr,
            "seats_left": trip.total_seats - seats_booked,
        })

    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit,
    }


# Filtereed Trips Endpoint :-


@app.get("/trips/{trip_id}", response_model=TripResponse)
def get_trip(
    trip_id: int,
    db: Session = Depends(get_db),
):
    booked_seats = (
        db.query(func.sum(Booking.seats))
        .filter(
            Booking.trip_id == trip_id,
            Booking.status != "cancelled",
        )
        .scalar()
    )

    result = (
        db.query(Trip, Route)
        .join(Route, Trip.route_id == Route.id)
        .filter(Trip.id == trip_id)
        .first()
    )

    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found",
        )

    trip, route = result

    return {
        "id": trip.id,
        "origin": route.origin,
        "destination": route.destination,
        "operator": trip.operator,
        "departure_at": trip.departure_at,
        "bus_type": trip.bus_type,
        "fare_inr": trip.fare_inr,
        "seats_left": trip.total_seats - (booked_seats or 0),
    }


# BOOKING ENDPOINTS :-

                                
def send_booking_notification(booking_id: int):
    with open("notifications.log", "a", encoding="utf-8") as file:
        file.write(f"booking {booking_id}: Booking created successfully\n")


@app.post(
    "/bookings",
    response_model=BookingResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_booking(
    booking_data: BookingCreateRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_role("passenger")),
    db: Session = Depends(get_db),
):
    trip = db.query(Trip).filter(
        Trip.id == booking_data.trip_id
    ).first()

    if trip is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found",
        )

    if trip.departure_at < DESK_NOW:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot book a trip that has already departed",
        )

    booked_seats = (
        db.query(func.sum(Booking.seats))
        .filter(
            Booking.trip_id == trip.id,
            Booking.status != "cancelled",
        )
        .scalar()
    ) or 0

    seats_left = trip.total_seats - booked_seats

    if booking_data.seats > seats_left:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only {seats_left} seats left",
        )

    amount = booking_data.seats * trip.fare_inr

    new_booking = Booking(
        trip_id=trip.id,
        passenger_id=current_user.id,
        seats=booking_data.seats,
        amount_inr=amount,
        status="held",
        created_at=DESK_NOW,
    )

    db.add(new_booking)
    db.commit()
    db.refresh(new_booking)

    background_tasks.add_task(
        send_booking_notification,
        new_booking.id,
    )

    return new_booking



# GET Bookings Endpoint :-

@app.get("/bookings", response_model=BookingListResponse)
def get_bookings(
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Booking)

    if current_user.role == "passenger":
        query = query.filter(Booking.passenger_id == current_user.id)

    elif current_user.role == "operator":
        pass

    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view bookings",
        )

    if status_filter:
        query = query.filter(Booking.status == status_filter)

    total = query.count()

    bookings = (
        query.order_by(Booking.id.asc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    return {
        "items": bookings,
        "total": total,
        "page": page,
        "limit": limit,
    }


# PAYMENTS ENDPOINTS :-

@app.post(
    "/bookings/{booking_id}/pay",
    response_model=BookingResponse,
)
def pay_booking(
    booking_id: int,
    current_user: User = Depends(require_role("passenger")),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(
        Booking.id == booking_id
    ).first()

    if booking is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    if booking.passenger_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not own this booking",
        )

    if booking.status != "held":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only held bookings can be paid",
        )

    booking.status = "confirmed"

    ledger_entry = Ledger(
        booking_id=booking.id,
        entry_type="charge",
        amount_inr=booking.amount_inr,
    )

    db.add(ledger_entry)
    db.commit()
    db.refresh(booking)

    return booking


# Payment Status Update Endpoint :-

@app.patch(
    "/bookings/{booking_id}/status",
    response_model=BookingResponse,
)
def update_booking_status(
    booking_id: int,
    status_data: BookingStatusUpdateRequest,
    current_user: User = Depends(require_role("operator", "conductor")),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(
        Booking.id == booking_id
    ).first()

    if booking is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    valid_transitions = {
        "confirmed": "boarded",
        "boarded": "completed",
    }

    expected_status = valid_transitions.get(booking.status)

    if expected_status != status_data.status:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot change booking status from {booking.status} to {status_data.status}",
        )

    booking.status = status_data.status

    db.commit()
    db.refresh(booking)

    return booking


# Booking Cancellation Endpoint :-

@app.post(
    "/bookings/{booking_id}/cancel",
    response_model=BookingCancelResponse,
)
def cancel_booking(
    booking_id: int,
    current_user: User = Depends(require_role("passenger")),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(
        Booking.id == booking_id
    ).first()

    if booking is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    if booking.passenger_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not own this booking",
        )

    if booking.status not in ("held", "confirmed"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Booking cannot be cancelled",
        )

    refund_amount = 0

    if booking.status == "confirmed":
        trip = db.query(Trip).filter(
            Trip.id == booking.trip_id
        ).first()

        if trip is None:
            raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found",
            )

        remaining_hours = hours_until(
            trip.departure_at,
            DESK_NOW,
        )

        if remaining_hours >= 24:
            refund_percentage = 90
        elif remaining_hours >= 12:
            refund_percentage = 50
        else:
            refund_percentage = 0

        refund_amount = (
            booking.amount_inr * refund_percentage // 100
        )

        if refund_amount > 0:
            ledger_entry = Ledger(
                booking_id=booking.id,
                entry_type="refund",
                amount_inr=refund_amount,
            )
            db.add(ledger_entry)

    booking.status = "cancelled"

    db.commit()

    return {
        "id": booking.id,
        "status": booking.status,
        "refund_inr": refund_amount,
    }


# Operators Summary Endpoint :-

@app.get(
    "/operator/summary",
    response_model=OperatorSummaryResponse,
)
def get_operator_summary(
    current_user: User = Depends(require_role("operator")),
    db: Session = Depends(get_db),
):
    # Calculate total revenue
    charges = (
        db.query(func.sum(Ledger.amount_inr))
        .filter(Ledger.entry_type == "charge")
        .scalar()
        or 0
    )

    refunds = (
        db.query(func.sum(Ledger.amount_inr))
        .filter(Ledger.entry_type == "refund")
        .scalar()
        or 0
    )

    revenue = charges - refunds

    # Count bookings by status
    status_counts = (
        db.query(Booking.status, func.count(Booking.id))
        .group_by(Booking.status)
        .all()
    )

    bookings_by_status = {
        booking_status: count
        for booking_status, count in status_counts
    }

    # Find busiest route using non-cancelled bookings
    busiest_route = (
        db.query(
            Route.id,
            Route.origin,
            Route.destination,
            func.sum(Booking.seats).label("total_seats"),
        )
        .join(Trip, Trip.route_id == Route.id)
        .join(Booking, Booking.trip_id == Trip.id)
        .filter(Booking.status != "cancelled")
        .group_by(Route.id, Route.origin, Route.destination)
        .order_by(
            func.sum(Booking.seats).desc(),
            Route.id.asc(),
        )
        .first()
    )

    if busiest_route is None:
        route_name = ""
        route_seats = 0
    else:
        route_name = (
            f"{busiest_route.origin} to {busiest_route.destination}"
        )
        route_seats = busiest_route.total_seats

    return {
        "revenue_inr": revenue,
        "bookings_by_status": bookings_by_status,
        "busiest_route": route_name,
        "busiest_route_seats": route_seats,
    }

# Operator Report held Endpoint :-

@app.post(
    "/operator/release-stale-holds",
    response_model=ReleaseStaleHoldsResponse,
)
def release_stale_holds(
    current_user: User = Depends(require_role("operator")),
    db: Session = Depends(get_db),
):
    desk_now = datetime.strptime(DESK_NOW, "%Y-%m-%d %H:%M:%S")

    held_bookings = (
        db.query(Booking)
        .filter(Booking.status == "held")
        .all()
    )

    released_ids = []

    for booking in held_bookings:
        created_at = datetime.strptime(
            booking.created_at,
            "%Y-%m-%d %H:%M:%S",
        )

        age_minutes = (desk_now - created_at).total_seconds() / 60

        if age_minutes > 15:
            booking.status = "cancelled"
            released_ids.append(booking.id)

    db.commit()

    return {
        "released": len(released_ids),
        "booking_ids": released_ids,
    }


# Merge two operators upcoming trips into a combined route timetable


@app.get("/routes/{route_id}/timetable")
def get_route_timetable(
    route_id: int,
    operator_a: str,
    operator_b: str,
    db: Session = Depends(get_db),
):
    route = db.query(Route).filter(Route.id == route_id).first()

    if not route:
        raise HTTPException(status_code=404, detail="Route not found")

    now = DESK_NOW

    def get_operator_trips(operator):
        return (
            db.query(Trip)
            .filter(
                Trip.route_id == route_id,
                Trip.operator == operator,
                Trip.departure_at >= now,
            )
            .order_by(Trip.departure_at)
            .all()
        )

    trips_a = get_operator_trips(operator_a)
    trips_b = get_operator_trips(operator_b)

    merged = merge_sorted(
        trips_a,
        trips_b,
        key=lambda trip: trip.departure_at,
    )

    return [
        {
            "trip_id": trip.id,
            "operator": trip.operator,
            "departure_at": trip.departure_at,
        }
        for trip in merged
    ]



# AI Search :-


# C3: Search available trips using a passenger's natural-language query.

@app.post("/ai/search")
def ai_trip_search(
    request: AISearchRequest,
    db: Session = Depends(get_db),
):
    try:
        parsed = extract_trip_query(request.query)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail="Unable to understand the trip request",
        ) from exc

    query = (
        db.query(Trip, Route)
        .join(Route, Trip.route_id == Route.id)
        .filter(Trip.departure_at >= DESK_NOW)
    )

    if parsed.origin:
        query = query.filter(
            func.lower(Route.origin) == parsed.origin.lower()
        )

    if parsed.destination:
        query = query.filter(
            func.lower(Route.destination) == parsed.destination.lower()
        )

    if parsed.bus_type:
        query = query.filter(
            func.lower(Trip.bus_type) == parsed.bus_type.lower()
        )

    if parsed.max_fare_inr is not None:
        query = query.filter(Trip.fare_inr <= parsed.max_fare_inr)

    total = query.count()

    results = query.order_by(Trip.id.asc()).limit(5).all()

    trips = [
        {
            "id": trip.id,
            "origin": route.origin,
            "destination": route.destination,
            "operator": trip.operator,
            "departure_at": trip.departure_at,
            "bus_type": trip.bus_type,
            "fare_inr": trip.fare_inr,
            "seats_left": trip.total_seats - (
                db.query(func.coalesce(func.sum(Booking.seats), 0))
                .filter(
                    Booking.trip_id == trip.id,
                    Booking.status != "cancelled",
                )
                .scalar()
            ),
        }
        for trip, route in results
    ]

    return {
        "parsed": parsed.model_dump(),
        "total": total,
        "trips": trips,
    }

# C4: Return relevant advisories when the user mentions a problem.

@app.get("/advisories/search")
def advisory_search(
    q: str = Query(..., min_length=3),
    top_k: int = Query(3, ge=1, le=8)
):
    return search_advisories(q, top_k)
