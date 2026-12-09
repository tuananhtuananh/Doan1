# Web server gateway interface 
import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'tuananhstore.settings') #

application = get_wsgi_application()
