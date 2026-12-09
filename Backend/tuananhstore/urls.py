from django.contrib import admin #công cụ có sẵn của Django để tạo trang quản trị
from django.urls import path, re_path, include
from django.views.generic import RedirectView
from django.views.static import serve

from rest_framework_simplejwt.views import (
    TokenRefreshView,
)

from django.conf import settings
from django.conf.urls.static import static

from store.views import checkout, MyTokenObtainPairView

FRONTEND_DIR = settings.BASE_DIR.parent

#danh sách các URL của dự án, khi có yêu cầu đến URL nào thì sẽ gọi vào view tương ứng để xử lý yêu cầu đó
urlpatterns = [ 
    path('', RedirectView.as_view(url='/HTML/index.html', permanent=False), name='home-redirect'),
    path('web/', RedirectView.as_view(url='/HTML/index.html', permanent=False), name='web-redirect'),
    path('admin/', admin.site.urls),

    #cụm API xác thực đăng nhập 
    path('api/token/', MyTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/login/', MyTokenObtainPairView.as_view(), name='api_login'),
    path('api/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),

    path('checkout/', checkout, name='checkout'),
    path('api/checkout/', checkout, name='api_checkout'),
    path('', include('store.urls')), # khi không có yêu cầu nào trùng với urls ở đây thì đẩy về urls.py/store

    # Phục vụ trực tiếp các file Frontend (HTML, CSS, JS, images) để chạy web ngay trên cổng 8000
    re_path(r'^HTML/(?P<path>.*)$', serve, {'document_root': FRONTEND_DIR / 'HTML'}),
    re_path(r'^CSS/(?P<path>.*)$', serve, {'document_root': FRONTEND_DIR / 'CSS'}),
    re_path(r'^JS/(?P<path>.*)$', serve, {'document_root': FRONTEND_DIR / 'JS'}),
    re_path(r'^images/(?P<path>.*)$', serve, {'document_root': FRONTEND_DIR / 'images'}),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)