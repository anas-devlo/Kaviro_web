## قاعدة البيانات (Database)

الجزء ده بيشرح ملفين بس: `backend/database.py` و `backend/models.py`.
بنستخدم **SQLAlchemy** للتعامل مع **PostgreSQL** من بايثون.

---

### `backend/database.py`

مسؤول عن الاتصال بالداتا بيز.

```python
import os
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(env_path)

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL مش موجود")

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
```

| العنصر | وظيفته |
|---|---|
| `env_path` | تحديد مكان ملف `.env` (في الفولدر الرئيسي للمشروع) |
| `load_dotenv` | قراءة ملف `.env` |
| `DATABASE_URL` | رابط الاتصال بالداتا بيز، متقري من `.env` |
| `RuntimeError` | بيوقف البرنامج برسالة واضحة لو الرابط مش موجود |
| `engine` | الاتصال الفعلي بـ PostgreSQL |
| `SessionLocal` | مصنع بيعمل جلسة (Session) جديدة مع الداتا بيز |
| `Base` | الكلاس الأب اللي كل الجداول بترث منه |
| `get_db()` | بتفتح جلسة، وتدّيها للـ endpoint، وتقفلها بعد ما يخلص |

**تفاصيل `sessionmaker`:**

- `bind=engine`: الجلسة تستخدم الاتصال ده.
- `autocommit=False`: التعديلات متتحفظش غير لما نعمل `db.commit()`.
- `autoflush=False`: التعديلات متتبعتش للداتا بيز تلقائياً قبل كل بحث.

**شكل رابط الاتصال في `.env`:**

```
DATABASE_URL=postgresql+psycopg://user:password@localhost:5432/dbname
```

| الجزء | معناه |
|---|---|
| `postgresql+psycopg` | نوع الداتا بيز + الدرايفر |
| `user:password` | اسم المستخدم والباسورد |
| `localhost:5432` | الجهاز والبورت |
| `dbname` | اسم الداتا بيز |

---

### `backend/models.py`

مسؤول عن تعريف شكل الجداول.

```python
from uuid import uuid4
from sqlalchemy import Column, String, Uuid, CheckConstraint
from database import Base

class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "email IS NOT NULL OR phone IS NOT NULL",
            name="email_or_phone_required",
        ),
    )

    uuid = Column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=True, index=True)
    phone = Column(String, unique=True, nullable=True, index=True)
    password = Column(String, nullable=False)  # هاش مش نص عادي
```

الكلاس `User` بيرث من `Base`، فبيتحول لجدول اسمه `users` (`__tablename__`)، وكل object منه بيمثل صف (مستخدم) في الجدول.

| العمود | النوع | الخصائص |
|---|---|---|
| `uuid` | Integer | مفتاح أساسي (`primary_key`)، بيزيد تلقائياً، عليه فهرس (`index`) |
| `name` | String | إجباري (`nullable=False`) |
| `email` | String | فريد (`unique`)، ممكن يبقى فاضي، عليه فهرس |
| `phone` | String | فريد (`unique`)، ممكن يبقى فاضي، عليه فهرس |
| `password` | String | إجباري، المفروض يتخزن مهشّر (Hash) مش نص عادي |

**ملاحظات:**

- `unique=True`: مفيش مستخدمين بنفس الإيميل أو الرقم.
- `nullable=True` في الإيميل والرقم لأن المستخدم يسجّل بواحد منهم بس.
- الرقم نوعه `String` عشان الأصفار اللي في الأول متتمسحش.
- `index=True`: بيسرّع البحث بالعمود ده.

---

### المكتبات المستخدمة في الملفين

```
sqlalchemy
python-dotenv
psycopg[binary]
```

(`os` و `pathlib` جاية مع بايثون، و`database` ده ملف المشروع نفسه.)
# Security.py – ملف الحماية

## 1. وصف الملف

ملف `security.py` مسؤول عن توفير الوظائف الأساسية لحماية نظام تسجيل الدخول.

بدل ما نكتب كود الحماية داخل `auth.py`، بنجمعه في ملف مستقل، وملف `auth.py` بيستدعي الوظائف المطلوبة منه.

**المسؤوليات الأساسية:**
- تشفير كلمات المرور والتحقق منها باستخدام Argon2.
- الحد من محاولات تسجيل الدخول الفاشلة (Brute Force).
- توفير أساس لتطوير حماية الجلسات مستقبلًا.

## 2. المكتبات المهمة

