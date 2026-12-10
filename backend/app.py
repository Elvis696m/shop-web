import os
import re
import hmac
import hashlib
import secrets
import smtplib

from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from functools import wraps
from email.message import EmailMessage

from flask import Flask, request, jsonify, g
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from flask_jwt_extended import (
    JWTManager,
    create_access_token,
    jwt_required,
    get_jwt,
    get_jwt_identity
)
from sqlalchemy import CheckConstraint, Index
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.exceptions import HTTPException
from dotenv import load_dotenv


load_dotenv()

app = Flask(__name__)

app.config["SECRET_KEY"] = os.getenv("SECRET_KEY", "dev-only-change-this")
app.config["JWT_SECRET_KEY"] = os.getenv("JWT_SECRET_KEY", "dev-only-change-this-too")
app.config["JWT_ACCESS_TOKEN_EXPIRES"] = timedelta(hours=12)

database_url = os.getenv("DATABASE_URL", "sqlite:///shopweb_dev.db")

if database_url.startswith("postgres://"):
    database_url = database_url.replace("postgres://", "postgresql://", 1)

app.config["SQLALCHEMY_DATABASE_URI"] = database_url
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

# Database connection reliability settings
app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {
    "pool_pre_ping": True,
    "pool_recycle": 300,
    "pool_size": 5,
    "max_overflow": 2
}

CORS(
    app,
    resources={
        r"/api/*": {
            "origins": os.getenv("FRONTEND_ORIGIN", "*")
        }
    }
)

db = SQLAlchemy(app)
jwt = JWTManager(app)


def utcnow():
    return datetime.now(timezone.utc)


def money_value(value, field="amount"):
    try:
        result = Decimal(str(value)).quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError(f"{field} must be a valid number")

    if not result.is_finite() or result < 0:
        raise ValueError(f"{field} cannot be negative")

    return result


# --------------------------------------------------
# PASSWORD RESET CONFIGURATION
# --------------------------------------------------

RESET_CODE_TTL = timedelta(minutes=10)
CODE_RE = re.compile(r"^\d{6}$")


def hash_reset_code(user_id, code):
    key = app.config["SECRET_KEY"].encode()
    value = f"reset:{user_id}:{code}".encode()

    return hmac.new(
        key,
        value,
        hashlib.sha256
    ).hexdigest()


def send_reset_email(email, name, code):
    username = os.getenv("MAIL_USERNAME")
    password = os.getenv("MAIL_PASSWORD")
    mail_server = os.getenv("MAIL_SERVER", "smtp.gmail.com")
    mail_port = int(os.getenv("MAIL_PORT", "587"))

    if not username or not password:
        raise RuntimeError("Email credentials are not configured")

    message = EmailMessage()
    message["Subject"] = "Your ShopWeb password reset code"
    message["From"] = username
    message["To"] = email

    message.set_content(
        f"Hello {name},\n\n"
        f"Your ShopWeb password reset code is: {code}\n\n"
        "This code expires in 10 minutes and can only be used once.\n\n"
        "If you did not request this, ignore this email."
    )

    with smtplib.SMTP(mail_server, mail_port, timeout=20) as server:
        server.ehlo()
        server.starttls()
        server.ehlo()
        server.login(username, password)
        server.send_message(message)


# --------------------------------------------------
# DATABASE MODELS
# --------------------------------------------------

class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(254), unique=True, nullable=False, index=True)
    full_name = db.Column(db.String(120), nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)


class PasswordReset(db.Model):
    id = db.Column(db.Integer, primary_key=True)

    user_id = db.Column(
        db.Integer,
        db.ForeignKey("user.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    code_hash = db.Column(db.String(64), nullable=False)

    expires_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False
    )

    attempts = db.Column(
        db.Integer,
        default=0,
        nullable=False
    )

    used_at = db.Column(db.DateTime(timezone=True))

    created_at = db.Column(
        db.DateTime(timezone=True),
        default=utcnow,
        nullable=False
    )


class Business(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(160), nullable=False)
    phone = db.Column(db.String(40))
    location = db.Column(db.String(160))
    currency = db.Column(db.String(8), default="KSh", nullable=False)
    settings = db.Column(db.JSON, default=dict, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)


class Membership(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id", ondelete="CASCADE"), nullable=False)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id", ondelete="CASCADE"), nullable=False)
    role = db.Column(db.String(20), default="owner", nullable=False)

    __table_args__ = (
        db.UniqueConstraint("user_id", "business_id"),
    )


