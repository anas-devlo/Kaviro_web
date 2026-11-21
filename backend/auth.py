
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import or_
from sqlalchemy.exc import SQLAlchemyError, IntegrityError
import re

from database import get_db
from models import User

router = APIRouter()

PHONE_PATTERN = re.compile(r"^(010|011|012|015)\d{8}$")


# Request Models

class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: Optional[EmailStr] = Field(default=None, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=25)
    password: str = Field(min_length=1, max_length=100)


class LoginRequest(BaseModel):
    email_or_phone: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=100)


# Normalization Functions

def normalize_email(email: Optional[str]) -> Optional[str]:
    if email is None:
        return None

    return email.strip().lower() or None


def normalize_phone(phone: Optional[str]) -> Optional[str]:
    if phone is None:
        return None

    phone = phone.strip().replace(" ", "").replace("-", "")
    return phone or None


def normalize_name(name: str) -> str:
    return " ".join(name.strip().split())


# Register

@router.post("/register")
def register(user: RegisterRequest, db: Session = Depends(get_db)):

    name = normalize_name(user.name)
    email = normalize_email(user.email)
    phone = normalize_phone(user.phone)

    if not name:
        raise HTTPException(
            status_code=400,
            detail="الاسم مينفعش يكون فاضي"
        )

    if not email and not phone:
        raise HTTPException(
            status_code=400,
            detail="لازم تدخل إيميل أو رقم تليفون"
        )

    if phone and not PHONE_PATTERN.fullmatch(phone):
        raise HTTPException(
            status_code=400,
            detail="رقم التليفون مش صحيح"
        )

    conditions = []

    if email:
        conditions.append(User.email == email)

    if phone:
        conditions.append(User.phone == phone)

    try:
        existing = db.query(User).filter(or_(*conditions)).first()

        if existing:
            if email and existing.email == email:
                raise HTTPException(
                    status_code=409,
                    detail="الإيميل ده موجود قبل كده"
                )

            if phone and existing.phone == phone:
                raise HTTPException(
                    status_code=409,
                    detail="رقم التليفون ده موجود قبل كده"
                )

            raise HTTPException(
                status_code=409,
                detail="الحساب ده موجود قبل كده"
            )

        new_user = User(
            name=name,
            email=email,
            phone=phone,
            password=user.password
        )

        db.add(new_user)
        db.commit()
        db.refresh(new_user)

    except HTTPException:
        raise

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="الإيميل أو رقم التليفون مكرر"
        )

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="حصل خطأ في قاعدة البيانات"
        )

    return {
        "message": "تم إنشاء الحساب بنجاح",
        "user_id": str(new_user.uuid),
        "user": new_user.name
    }


# Login

@router.post("/login")
def login(user: LoginRequest, db: Session = Depends(get_db)):

    identifier = user.email_or_phone.strip()

    if not identifier:
        raise HTTPException(
            status_code=400,
            detail="لازم تدخل إيميل أو رقم تليفون"
        )

    if "@" in identifier:
        identifier = normalize_email(identifier)
        lookup = User.email == identifier

    else:
        identifier = normalize_phone(identifier)

        if not identifier or not PHONE_PATTERN.fullmatch(identifier):
            raise HTTPException(
                status_code=400,
                detail="رقم التليفون مش صحيح"
            )

        lookup = User.phone == identifier

    try:
        stored_user = db.query(User).filter(lookup).first()

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="حصل خطأ في قاعدة البيانات"
        )

    if not stored_user:
        raise HTTPException(
            status_code=404,
            detail="الحساب مش موجود"
        )

    if stored_user.password != user.password:
        raise HTTPException(
            status_code=401,
            detail="الباسورد غلط"
        )

    return {
        "message": f"أهلاً بيك يا {stored_user.name}، تم تسجيل الدخول بنجاح",
        "user_id": str(stored_user.uuid)
    }
