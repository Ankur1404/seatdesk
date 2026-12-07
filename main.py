from fastapi import FastAPI,Request,Depends, HTTPException, status,Query
from fastapi.middleware.cors import CORSMiddleware
import time
from db import get_db
from sqlalchemy import func
from sqlalchemy.orm import Session
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import jwt
from models import User,Trip, Route, Booking
from security import decode_access_token,hash_password, create_access_token,verify_password

from schemas import RegisterRequest, TokenResponse,LoginRequest,UserResponse,TripResponse, TripListResponse
from seed_data import DESK_NOW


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