class Subscription(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id", ondelete="CASCADE"), unique=True, nullable=False)
    plan_name = db.Column(db.String(40), default="ShopWeb Monthly", nullable=False)
    amount_kes = db.Column(db.Numeric(10, 2), default=Decimal("300.00"), nullable=False)
    status = db.Column(db.String(20), default="pending", nullable=False)
    current_period_start = db.Column(db.DateTime(timezone=True))
    current_period_end = db.Column(db.DateTime(timezone=True))
    provider = db.Column(db.String(40))
    provider_reference = db.Column(db.String(120), unique=True)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Product(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id", ondelete="CASCADE"), nullable=False, index=True)
    name = db.Column(db.String(160), nullable=False)
    category = db.Column(db.String(100), default="General", nullable=False)
    sku = db.Column(db.String(80))
    buying_price = db.Column(db.Numeric(12, 2), nullable=False)
    selling_price = db.Column(db.Numeric(12, 2), nullable=False)
    quantity = db.Column(db.Numeric(12, 3), default=0, nullable=False)
    minimum_stock = db.Column(db.Numeric(12, 3), default=0, nullable=False)
    active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint(
            "buying_price >= 0 AND selling_price >= 0 AND quantity >= 0 AND minimum_stock >= 0"
        ),
    )


class Customer(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id", ondelete="CASCADE"), nullable=False, index=True)
    name = db.Column(db.String(160), nullable=False)
    phone = db.Column(db.String(40))
    email = db.Column(db.String(254))
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)


class Sale(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id", ondelete="CASCADE"), nullable=False, index=True)
    customer_id = db.Column(db.Integer, db.ForeignKey("customer.id"))
    sale_number = db.Column(db.String(50), nullable=False)
    payment_method = db.Column(db.String(20), nullable=False)
    revenue = db.Column(db.Numeric(12, 2), nullable=False)
    cogs = db.Column(db.Numeric(12, 2), nullable=False)
    gross_profit = db.Column(db.Numeric(12, 2), nullable=False)
    amount_received = db.Column(db.Numeric(12, 2), default=0, nullable=False)
    amount_outstanding = db.Column(db.Numeric(12, 2), default=0, nullable=False)
    status = db.Column(db.String(20), default="completed", nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    items = db.relationship("SaleItem", backref="sale", cascade="all, delete-orphan")

    __table_args__ = (
        db.UniqueConstraint("business_id", "sale_number"),
        Index("ix_sale_business_date", "business_id", "created_at")
    )


class SaleItem(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    sale_id = db.Column(db.Integer, db.ForeignKey("sale.id", ondelete="CASCADE"), nullable=False)
    product_id = db.Column(db.Integer, db.ForeignKey("product.id"), nullable=False)
    product_name = db.Column(db.String(160), nullable=False)
    quantity = db.Column(db.Numeric(12, 3), nullable=False)
    unit_price = db.Column(db.Numeric(12, 2), nullable=False)
    unit_cost = db.Column(db.Numeric(12, 2), nullable=False)
    line_revenue = db.Column(db.Numeric(12, 2), nullable=False)
    line_cogs = db.Column(db.Numeric(12, 2), nullable=False)


class Payment(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id", ondelete="CASCADE"), nullable=False, index=True)
    sale_id = db.Column(db.Integer, db.ForeignKey("sale.id", ondelete="CASCADE"), nullable=False)
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    method = db.Column(db.String(20), nullable=False)
    reference = db.Column(db.String(120))
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)


class Expense(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id", ondelete="CASCADE"), nullable=False, index=True)
    description = db.Column(db.String(180), nullable=False)
    category = db.Column(db.String(80), default="Other", nullable=False)
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    expense_date = db.Column(db.Date, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)


class InventoryMovement(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id = db.Column(db.Integer, db.ForeignKey("product.id"), nullable=False)
    movement_type = db.Column(db.String(30), nullable=False)
    quantity_change = db.Column(db.Numeric(12, 3), nullable=False)
    unit_cost = db.Column(db.Numeric(12, 2), nullable=False)
    note = db.Column(db.String(200))
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)


class Employee(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id", ondelete="CASCADE"), nullable=False, index=True)
    name = db.Column(db.String(160), nullable=False)
    role = db.Column(db.String(100), nullable=False, default="Staff")
    phone = db.Column(db.String(40))
    start_date = db.Column(db.Date)
    active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)


class AuditLog(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"))
    action = db.Column(db.String(80), nullable=False)
    entity_type = db.Column(db.String(50), nullable=False)
    entity_id = db.Column(db.String(80))
    details = db.Column(db.JSON)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)


# --------------------------------------------------
# GENERAL HELPERS
# --------------------------------------------------

def api_error(message, code=400):
    return jsonify({"error": message}), code


def current_business_id():
    try:
        return int(get_jwt()["business_id"])
    except (KeyError, TypeError, ValueError):
        return None


def business_required(fn):
    @wraps(fn)
    @jwt_required()
    def wrapper(*args, **kwargs):
        business_id = current_business_id()
        user_id = int(get_jwt_identity())

        if not business_id or not Membership.query.filter_by(
            user_id=user_id,
            business_id=business_id
        ).first():
            return api_error("Business access not found", 403)

        g.business_id = business_id
        g.user_id = user_id

        return fn(*args, **kwargs)

    return wrapper


def subscription_required(fn):
    @wraps(fn)
    @business_required
    def wrapper(*args, **kwargs):
        sub = Subscription.query.filter_by(
            business_id=g.business_id
        ).first()

        period_end = sub.current_period_end if sub else None

        if period_end and period_end.tzinfo is None:
            period_end = period_end.replace(tzinfo=timezone.utc)

        if (
            not sub
            or sub.status != "active"
            or not period_end
            or period_end <= utcnow()
        ):
            return jsonify({
                "error": "An active ShopWeb subscription is required",
                "code": "SUBSCRIPTION_REQUIRED",
                "subscription_status": sub.status if sub else "pending"
            }), 402

        return fn(*args, **kwargs)

    return wrapper


def token_for(user, business):
    return create_access_token(
        identity=str(user.id),
        additional_claims={
            "business_id": business.id,
            "role": "owner"
        }
    )


def serialize_product(p):
    return {
        "id": p.id,
        "name": p.name,
        "category": p.category,
        "sku": p.sku,
        "buyingPrice": float(p.buying_price),
        "sellingPrice": float(p.selling_price),
        "quantity": float(p.quantity),
        "minimumStock": float(p.minimum_stock),
        "active": p.active
    }


def serialize_customer(row):
    return {
        "id": row.id,
        "name": row.name,
        "phone": row.phone or "",
        "email": row.email or "",
        "createdAt": row.created_at.isoformat()
    }


def serialize_employee(row):
    return {
        "id": row.id,
        "name": row.name,
        "role": row.role,
        "phone": row.phone or "",
        "startDate": row.start_date.isoformat() if row.start_date else "",
        "active": row.active
    }


def serialize_sale(row):
    return {
        "id": row.id,
        "saleNumber": row.sale_number,
        "customerId": row.customer_id,
        "paymentMethod": row.payment_method,
        "revenue": float(row.revenue),
        "cogs": float(row.cogs),
        "grossProfit": float(row.gross_profit),
        "amountReceived": float(row.amount_received),
        "amountOutstanding": float(row.amount_outstanding),
        "status": row.status,
        "date": row.created_at.isoformat(),
        "items": [
            {
                "productId": x.product_id,
                "productName": x.product_name,
                "quantity": float(x.quantity),
                "unitPrice": float(x.unit_price),
                "unitCost": float(x.unit_cost),
                "lineRevenue": float(x.line_revenue),
                "lineCogs": float(x.line_cogs)
            }
            for x in row.items
        ]
    }


# --------------------------------------------------
# HEALTH
# --------------------------------------------------

@app.get("/api/health")
def health():
    return jsonify({
        "status": "ok",
        "service": "ShopWeb API",
        "time": utcnow().isoformat()
    })


# --------------------------------------------------
# AUTHENTICATION
# --------------------------------------------------

@app.post("/api/auth/register")
def register():
    data = request.get_json(silent=True) or {}

    name = str(data.get("fullName", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    business_name = str(data.get("businessName", "")).strip()

    if not name or not email or not business_name:
        return api_error("Full name, email and business name are required")

    if len(password) < 10:
        return api_error("Password must contain at least 10 characters")

    if User.query.filter_by(email=email).first():
        return api_error("An account with this email already exists", 409)

    user = User(email=email, full_name=name)
    user.set_password(password)

    business = Business(
        name=business_name,
        phone=data.get("phone"),
        location=data.get("location"),
        currency="KSh"
    )

    db.session.add_all([user, business])
    db.session.flush()

    db.session.add(
        Membership(
            user_id=user.id,
            business_id=business.id,
            role="owner"
        )
    )

    db.session.add(
        Subscription(
            business_id=business.id,
            amount_kes=Decimal("300.00"),
            status="pending"
        )
    )

    db.session.add(
        AuditLog(
            business_id=business.id,
            user_id=user.id,
            action="account_registered",
            entity_type="business",
            entity_id=str(business.id)
        )
    )

    db.session.commit()

    return jsonify({
        "message": "Account created. Complete subscription payment to activate ShopWeb.",
        "accessToken": token_for(user, business),
        "user": {
            "id": user.id,
            "fullName": user.full_name,
            "email": user.email
        },
        "business": {
            "id": business.id,
            "name": business.name
        },
        "subscription": {
            "status": "pending",
            "amountKES": 300
        }
    }), 201


@app.post("/api/auth/login")
def login():
    data = request.get_json(silent=True) or {}

    email = str(data.get("email", "")).strip().lower()

    user = User.query.filter_by(email=email).first()

    if not user or not user.check_password(
        str(data.get("password", ""))
    ):
        return api_error("Invalid email or password", 401)

    membership = Membership.query.filter_by(
        user_id=user.id
    ).order_by(Membership.id).first()

    if not membership:
        return api_error("No business is linked to this account", 403)

    business = db.session.get(Business, membership.business_id)

    sub = Subscription.query.filter_by(
        business_id=business.id
    ).first()

    return jsonify({
        "accessToken": token_for(user, business),
        "user": {
            "id": user.id,
            "fullName": user.full_name,
            "email": user.email
        },
        "business": {
            "id": business.id,
            "name": business.name
        },
        "subscription": {
            "status": sub.status if sub else "pending",
            "amountKES": 300
        }
    })


# --------------------------------------------------
# FORGOT PASSWORD
# --------------------------------------------------

@app.post("/api/auth/forgot-password")
def forgot_password():
    data = request.get_json(silent=True) or {}

    email = str(data.get("email", "")).strip().lower()

    generic_message = (
        "A code has been sent to the email provided, "
        "The code expires after 10 minutes.."
    )

    if not email:
        return api_error("Email is required")

    user = User.query.filter_by(email=email).first()

    if not user:
        return jsonify({"message": generic_message}), 200

    try:
        # Invalidate previous unused codes
        PasswordReset.query.filter_by(
            user_id=user.id,
            used_at=None
        ).update({
            "used_at": utcnow()
        })

        code = f"{secrets.randbelow(1000000):06d}"

        reset = PasswordReset(
            user_id=user.id,
            code_hash=hash_reset_code(user.id, code),
            expires_at=utcnow() + RESET_CODE_TTL
        )

        db.session.add(reset)
        db.session.commit()

        try:
            send_reset_email(
                user.email,
                user.full_name,
                code
            )

        except Exception:
            app.logger.exception("Password reset email failed")

            # Invalidate the code if email delivery fails
            reset.used_at = utcnow()
            db.session.commit()

        return jsonify({"message": generic_message}), 200

    except Exception:
        db.session.rollback()
        app.logger.exception("Forgot password request failed")

        return api_error("Unable to process password reset request", 500)


# --------------------------------------------------
# RESET PASSWORD
# --------------------------------------------------

@app.post("/api/auth/reset-password")
def reset_password():
    data = request.get_json(silent=True) or {}

    email = str(data.get("email", "")).strip().lower()
    code = str(data.get("code", "")).strip()
    new_password = str(data.get("newPassword", ""))

    if not email or not code or not new_password:
        return api_error("Email, reset code and new password are required")

    if not CODE_RE.fullmatch(code):
        return api_error("Invalid reset code")

    if len(new_password) < 10:
        return api_error("Password must contain at least 10 characters")

    user = User.query.filter_by(email=email).first()

    if not user:
        return api_error("Invalid or expired reset code", 400)

    reset = PasswordReset.query.filter_by(
        user_id=user.id,
        used_at=None
    ).order_by(
        PasswordReset.created_at.desc()
    ).first()

    if not reset:
        return api_error("Invalid or expired reset code", 400)

    expires_at = reset.expires_at

    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at <= utcnow():
        reset.used_at = utcnow()
        db.session.commit()

        return api_error("Reset code has expired", 400)

    if reset.attempts >= 5:
        reset.used_at = utcnow()
        db.session.commit()

        return api_error("Too many attempts. Request a new code.", 429)

    expected_hash = hash_reset_code(user.id, code)

    if not hmac.compare_digest(reset.code_hash, expected_hash):
        reset.attempts += 1

        if reset.attempts >= 5:
            reset.used_at = utcnow()

        db.session.commit()

        return api_error("Invalid reset code", 400)

    user.set_password(new_password)
    reset.used_at = utcnow()

    db.session.commit()

    return jsonify({
        "message": "Password reset successfully. You can now log in."
    }), 200


# --------------------------------------------------
# BUSINESS AND SUBSCRIPTION
# --------------------------------------------------

@app.get("/api/me")
@business_required
def me():
    user = db.session.get(User, g.user_id)
    business = db.session.get(Business, g.business_id)

    sub = Subscription.query.filter_by(
        business_id=g.business_id
    ).first()

    return jsonify({
        "user": {
            "id": user.id,
            "fullName": user.full_name,
            "email": user.email
        },
        "business": {
            "id": business.id,
            "name": business.name,
            "phone": business.phone,
            "location": business.location,
            "currency": business.currency
        },
        "subscription": {
            "status": sub.status if sub else "pending",
            "amountKES": float(sub.amount_kes) if sub else 300,
            "periodEnd": (
                sub.current_period_end.isoformat()
                if sub and sub.current_period_end else None
            )
        }
    })


@app.get("/api/subscription")
@business_required
def subscription_status():
    sub = Subscription.query.filter_by(
        business_id=g.business_id
    ).first()

    if not sub:
        return api_error("Subscription record not found", 404)

    return jsonify({
        "status": sub.status,
        "amountKES": float(sub.amount_kes),
        "periodStart": sub.current_period_start.isoformat() if sub.current_period_start else None,
        "periodEnd": sub.current_period_end.isoformat() if sub.current_period_end else None,
        "message": "Payment provider integration is not configured yet; no subscription is activated by this endpoint."
    })


# --------------------------------------------------
# PRODUCTS
# --------------------------------------------------

@app.get("/api/products")
@subscription_required
def list_products():
    products = Product.query.filter_by(
        business_id=g.business_id
    ).order_by(Product.name).all()

    return jsonify([serialize_product(p) for p in products])


@app.post("/api/products")
@subscription_required
def create_product():
    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()

    if not name:
        return api_error("Product name is required")

    try:
        buy = money_value(data.get("buyingPrice", 0), "buyingPrice")
        sell = money_value(data.get("sellingPrice", 0), "sellingPrice")

        qty = Decimal(str(data.get("quantity", 0)))
        minimum = Decimal(str(data.get("minimumStock", 0)))

        if not qty.is_finite() or not minimum.is_finite() or qty < 0 or minimum < 0:
            raise ValueError("Quantity and minimum stock must be non-negative numbers")

    except (ValueError, InvalidOperation) as exc:
        return api_error(str(exc))

    p = Product(
        business_id=g.business_id,
        name=name,
        category=str(data.get("category", "General")),
        sku=data.get("sku"),
        buying_price=buy,
        selling_price=sell,
        quantity=qty,
        minimum_stock=minimum
    )

    db.session.add(p)
    db.session.flush()

    if qty > 0:
        db.session.add(
            InventoryMovement(
                business_id=g.business_id,
                product_id=p.id,
                movement_type="opening_stock",
                quantity_change=qty,
                unit_cost=buy,
                note="Opening stock"
            )
        )

    db.session.add(
        AuditLog(
            business_id=g.business_id,
            user_id=g.user_id,
            action="product_created",
            entity_type="product",
            entity_id=str(p.id)
        )
    )

    db.session.commit()

    return jsonify(serialize_product(p)), 201


@app.route("/api/products/<int:product_id>", methods=["PATCH", "DELETE"])
@subscription_required
def update_or_archive_product(product_id):
    row = Product.query.filter_by(
        id=product_id,
        business_id=g.business_id
    ).first()

    if not row:
        return api_error("Product not found", 404)

    if request.method == "DELETE":
        row.active = False

    else:
        data = request.get_json(silent=True) or {}

        if "name" in data:
            name = str(data["name"]).strip()

            if not name:
                return api_error("Product name is required")

            row.name = name

        if "category" in data:
            row.category = str(data["category"] or "General")

        if "sku" in data:
            row.sku = data["sku"]

        if "buyingPrice" in data:
            row.buying_price = money_value(data["buyingPrice"], "buyingPrice")

        if "sellingPrice" in data:
            row.selling_price = money_value(data["sellingPrice"], "sellingPrice")

        if "minimumStock" in data:
            row.minimum_stock = Decimal(str(data["minimumStock"]))

        if "active" in data:
            row.active = bool(data["active"])

    db.session.commit()

    return jsonify(serialize_product(row))


# --------------------------------------------------
# SALES
# --------------------------------------------------

@app.post("/api/sales")
@subscription_required
def create_sale():
    data = request.get_json(silent=True) or {}

    items = data.get("items")
    method = str(data.get("paymentMethod", "Cash"))

    if not isinstance(items, list) or not items:
        return api_error("A sale must contain at least one item")

    if method not in {"Cash", "M-Pesa", "Card", "Credit"}:
        return api_error("Unsupported payment method")

    sale_number = (
        str(data.get("saleNumber", "")).strip()
        or f"SW-{int(utcnow().timestamp() * 1000)}"
    )

    customer_id = data.get("customerId")

    if customer_id is not None and not Customer.query.filter_by(
        id=customer_id,
        business_id=g.business_id
    ).first():
        return api_error("Customer was not found in this business", 404)

    if Sale.query.filter_by(
        business_id=g.business_id,
        sale_number=sale_number
    ).first():
        return api_error("Duplicate sale number", 409)

    try:
        sale_lines = []
        revenue = Decimal("0.00")
        cogs = Decimal("0.00")

        requested_by_product = {}

        for item in items:
            product_id = int(item.get("productId"))
            quantity = Decimal(str(item.get("quantity", 0)))

            requested_by_product[product_id] = (
                requested_by_product.get(product_id, Decimal("0"))
                + quantity
            )

        locked_products = {}

        for product_id, requested_quantity in requested_by_product.items():
            product = Product.query.filter_by(
                id=product_id,
                business_id=g.business_id,
                active=True
            ).with_for_update().first()

            if not product:
                raise ValueError(f"Product {product_id} was not found")

            if requested_quantity <= 0 or product.quantity < requested_quantity:
                raise ValueError(f"Insufficient stock for {product.name}")

            locked_products[product_id] = product

        for item in items:
            product_id = int(item.get("productId"))
            quantity = Decimal(str(item.get("quantity", 0)))

            if not quantity.is_finite() or quantity <= 0:
                raise ValueError("Each item quantity must be greater than zero")

            product = locked_products[product_id]

            line_revenue = (
                product.selling_price * quantity
            ).quantize(Decimal("0.01"))

            line_cogs = (
                product.buying_price * quantity
            ).quantize(Decimal("0.01"))

            sale_lines.append(
                (product, quantity, line_revenue, line_cogs)
            )

            revenue += line_revenue
            cogs += line_cogs

        revenue = revenue.quantize(Decimal("0.01"))
        cogs = cogs.quantize(Decimal("0.01"))

        received = Decimal("0.00") if method == "Credit" else revenue

        sale = Sale(
            business_id=g.business_id,
            customer_id=customer_id,
            sale_number=sale_number,
            payment_method=method,
            revenue=revenue,
            cogs=cogs,
            gross_profit=revenue-cogs,
            amount_received=received,
            amount_outstanding=revenue-received
        )

        db.session.add(sale)
        db.session.flush()

        for product, quantity, line_revenue, line_cogs in sale_lines:
            sale.items.append(
                SaleItem(
                    product_id=product.id,
                    product_name=product.name,
                    quantity=quantity,
                    unit_price=product.selling_price,
                    unit_cost=product.buying_price,
                    line_revenue=line_revenue,
                    line_cogs=line_cogs
                )
            )

            product.quantity -= quantity

            db.session.add(
                InventoryMovement(
                    business_id=g.business_id,
                    product_id=product.id,
                    movement_type="sale",
                    quantity_change=-quantity,
                    unit_cost=product.buying_price,
                    note=f"Sale {sale_number}"
                )
            )

        if received > 0:
            db.session.add(
                Payment(
                    business_id=g.business_id,
                    sale_id=sale.id,
                    amount=received,
                    method=method,
                    reference=data.get("paymentReference")
                )
            )

        db.session.add(
            AuditLog(
                business_id=g.business_id,
                user_id=g.user_id,
                action="sale_created",
                entity_type="sale",
                entity_id=str(sale.id),
                details={
                    "saleNumber": sale_number,
                    "revenue": str(revenue)
                }
            )
        )

        db.session.commit()

        return jsonify({
            "id": sale.id,
            "saleNumber": sale.sale_number,
            "revenue": float(revenue),
            "cogs": float(cogs),
            "grossProfit": float(revenue-cogs),
            "amountReceived": float(received),
            "amountOutstanding": float(revenue-received)
        }), 201

    except (ValueError, InvalidOperation, TypeError) as exc:
        db.session.rollback()
        return api_error(str(exc))

    except Exception:
        db.session.rollback()
        app.logger.exception("Sale creation failed")

        return api_error(
            "Sale could not be completed. No stock was changed.",
            500
        )


@app.get("/api/sales")
@subscription_required
def list_sales():
    rows = Sale.query.filter_by(
        business_id=g.business_id
    ).order_by(Sale.created_at.desc()).limit(1000).all()

    return jsonify([serialize_sale(x) for x in rows])


@app.get("/api/sales/<int:sale_id>")
@subscription_required
def get_sale(sale_id):
    row = Sale.query.filter_by(
        id=sale_id,
        business_id=g.business_id
    ).first()

    return (
        jsonify(serialize_sale(row)), 200
    ) if row else api_error("Sale not found", 404)


@app.post("/api/sales/<int:sale_id>/payments")
@subscription_required
def collect_sale_payment(sale_id):
    sale = Sale.query.filter_by(
        id=sale_id,
        business_id=g.business_id
    ).with_for_update().first()

    if not sale:
        return api_error("Sale not found", 404)

    data = request.get_json(silent=True) or {}

    try:
        amount = money_value(data.get("amount"), "amount")

        if amount <= 0:
            raise ValueError("Payment must be greater than zero")

        if amount > sale.amount_outstanding:
            raise ValueError("Payment exceeds the outstanding balance")

        method = str(data.get("method", "M-Pesa"))

        if method not in {"Cash", "M-Pesa", "Card", "Bank"}:
            raise ValueError("Unsupported payment method")

        db.session.add(
            Payment(
                business_id=g.business_id,
                sale_id=sale.id,
                amount=amount,
                method=method,
                reference=data.get("reference")
            )
        )

        sale.amount_received += amount
        sale.amount_outstanding -= amount

        db.session.commit()

        return jsonify({
            "saleId": sale.id,
            "amountReceived": float(sale.amount_received),
            "amountOutstanding": float(sale.amount_outstanding),
            "paymentStatus": (
                "Paid" if sale.amount_outstanding == 0
                else "Partially paid"
            )
        })

    except (ValueError, InvalidOperation) as exc:
        db.session.rollback()
        return api_error(str(exc))


# --------------------------------------------------
# CUSTOMERS
# --------------------------------------------------

@app.get("/api/customers")
@subscription_required
def list_customers():
    rows = Customer.query.filter_by(
        business_id=g.business_id
    ).order_by(Customer.name).all()

    return jsonify([serialize_customer(x) for x in rows])


@app.post("/api/customers")
@subscription_required
def create_customer():
    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()

    if not name:
        return api_error("Customer name is required")

    row = Customer(
        business_id=g.business_id,
        name=name,
        phone=data.get("phone"),
        email=data.get("email")
    )

    db.session.add(row)
    db.session.commit()

    return jsonify(serialize_customer(row)), 201


@app.delete("/api/customers/<int:customer_id>")
@subscription_required
def delete_customer(customer_id):
    row = Customer.query.filter_by(
        id=customer_id,
        business_id=g.business_id
    ).first()

    if not row:
        return api_error("Customer not found", 404)

    if Sale.query.filter_by(
        customer_id=row.id,
        business_id=g.business_id
    ).first():
        return api_error(
            "Customer has sales history and cannot be deleted",
            409
        )

    db.session.delete(row)
    db.session.commit()

    return jsonify({"deleted": True})


# --------------------------------------------------
# EXPENSES
# --------------------------------------------------

@app.get("/api/expenses")
@subscription_required
def list_expenses():
    rows = Expense.query.filter_by(
        business_id=g.business_id
    ).order_by(Expense.expense_date.desc()).limit(500).all()

    return jsonify([
        {
            "id": x.id,
            "description": x.description,
            "category": x.category,
            "amount": float(x.amount),
            "date": x.expense_date.isoformat()
        }
        for x in rows
    ])


@app.post("/api/expenses")
@subscription_required
def add_expense():
    data = request.get_json(silent=True) or {}

    try:
        amount = money_value(data.get("amount"), "amount")

        if amount <= 0:
            raise ValueError("Expense amount must be greater than zero")

        description = str(data.get("description", "")).strip()

        if not description:
            raise ValueError("Expense description is required")

        expense_date = datetime.fromisoformat(
            str(data.get("date", utcnow().date().isoformat()))
        ).date()

        row = Expense(
            business_id=g.business_id,
            description=description,
            category=str(data.get("category", "Other")),
            amount=amount,
            expense_date=expense_date
        )

        db.session.add(row)
        db.session.flush()

        db.session.add(
            AuditLog(
                business_id=g.business_id,
                user_id=g.user_id,
                action="expense_created",
                entity_type="expense",
                entity_id=str(row.id)
            )
        )

        db.session.commit()

        return jsonify({
            "id": row.id,
            "description": row.description,
            "category": row.category,
            "amount": float(row.amount),
            "date": row.expense_date.isoformat()
        }), 201

    except (ValueError, InvalidOperation) as exc:
        db.session.rollback()
        return api_error(str(exc))


@app.delete("/api/expenses/<int:expense_id>")
@subscription_required
def delete_expense(expense_id):
    row = Expense.query.filter_by(
        id=expense_id,
        business_id=g.business_id
    ).first()

    if not row:
        return api_error("Expense not found", 404)

    db.session.add(
        AuditLog(
            business_id=g.business_id,
            user_id=g.user_id,
            action="expense_deleted",
            entity_type="expense",
            entity_id=str(row.id)
        )
    )

    db.session.delete(row)
    db.session.commit()

    return jsonify({"deleted": True})


# --------------------------------------------------
# EMPLOYEES
# --------------------------------------------------

@app.get("/api/employees")
@subscription_required
def list_employees():
    rows = Employee.query.filter_by(
        business_id=g.business_id,
        active=True
    ).order_by(Employee.name).all()

    return jsonify([serialize_employee(x) for x in rows])


@app.post("/api/employees")
@subscription_required
def create_employee():
    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()

    if not name:
        return api_error("Employee name is required")

    start_date = None

    if data.get("startDate"):
        try:
            start_date = datetime.fromisoformat(
                str(data["startDate"])
            ).date()

        except ValueError:
            return api_error("Invalid start date")

    row = Employee(
        business_id=g.business_id,
        name=name,
        role=str(data.get("role", "Staff")),
        phone=data.get("phone"),
        start_date=start_date
    )

    db.session.add(row)
    db.session.commit()

    return jsonify(serialize_employee(row)), 201


@app.delete("/api/employees/<int:employee_id>")
@subscription_required
def delete_employee(employee_id):
    row = Employee.query.filter_by(
        id=employee_id,
        business_id=g.business_id
    ).first()

    if not row:
        return api_error("Employee not found", 404)

    row.active = False
    db.session.commit()

    return jsonify({"deleted": True})


# --------------------------------------------------
# INVENTORY
# --------------------------------------------------

@app.get("/api/inventory/movements")
@subscription_required
def list_inventory_movements():
    rows = InventoryMovement.query.filter_by(
        business_id=g.business_id
    ).order_by(
        InventoryMovement.created_at.desc()
    ).limit(1000).all()

    product_names = {
        p.id: p.name
        for p in Product.query.filter_by(
            business_id=g.business_id
        ).all()
    }

    return jsonify([
        {
            "id": x.id,
            "date": x.created_at.isoformat(),
            "productId": x.product_id,
            "productName": product_names.get(x.product_id, "Deleted product"),
            "type": x.movement_type,
            "quantity": float(x.quantity_change),
            "unitCost": float(x.unit_cost),
            "note": x.note or ""
        }
        for x in rows
    ])


@app.post("/api/inventory/restock")
@subscription_required
def restock_product():
    data = request.get_json(silent=True) or {}

    try:
        product_id = int(data.get("productId"))
        quantity = Decimal(str(data.get("quantity", 0)))
        unit_cost = money_value(data.get("unitCost", 0), "unitCost")

        if not quantity.is_finite() or quantity <= 0:
            raise ValueError("Restock quantity must be greater than zero")

    except (ValueError, TypeError, InvalidOperation) as exc:
        return api_error(str(exc))

    row = Product.query.filter_by(
        id=product_id,
        business_id=g.business_id,
        active=True
    ).with_for_update().first()

    if not row:
        return api_error("Product not found", 404)

    old_qty = row.quantity
    new_qty = old_qty + quantity

    if "unitCost" in data and new_qty > 0:
        row.buying_price = (
            (old_qty * row.buying_price + quantity * unit_cost) / new_qty
        ).quantize(Decimal("0.01"))

    row.quantity = new_qty

    movement = InventoryMovement(
        business_id=g.business_id,
        product_id=row.id,
        movement_type="restock",
        quantity_change=quantity,
        unit_cost=unit_cost,
        note=str(data.get("note", "Stock restocked"))
    )

    db.session.add(movement)
    db.session.commit()

    return jsonify({
        "product": serialize_product(row),
        "movementId": movement.id
    }), 201


# --------------------------------------------------
# SETTINGS
# --------------------------------------------------

@app.get("/api/settings")
@business_required
def get_business_settings():
    row = db.session.get(Business, g.business_id)

    return jsonify({
        "shopName": row.name,
        "shopPhone": row.phone or "",
        "shopLocation": row.location or "",
        "currency": row.currency or "KSh",
        **(row.settings or {})
    })


@app.put("/api/settings")
@business_required
def update_business_settings():
    data = request.get_json(silent=True) or {}

    row = db.session.get(Business, g.business_id)

    if "shopName" in data:
        name = str(data["shopName"]).strip()

        if not name:
            return api_error("Shop name is required")

        row.name = name

    if "shopPhone" in data:
        row.phone = str(data["shopPhone"])

    if "shopLocation" in data:
        row.location = str(data["shopLocation"])

    if "currency" in data:
        row.currency = str(data["currency"])

    reserved = {
        "shopName",
        "shopPhone",
        "shopLocation",
        "currency"
    }

    row.settings = {
        **(row.settings or {}),
        **{
            k: v
            for k, v in data.items()
            if k not in reserved
        }
    }

    db.session.commit()

    return get_business_settings()


# --------------------------------------------------
# REPORTS
# --------------------------------------------------

@app.get("/api/reports/summary")
@subscription_required
def report_summary():
    start = request.args.get("start")
    end = request.args.get("end")

    try:
        start_date = (
            datetime.fromisoformat(start).date()
            if start
            else utcnow().date().replace(day=1)
        )

        end_date = (
            datetime.fromisoformat(end).date()
            if end
            else utcnow().date()
        )

        if end_date < start_date:
            raise ValueError("End date must not be before start date")

    except ValueError as exc:
        return api_error(str(exc))

    sales = Sale.query.filter(
        Sale.business_id == g.business_id,
        db.func.date(Sale.created_at) >= start_date,
        db.func.date(Sale.created_at) <= end_date,
        Sale.status == "completed"
    ).all()

    expenses = Expense.query.filter(
        Expense.business_id == g.business_id,
        Expense.expense_date >= start_date,
        Expense.expense_date <= end_date
    ).all()

    revenue = sum(
        (x.revenue for x in sales),
        Decimal("0.00")
    )

    cogs = sum(
        (x.cogs for x in sales),
        Decimal("0.00")
    )

    expense_total = sum(
        (x.amount for x in expenses),
        Decimal("0.00")
    )

    gross = revenue - cogs
    net = gross - expense_total

    return jsonify({
        "start": start_date.isoformat(),
        "end": end_date.isoformat(),
        "revenue": float(revenue),
        "cogs": float(cogs),
        "grossProfit": float(gross),
        "expenses": float(expense_total),
        "netProfit": float(net),
        "grossMarginPercent": float(gross / revenue * 100) if revenue else 0,
        "netMarginPercent": float(net / revenue * 100) if revenue else 0,
        "cashCollected": float(
            sum((x.amount_received for x in sales), Decimal("0.00"))
        ),
        "creditOutstandingFromSales": float(
            sum((x.amount_outstanding for x in sales), Decimal("0.00"))
        )
    })


# --------------------------------------------------
# ERROR HANDLERS
# --------------------------------------------------

@app.errorhandler(HTTPException)
def handle_http_error(error):
    return jsonify({"error": error.description}), error.code


@app.errorhandler(Exception)
def handle_unexpected(error):
    db.session.rollback()
    app.logger.exception("Unhandled API error")

    return jsonify({"error": "Internal server error"}), 500


# --------------------------------------------------
# DATABASE INITIALIZATION
# --------------------------------------------------

with app.app_context():
    if os.getenv("AUTO_CREATE_DB", "true").lower() == "true":
        db.create_all()


# --------------------------------------------------
# LOCAL DEVELOPMENT
# --------------------------------------------------

if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=int(os.getenv("PORT", "5000")),
        debug=os.getenv("FLASK_DEBUG", "false").lower() == "true"
    )
