from seed_data import build
import bcrypt
from db import engine,SessionLocal,Base
from models import User,Route,Trip,Booking,Ledger

def load():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    data = build()
    password_hash = bcrypt.hashpw(data["demo_password"].encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
    with SessionLocal() as session:
        for u in data["users"]:
            session.add(User(**u, password_hash=password_hash))
        for r in data["routes"]:
            session.add(Route(**r))
        for t in data["trips"]:
            session.add(Trip(**t))
        for b in data["bookings"]:
            session.add(Booking(**b))
        for l in data["ledger"]:
            session.add(Ledger(**l))
        session.commit()
    print(
        f"loaded: users={len(data['users'])} "
        f"routes={len(data['routes'])} "
        f"trips={len(data['trips'])} "
        f"bookings={len(data['bookings'])} "
        f"ledger={len(data['ledger'])}"

    )

        

if __name__ == "__main__":
    load()