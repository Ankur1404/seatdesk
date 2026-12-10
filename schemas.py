from pydantic import BaseModel, Field
from typing import Literal


class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=8)
    full_name: str


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    role: str

# Trip Schema :-
class TripResponse(BaseModel):
    id: int
    origin: str
    destination: str
    operator: str
    departure_at: str
    bus_type: str
    fare_inr: int
    seats_left: int


class TripListResponse(BaseModel):
    items: list[TripResponse]
    total: int
    page: int
    limit: int

# Booking Schema :-
class BookingCreateRequest(BaseModel):
    trip_id: int
    seats: int = Field(ge=1, le=6)


class BookingResponse(BaseModel):
    id: int
    trip_id: int
    passenger_id: int
    seats: int
    amount_inr: int
    status: str
    created_at: str


class BookingListResponse(BaseModel):
    items: list[BookingResponse]
    total: int
    page: int
    limit: int


class BookingStatusUpdateRequest(BaseModel):
    status: Literal["boarded", "completed"]


class BookingCancelResponse(BaseModel):
    id: int
    status: str
    refund_inr: int

# Operator Schema :-

class OperatorSummaryResponse(BaseModel):
    revenue_inr: int
    bookings_by_status: dict[str, int]
    busiest_route: str
    busiest_route_seats: int


class ReleaseStaleHoldsResponse(BaseModel):
    released: int
    booking_ids: list[int]

# booking query shema

class TripQuery(BaseModel):
    origin: str | None = None
    destination: str | None = None
    max_fare_inr: int | None = None
    bus_type: str | None = None


class AISearchRequest(BaseModel):
    query: str