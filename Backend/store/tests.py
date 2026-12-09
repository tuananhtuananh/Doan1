from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Product, ProductVariant, CartItem, Order, OrderItem, Review


class StoreFullFlowTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_superuser('admin_test', 'admin@test.com', 'StrongPass123!')
        self.buyer = User.objects.create_user('buyer_test', 'buyer@test.com', 'StrongPass123!')
        self.product = Product.objects.create(name='Nike Test', brand='Nike', price=2000000)
        self.variant40 = ProductVariant.objects.create(product=self.product, size=40, stock=3)
        self.variant41 = ProductVariant.objects.create(product=self.product, size=41, stock=0)

    def test_frontend_serving_routes(self):
        self.assertEqual(self.client.get('/').status_code, 302)
        self.assertEqual(self.client.get('/web/').status_code, 302)
        self.assertEqual(self.client.get('/HTML/index.html').status_code, 200)
        self.assertEqual(self.client.get('/HTML/products.html').status_code, 200)
        self.assertEqual(self.client.get('/HTML/cart.html').status_code, 200)
        self.assertEqual(self.client.get('/HTML/Owner/dashboard.html').status_code, 200)
        self.assertEqual(self.client.get('/HTML/component/header.html').status_code, 200)
        self.assertEqual(self.client.get('/JS/main.js').status_code, 200)
        self.assertEqual(self.client.get('/CSS/footer.css').status_code, 200)

    def test_register_password_validation(self):
        res_weak = self.client.post('/api/register/', {
            'username': 'newuser1', 'email': 'u1@test.com', 'password': '123'
        }, format='json')
        self.assertEqual(res_weak.status_code, 400)
        self.assertIn('password', res_weak.json())

        res_ok = self.client.post('/api/register/', {
            'username': 'newuser2', 'email': 'u2@test.com', 'password': 'StrongPassword!99'
        }, format='json')
        self.assertEqual(res_ok.status_code, 201)

    def test_add_to_cart_validation_no_fake_variant(self):
        self.client.force_authenticate(user=self.buyer)

        # Non-existent size must NOT create fake stock=10 variant
        res_missing = self.client.post('/api/add-to-cart/', {
            'product_id': self.product.id, 'size': 99, 'quantity': 1
        }, format='json')
        self.assertEqual(res_missing.status_code, 400)
        self.assertFalse(ProductVariant.objects.filter(product=self.product, size=99).exists())

        # Quantity <= 0 must be rejected
        res_zero = self.client.post('/api/add-to-cart/', {
            'product_id': self.product.id, 'size': 40, 'quantity': 0
        }, format='json')
        self.assertEqual(res_zero.status_code, 400)

        # Valid add
        res_ok = self.client.post('/api/add-to-cart/', {
            'product_id': self.product.id, 'size': 40, 'quantity': 2
        }, format='json')
        self.assertEqual(res_ok.status_code, 200)
        self.assertEqual(CartItem.objects.filter(user=self.buyer).count(), 1)

    def test_sync_cart_skips_out_of_stock_and_invalid(self):
        self.client.force_authenticate(user=self.buyer)
        res = self.client.post('/api/add-multiple-to-cart/', [
            {'product_id': self.product.id, 'size': 41, 'quantity': 2},  # stock=0
            {'product_id': self.product.id, 'size': 99, 'quantity': 1},  # missing
            {'product_id': self.product.id, 'size': 40, 'quantity': 2},  # valid
        ], format='json')
        self.assertEqual(res.status_code, 200)
        items = list(CartItem.objects.filter(user=self.buyer))
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0].variant.size, 40)
        self.assertEqual(items[0].quantity, 2)

    def test_checkout_protected_size_update_order_status_and_reviews(self):
        # Buyer adds and checks out
        self.client.force_authenticate(user=self.buyer)
        self.client.post('/api/add-to-cart/', {
            'product_id': self.product.id, 'size': 40, 'quantity': 2
        }, format='json')
        res_checkout = self.client.post('/checkout/')
        self.assertEqual(res_checkout.status_code, 201)
        order_id = res_checkout.json()['order_id']
        self.variant40.refresh_from_db()
        self.assertEqual(self.variant40.stock, 1)

        # Buyer cannot update order status
        res_buyer_patch = self.client.patch(f'/api/orders/{order_id}/', {'status': 3}, format='json')
        self.assertEqual(res_buyer_patch.status_code, 403)

        # Invalid review stars rejected
        res_bad_stars = self.client.post('/api/reviews/', {
            'product': self.product.id, 'stars': 99, 'comment': 'hack'
        }, format='json')
        self.assertEqual(res_bad_stars.status_code, 400)

        # Admin cancels order -> buyer cannot review cancelled order
        self.client.force_authenticate(user=self.admin)
        res_cancel = self.client.patch(f'/api/orders/{order_id}/', {'status': 4}, format='json')
        self.assertEqual(res_cancel.status_code, 200)
        self.assertEqual(res_cancel.json()['status'], 4)

        self.client.force_authenticate(user=self.buyer)
        res_review_cancelled = self.client.post('/api/reviews/', {
            'product': self.product.id, 'stars': 5, 'comment': 'Should fail'
        }, format='json')
        self.assertEqual(res_review_cancelled.status_code, 400)

        # Admin restores order to delivered -> buyer can review
        self.client.force_authenticate(user=self.admin)
        self.client.patch(f'/api/orders/{order_id}/', {'status': 3}, format='json')

        # Admin tries to remove size 40 (which has an OrderItem) -> clean 400 instead of 500 crash
        res_remove_protected = self.client.patch(f'/api/products/{self.product.id}/', {
            'sizes': '41',
            'size_stocks': '{"41": 5}'
        }, format='json')
        self.assertEqual(res_remove_protected.status_code, 400)
        self.assertIn('sizes', res_remove_protected.json())

        # Buyer submits valid 5-star review
        self.client.force_authenticate(user=self.buyer)
        res_review_ok = self.client.post('/api/reviews/', {
            'product': self.product.id, 'stars': 5, 'comment': 'Giày rất đẹp!'
        }, format='json')
        self.assertEqual(res_review_ok.status_code, 201)
