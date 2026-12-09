from pathlib import Path
import dj_database_url
import os
BASE_DIR = Path(__file__).resolve().parent.parent #Xác định đường dẫn gốc của toàn bộ dự án trên máy tính
SECRET_KEY = 'django-insecure-e8*o0jhr*$z4yg@y^v+^h3vr^p&seu#&mncnd(1#yypcp37mo@' #Một chuỗi ký tự bí mật và độc nhất. Django dùng nó để mã hóa mật khẩu, tạo Token bảo mật
DEBUG = True #Cho phép debug mode, khi deploy lên server thực tế thì phải đặt DEBUG = False để tránh lộ thông tin

ALLOWED_HOSTS = ['*'] # Danh sách các host/domain mà Django cho phép truy cập. Khi deploy lên server thực tế thì phải đặt ALLOWED_HOSTS = ['tên miền của bạn'] để tránh bị tấn công


# Application definition

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'store', # app tự viết chưa logic của cừa hàng
    'rest_framework', # thư viện Django REST Framework để xây dựng API
    'django.contrib.humanize', # thư viện hỗ trợ format số 
    'rest_framework_simplejwt', # thư viện tạo Token bảo mật
    'corsheaders', # thư viện hỗ trợ CORS (Cross-Origin Resource Sharing) để cho phép frontend và backend giao tiếp với nhau
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'tuananhstore.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'tuananhstore.wsgi.application'


DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': 'shoestore',
        'USER': 'postgres',
        'PASSWORD': '123456',
        'HOST': 'localhost',
        'PORT': '5432',
    }
}


# Password validation
# https://docs.djangoproject.com/en/5.2/ref/settings/#auth-password-validators

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]


# Internationalization
# https://docs.djangoproject.com/en/5.2/topics/i18n/
# Cấu hình đa ngôn ngữ và múi giờ  
LANGUAGE_CODE = 'en-us'

TIME_ZONE = 'UTC'

USE_I18N = True

USE_TZ = True


# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/5.2/howto/static-files/

STATIC_URL = 'static/' # URL để truy cập vào file tĩnh như CSS, JS, khi frontend yêu cầu file tĩnh thì sẽ truy cập vào URL này

# Default primary key field type
# https://docs.djangoproject.com/en/5.2/ref/settings/#default-auto-field

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Thêm dòng này để chỉ cho Django biết kho chứa ảnh của bạn ở đâu
STATICFILES_DIRS = [BASE_DIR / "static"]

MEDIA_URL = '/media/' # URL để truy cập vào ảnh, khi frontend yêu cầu ảnh thì sẽ truy cập vào URL này
MEDIA_ROOT = os.path.join(BASE_DIR, 'media') # Đường dẫn thực tế trên máy tính để lưu trữ ảnh, khi bạn upload ảnh lên thì sẽ được lưu vào thư mục này 

REST_FRAMEWORK = {
    # Yêu cầu TẤT CẢ các API view phải được xác thực theo mặc định
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    # Chỉ định các phương thức xác thực sẽ được sử dụng, cấu hình hệ thống dùng cơ chế JWT Token để xác thực người dùng
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    )
}

# Cho phép tất FE có thể gọi vào địa chỉ này
CORS_ALLOW_ALL_ORIGINS = True 

# Hoặc nếu muốn an toàn hơn, chỉ cho phép IP máy của bạn mình:
# CORS_ALLOWED_ORIGINS = [
#     "http://localhost:3000",  # Nếu bạn ấy dùng React
#     "http://127.0.0.1:5500",  # Nếu bạn ấy dùng Live Server của VS Code
# ]

# Cho phép gửi các Header đặc biệt (như Authorization chứa Token)
CORS_ALLOW_HEADERS = [
    'accept',
    'accept-encoding',
    'authorization',
    'content-type',
    'dnt',
    'origin',
    'user-agent',
    'x-csrftoken',
    'x-requested-with',
]

# Tăng thời gian sống của Token để tiện test
from datetime import timedelta
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(days=1),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
}