| المكتبة | وظيفتها باختصار |
|---|---|
| `secrets` | إنشاء رموز عشوائية آمنة مستقبلًا |
| `hashlib` | إنشاء Hash للبيانات |
| `hmac` | إجراء مقارنات آمنة لقيم التحقق |
| `time` | حساب مدة الحظر |
| `ipaddress` | التحقق من صحة عنوان IP |
| `defaultdict` | عد محاولات الدخول تلقائيًا |
| `pwdlib` | تشفير كلمات المرور والتحقق منها باستخدام Argon2 |
| `Request` | الوصول لبيانات طلب المستخدم، ومنها IP |

## 3. الكلاسات الأساسية

| الكلاس | المسؤولية |
|---|---|
| `PasswordSecurity` | تشفير كلمات المرور والتحقق منها |
| `BruteForceProtection` | متابعة محاولات الدخول الفاشلة ومنع التخمين المتكرر |

## 4. أهم الدوال

### PasswordSecurity

| الدالة | وظيفتها |
|---|---|
| `hash_password(password)` | تشفير كلمة المرور قبل تخزينها في قاعدة البيانات |
| `verify_password(password, hashed_password)` | التحقق من كلمة المرور المدخلة مقابل الـ Hash المخزن |

**مهم:** ممنوع تخزين كلمة المرور الأصلية في قاعدة البيانات. نخزن الـ Hash فقط.

### BruteForceProtection

| الدالة | وظيفتها |
|---|---|
| `validate_ip(ip_address)` | التأكد من صحة عنوان IP |
| `get_client_ip(request)` | استخراج IP المستخدم من طلب FastAPI |
| `check_attempts(account, ip_address)` | فحص هل الحساب أو IP محظور |
| `record_failure(account, ip_address)` | تسجيل محاولة دخول فاشلة وزيادة العدادات |
| `reset_attempts(account)` | تصفير محاولات الحساب بعد نجاح الدخول |

## 5. إعدادات الحماية

| المتغير | القيمة الحالية | وظيفته |
|---|---:|---|
| `MAX_ACCOUNT_ATTEMPTS` | 5 | حظر الحساب بعد 5 محاولات فاشلة |
| `MAX_IP_ATTEMPTS` | 10 | حظر IP بعد 10 محاولات فاشلة |
| `LOCK_TIME` | 60 ثانية | مدة الحظر المؤقت |

## 6. طريقة الربط مع auth.py

ملف `auth.py` هو المسؤول عن استدعاء وظائف الحماية أثناء التسجيل وتسجيل الدخول.

| العملية | الوظيفة المطلوبة |
|---|---|
| تسجيل مستخدم جديد | `hash_password()` قبل حفظ كلمة المرور |
| بداية تسجيل الدخول | `get_client_ip()` لاستخراج IP |
| قبل التحقق من كلمة المرور | `check_attempts()` لفحص الحظر |
| كلمة المرور غير صحيحة | `record_failure()` لتسجيل المحاولة |
| كلمة المرور صحيحة | `reset_attempts()` لتصفير عداد الحساب |

## 7. ملاحظات مهمة للمطورين

- لا تكرروا وظائف الحماية داخل `auth.py`؛ استدعوا الدوال من `security.py`.
- لا تتعاملوا مع كلمات المرور كنصوص عادية بعد استقبالها.
- لا تسمحوا بمحاولة تسجيل الدخول لو الحساب أو IP محظور.
- لازم تتعاملوا مع حالة عدم توفر IP بشكل واضح.
- عدادات Brute Force الحالية محفوظة في ذاكرة التطبيق، وبتتمسح عند إعادة تشغيله؛ لذلك تحتاج تطويرًا باستخدام تخزين مشترك مثل Redis قبل الاعتماد عليها في بيئة الإنتاج.
- لا نثق في `X-Forwarded-For` إلا لو الطلب جاي من Proxy موثوق ومُعد بشكل صحيح.

## 8. حالة التنفيذ

| الجزء | الحالة |
|---|---|
| تشفير كلمات المرور Argon2 | موجود |
| التحقق من كلمات المرور | موجود |
| التحقق من IP | موجود |
| متابعة المحاولات الفاشلة | موجود |
| الحظر المؤقت | موجود |
| إدارة جلسات الدخول | لم تُنفذ بعد |
| تخزين عدادات Brute Force بشكل مشترك | يحتاج تطويرًا |

**الخلاصة:** `security.py` يوفر أدوات الحماية، و`auth.py` يستخدمها لتنفيذ تسجيل الدخول والتسجيل بطريقة آمنة ومنظمة.
